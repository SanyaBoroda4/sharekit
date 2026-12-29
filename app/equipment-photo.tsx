import { useState } from 'react'
import Image from 'next/image'
import { ImageOff } from 'lucide-react'
import { gear, type Code } from '../lib/catalogue'

export function EquipmentPhoto({ id, small = false }: { id: Code; small?: boolean }) {
  const [failed, setFailed] = useState<Code | null>(null)
  if (failed === id) {
    if (small) return <ImageOff role="img" aria-label={gear[id].name + ' · Photo unavailable'} size={20} />
    return (
      <span
        className="photoFallback"
        role="img"
        aria-label={gear[id].name + ' · Photo unavailable'}
      >
        <ImageOff size={22} aria-hidden="true" />
        Photo unavailable
      </span>
    )
  }
  return (
    <Image
      src={'/gear/' + id + '.webp'}
      unoptimized
      width={small ? 48 : 400}
      height={small ? 48 : 400}
      className={small ? undefined : 'product'}
      alt={small ? '' : gear[id].name}
      onError={() => setFailed(id)}
    />
  )
}
