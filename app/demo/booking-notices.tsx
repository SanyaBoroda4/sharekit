import { Check, Pencil } from 'lucide-react'
import { when, type Entry } from '../../lib/schedule'
import { gear, type Code } from '../../lib/catalogue'

export function BookingNotices({
  entries,
  move,
}: {
  entries: Entry[]
  move: (entry: Entry) => void
}) {
  return entries
    .filter((e) => e.afterTraining && e.state === 'reserved')
    .map((e) => (
      <div className="indNotice" key={e.id}>
        <div role="status">
          <b>
            <Check size={17} /> Booking confirmed after training
          </b>
          <strong>
            {gear[e.tag.split('-')[0] as Code]?.name} · {e.tag}
          </strong>
          <span>{when(e)} Eastern time</span>
          {e.van && (
            <span>
              Bring your original driving licence to pickup. Staff must check it before handing
              over the keys.
            </span>
          )}
          {e.warning && e.warning !== 'licence' && (
            <span>Check your pickup requirements in My bookings.</span>
          )}
        </div>
        {e.future && (
          <button className="planSecondary" onClick={() => move(e)}>
            <Pencil size={15} /> Edit booking
          </button>
        )}
      </div>
    ))
}
