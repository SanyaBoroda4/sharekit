"""Offline planning checks and ticket rendering. Standard library only. Never writes to GitHub."""
import argparse
import csv
import json
import math
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
def require(ok, msg):
    if not ok:
        raise ValueError(msg)

def indexed(rows):
    out = {v["id"]: v for v in rows}
    require(len(out) == len(rows), "Duplicate ID")
    return out

def check_stage_one(docs, refs, tickets):
    """Compare the actual story, test and release section for each product ID."""
    rules = re.findall(r"^\| (A\d+) \| ([^|]+) \| ([^|]+) \| ([^|]+) \|$", docs, re.M)
    require([row[0] for row in rules] == [f"A{i}" for i in range(1, 9)]
            and all(field.strip() for row in rules for field in row),
            "Expected one assumption and operations question for each of A1–A8")
    sections = {
        "Proposed first release": "MVP",
        "First release": "MVP",
        "Deferred with tickets": "Later",
        "Approved product additions awaiting release planning": "Unscheduled",
    }
    seen = set()
    for section in re.split(r"^## ", docs, flags=re.M):
        title, _, body = section.partition("\n")
        if title not in sections:
            continue
        for entry in re.split(r"^(?:### |- \*\*)(?=REQ-\d{3}\b)", body, flags=re.M)[1:]:
            rid = entry[:7]
            require(rid not in seen and rid in refs, f"Duplicate or unknown story {rid}")
            seen.add(rid)
            row = refs[rid]
            require(row["scope"] == sections[title], f"Release mismatch for {rid}")
            require(row["story"] in entry and row["ac"] in entry, f"Story or criteria drift for {rid}")
            # The first release has a separate task line. Deferred tasks appear
            # inline after the bold requirement ID.
            links = re.findall(r"^(?:Planned work |REQ-\d{3}\*\* · )?(SK-\d{3}(?:, SK-\d{3})*)(?:\.$| · )",
                               entry, re.M)
            expected_tasks = sorted(t["id"] for t in tickets.values() if rid in t["refs"])
            require(links == [", ".join(expected_tasks)], f"Planned work differs for {rid}")
    expected = {r for r in refs if r.startswith("REQ-")}
    require(seen == expected, f"Missing product stories {sorted(expected - seen)}")

def check_baseline(tickets, stage):
    """The approved total alone cannot catch hours moving between tasks."""
    require(stage["baseline"] == "backlog/baseline.csv", "Unexpected baseline file")
    with (ROOT / stage["baseline"]).open(encoding="utf-8", newline="") as source:
        rows = csv.DictReader(source)
        require(rows.fieldnames == ["id", "epic", "hours", "confidence"], "Unexpected baseline columns")
        baseline = indexed(list(rows))
    mvp = {k: t for k, t in tickets.items() if t["scope"] == "MVP"}
    require(mvp.keys() == baseline.keys(), "MVP differs from baseline")
    for key, row in baseline.items():
        require(row == {field: str(mvp[key][field]) for field in row},
                f"Frozen baseline differs for {key}")


def forecast(data):
    """Calculate the Stage 3 estimate from the same tickets used in Stage 4."""
    stage = data["stage3"]
    tasks = indexed(data["tickets"])
    mvp = {k: t for k, t in tasks.items() if t["scope"] == "MVP"}
    planning = sum(t["hours"] for t in mvp.values() if t["epic"] == stage["planningEpic"])
    require(planning > 0, "Planning estimate missing")
    total = sum(t["hours"] for t in mvp.values())
    delivery = total - planning
    percent = stage["deliveryBufferPercent"]
    require(0 <= percent <= 100, "Invalid buffer percentage")
    buffer = math.ceil(delivery * percent / 100)
    changes = stage["changes"]
    require(changes.keys() <= mvp.keys(), "Revised estimate outside MVP")
    previous = sum(changes[k]["previousHours"] if k in changes else t["hours"]
                   for k, t in mvp.items())
    require(previous == stage["previousMvpHours"], "Previous forecast does not reconcile")
    return {"planning": planning, "delivery": delivery, "active": total,
            "buffer": buffer, "deliveryWithBuffer": delivery + buffer, "total": total + buffer}


def forecast_markdown(data):
    stage = data["stage3"]
    result = forecast(data)
    if stage["status"] == "approved":
        require(result == stage["approvedHours"], "Stage 3 totals differ from approved totals")
    lines = ["| Work | Tasks | Active hours |", "|---|---:|---:|"]
    for epic in data["epics"]:
        if epic["scope"] == "MVP":
            group = [t for t in data["tickets"] if t["epic"] == epic["id"]]
            hours = sum(t["hours"] for t in group)
            lines.append(f"| {epic['id']} · {epic['title']} | {len(group)} | {hours:g} |")
    lines.extend([
        f"| **MVP work** | {sum(t['scope']=='MVP' for t in data['tickets'])} | **{result['active']:g}** |",
        f"| Reserve · {stage['deliveryBufferPercent']}% of {result['delivery']:g} delivery hours, rounded up | — | {result['buffer']} |",
        f"| **Total including reserve** | — | **{result['total']:g}** |",
        "", "## Changes since the previous forecast", "",
        "| Task | Earlier hours | Revised hours | Basis |", "|---|---:|---:|---|",
    ])
    for t in data["tickets"]:
        change = stage["changes"].get(t["id"])
        if change:
            lines.append(f"| {t['id']} | {change['previousHours']} | {t['hours']} | {change['basis']} |")
    return "\n".join(lines)


def render(data):
    refs, epics, tickets = (indexed(data[k]) for k in ["items","epics","tickets"])
    approval = data.get("stage1", {})
    if approval.get("status") == "approved":
        scope = sorted(k for k, row in refs.items() if k.startswith("REQ-") and row["scope"] == "MVP")
        work = sorted(k for k, row in tickets.items() if row["scope"] == "MVP")
        require(scope == sorted(approval["productRequirements"]), "MVP requirements differ from Stage 1 sign-off")
        require(work == sorted(approval["ticketIds"]), "MVP tickets differ from Stage 1 sign-off")
    docs = (ROOT/"docs"/"requirements.md").read_text(encoding="utf-8")
    estimates = (ROOT/"docs"/"estimate.md").read_text(encoding="utf-8")
    check_stage_one(docs, refs, tickets)
    if data["stage3"]["status"] == "approved":
        check_baseline(tickets, data["stage3"])
    require(forecast_markdown(data) in estimates, "Stage 3 totals or estimate assumptions differ")
    coverage, payload = set(), {}
    for ref, row in refs.items():
        require(row["ac"].strip() and row["source"].strip(), ref+" lacks criteria or source")
    for k,e in epics.items():
        children = [t for t in tickets.values() if t["epic"]==k]
        require(children, "Empty epic "+k)
        total = sum(t["hours"] for t in children)
        overview = [f"{e['scope']} · {len(children)} tasks · {total:g} hours in total",
                    "", "## Work items", ""]
        for t in children:
            overview.append(f"- **{t['id']}** {t['title']} · {t['hours']}h · {', '.join(t['refs'])}")
        overview += ["", "## Completion", "",
                     "Verify each linked task against its acceptance criteria and review the evidence. "
                     "The hours above sum the child tasks and do not add to their estimates."]
        payload[k] = (e["title"], "\n".join(overview))
    for k,t in tickets.items():
        require(re.fullmatch(r"SK-\d{3}",k), "Invalid key")
        require(t["refs"] and t["confidence"] in ("H","M","L") and t["hours"]>0, k+" incomplete")
        require(t["scope"]==epics[t["epic"]]["scope"], k+" scope mismatch")
        expected = "| "+" | ".join([k,t["epic"],t["title"],str(t["hours"]),t["confidence"],", ".join(t["refs"])])+" |"
        require(expected in estimates, "Estimate drift "+k)
        confidence = {"H": "High", "M": "Medium", "L": "Low"}[t["confidence"]]
        lines=[f"{t['epic']} · {t['scope']} · {t['hours']}h · {confidence} confidence","","## Acceptance and context"]
        revision = data["stage3"]["changes"].get(k)
        if revision:
            lines[1:1] = ["", "## Estimate assumptions", revision["basis"]]
        for rid in t["refs"]:
            require(rid in refs, k+" orphan "+rid)
            r=refs[rid]
            require(t["scope"]==r["scope"], "Requirement scope mismatch "+rid)
            coverage.add(rid)
            lines.extend(["","### "+rid+" · "+r["source"],r["story"],"",r["ac"]])
        lines+=["","## Evidence","Link tests, PR, AI review disposition, preview and deployed revision. Record actual effort."]
        payload[k]=(t["title"],"\n".join(lines))
    require(coverage==set(refs), "Unmapped "+str(set(refs)-coverage))
    return {key:{"title":"["+key+"] "+title, "body":"<!-- sharekit:"+key+" -->\n<!-- managed:start -->\n"+body+"\n<!-- managed:end -->"} for key,(title,body) in payload.items()}

def reconcile(desired, existing):
    result=[]
    for k,v in desired.items():
        op="create" if k not in existing else "unchanged" if existing[k]==v else "update"
        result.append((op,k))
    return result

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--show", help="Show one ticket or epic, e.g. SK-014")
    p.add_argument("--json", action="store_true", help="Print all candidate issue payloads")
    p.add_argument("--forecast", action="store_true", help="Print the effort tables from the backlog")
    args=p.parse_args()
    data=json.loads((ROOT/"backlog"/"backlog.json").read_text(encoding="utf-8"))
    if args.forecast:
        print(forecast_markdown(data))
        return
    records=render(data)
    if args.show is not None:
        if args.show not in records:
            p.error(f"Unknown ticket or epic: {args.show}")
        print(records[args.show]["title"],records[args.show]["body"],sep="\n\n")
    elif args.json:
        print(json.dumps(records,ensure_ascii=True,indent=2))
    else:
        first=reconcile(records,{})
        # Pure simulation only. Network idempotency, pagination and locking still need integration tests.
        second=reconcile(records,records.copy())
        require(all(op=="unchanged" for op,_ in second),"Second simulated run changed data")
        edit=dict(records)
        edit["SK-014"]={"title":"older","body":""}
        require([x for x in reconcile(records,edit) if x[0]!="unchanged"]==[("update","SK-014")],"Edit simulation failed")
        print(len(data["items"]), "mapped references,",len(data["epics"]),"epics,",len(data["tickets"]),"tickets")
        for scope in dict.fromkeys(t["scope"] for t in data["tickets"]):
            print(scope,sum(t["hours"] for t in data["tickets"] if t["scope"]==scope),"hours")
        effort = forecast(data)
        print(f"Stage 3 {data['stage3']['status']} · {effort['delivery']:g} delivery hours + "
              f"{effort['buffer']} reserve = {effort['deliveryWithBuffer']:g} after planning. "
              f"{effort['total']:g} including planning.")
        print("Simulation:",len(first),"creates, 0 creates on replay, one edit yields one update. No remote activity.")
if __name__=="__main__":
    main()
