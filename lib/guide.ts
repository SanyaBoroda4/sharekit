import { assetTag, type Code, findGear, keys } from './catalogue'
import { weekday } from './window'

export type Match = { id: Code; score: number }
export type Advice = { items: Code[]; message: string; ask?: 'camera' | 'cut' | 'bike' | 'more' }
export function guide(input: string, ranked: Match[]): Advice {
  const result = suggest(input, ranked)
  if (result.items.some((id) => !keys.includes(id)))
    return {
      items: [],
      message: 'That equipment is no longer listed. Ask the desk for an alternative.',
    }
  return result
}

function suggest(input: string, ranked: Match[]): Advice {
  const q = input.toLowerCase()
  if (/\b(weapons?|explosives?|bypass|disable guard|live mains|asbestos)\b/.test(q))
    return {
      items: [],
      message: 'Please talk to workshop staff about this project before choosing equipment.',
    }
  const tag = assetTag(q)
  if (tag) {
    const items = findGear(tag)
    return {
      items,
      message: items.length
        ? 'Here’s the equipment matching ' + tag + '.'
        : 'That tag isn’t in this catalogue. Check the number or try the equipment name.',
    }
  }
  if (
    /^(?:help me with |i want to (?:make|do) )?(?:a |my )?(?:diy |woodworking |craft )?project[.?! ]*$/.test(
      q,
    )
  )
    return {
      items: [],
      message: 'What are you making, and which material will you use?',
      ask: 'more',
    }
  if (
    /(photo|pictur|glare|shiny|reflection|sell |shoot|camera)/.test(q) &&
    /(glare|reflect|jewelry|jewell?ery|\brings?\b|shiny|necklace|earrings)/.test(q)
  ) {
    if (/\b(phone|iphone|smartphone|android|mobile)\b/.test(q))
      return {
        items: ['TNT', 'PHN'],
        message:
          'Try the light tent to soften reflections and the stand to hold your phone steady.',
      }
    if (/camera|dslr|mirrorless/.test(q))
      return {
        items: ['TNT', 'TRI'],
        message:
          'The tent softens reflections. A tripod lets you keep the same framing for each photo.',
      }
    return {
      items: [],
      message: 'Are you taking the photos with a phone or a camera?',
      ask: 'camera',
    }
  }
  if (
    /shel(f|ves)|hang .*picture|mount .*frame/.test(q) &&
    /put|hang|mount|attach|install|straight|wall/.test(q)
  )
    return {
      items: ['DRL', 'LVL'],
      message:
        'Use the level to line up your marks and the drill for the fixings. Check the wall material with staff before choosing the bit.',
    }
  if (/movie night|screen a film|show a movie/.test(q))
    return {
      items: ['PRJ', 'SCR'],
      message: 'A projector and screen give you a surface to show the film wherever you set up.',
    }
  if (/\bsew(?:ing)?\b/.test(q) && /\b(canvas|bags?)\b/.test(q))
    return {
      items: ['SEW'],
      message:
        'Ask the desk to check your fabric thickness and needle before using the sewing machine.',
    }
  if (
    /\b(seam|hem|zipper|jeans|pants|trousers)\b/.test(q) &&
    /tear|torn|\brip(?:s|ped|ping)?\b|sew|repair|mend|shorten|fix/.test(q)
  )
    return {
      items: ['SEW'],
      message:
        'The portable machine can mend a seam or turn up a hem. Bring matching thread and a scrap of the fabric to test.',
    }
  if (
    /\b(mov(?:e|ing)|(?:haul|transport)(?:ing)?)\b/.test(q) &&
    /furniture|sofa|bookcase|bulky/.test(q)
  )
    return {
      items: ['VAN'],
      message:
        'The van is a full-day loan. Staff check van training and a valid driver’s licence before you can borrow it.',
    }
  if (/podcast|record .*interview/.test(q))
    return {
      items: ['REC', 'MIC'],
      message:
        'The recorder captures the conversation. For two speakers, the microphone pair gives each person a mic.',
    }
  if (
    /\b(bicycle|bike)\b/.test(q) &&
    /\b(wheels?|t[iy]res?|brakes?|chain|pedals?|gears?|handlebars?|puncture|inner tube)\b/.test(q)
  )
    return {
      items: [],
      message:
        'The catalogue doesn’t list specialist bike repair tools. Ask staff at the desk about the part you need.',
    }
  if (/\b(flat t[iy]re|puncture|inner tube)\b/.test(q))
    return {
      items: [],
      message: 'Ask staff at the desk which tools suit your tyre and vehicle.',
    }
  if (/\b(bicycle|bike)\b/.test(q) && /(fix|repair|broken)/.test(q))
    return {
      items: [],
      message:
        'Which part of the bike needs repair? The workshop has general hand tools. Check specialist tools with the desk.',
      ask: 'bike',
    }
  if (/\blaser cut(?:ter|ting)?\b/.test(q))
    return {
      items: ['LSR'],
      message: 'Check the laser cutter induction and approved materials with staff.',
    }
  if (/cut.*(wood|board|ply)|saw for wood/.test(q)) {
    if (/curve|rounded|circle/.test(q))
      return {
        items: ['JIG'],
        message: 'For a curved cut, look at the jigsaw. Ask staff to check the material and blade.',
      }
    if (/straight/.test(q))
      return {
        items: ['CIR'],
        message:
          'The circular saw is the catalogue option for straight cuts. Check training and material limits with staff.',
      }
    return { items: [], message: 'Do you need straight cuts or curved shapes?', ask: 'cut' }
  }
  const task = q
    .replace(weekday, ' ')
    .replace(/\b(on|this|next|morning|afternoon)\b/g, ' ')
    .trim()
  const direct = /[a-z0-9]/.test(task) ? findGear(task) : []
  if (/^(?:i |need |want |please |an? |some )*cameras?[.?! ]*$/.test(task))
    return {
      items: ['CAM'],
      message:
        'Start with the mirrorless camera kit for still photos. For video, try “video camera”.',
    }
  if (direct.length > 3 && ranked.length) {
    const scores = new Map(ranked.map(({ id, score }) => [id, score]))
    direct.sort((a, b) => (scores.get(b) ?? 0) - (scores.get(a) ?? 0))
  }
  const top = ranked[0]
  const items = direct.length
    ? direct.slice(0, 3)
    : top?.score >= 0.37
      ? ranked
          .filter((x) => x.score >= top.score - 0.075)
          .slice(0, 3)
          .map((x) => x.id)
      : []
  return items.length
    ? {
        items,
        message:
          'These are the closest options in the workshop. Open an item to check its details and available units.',
      }
    : {
        items: [],
        message:
          'What would you like to make or fix? Try adding the material or the task, such as “sew a canvas bag”.',
        ask: 'more',
      }
}
