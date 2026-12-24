import { handle } from '../handle'

export function POST(request: Request) {
  return handle(request, false)
}
