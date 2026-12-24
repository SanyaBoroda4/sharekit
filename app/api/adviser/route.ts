import { join } from 'node:path'
import { existsSync } from 'node:fs'
import { keys, gear, jobs } from '../../../lib/catalogue'
import { guide } from '../../../lib/guide'

export const runtime = 'nodejs'
const model = 'Xenova/all-MiniLM-L6-v2'
async function prepare() {
  const base = join(process.cwd(), '.models')
  if (!existsSync(join(base, model, 'onnx/model_quantized.onnx')))
    throw new Error('Local matching model is not installed')
  const { pipeline, env } = await import('@huggingface/transformers')
  env.allowRemoteModels = false
  env.localModelPath = base + '/'
  const embed = await pipeline('feature-extraction', model, {
    dtype: 'q8',
    device: 'cpu',
    session_options: { intraOpNumThreads: 2, interOpNumThreads: 1 },
  })
  async function vectors(texts: string[]): Promise<number[][]> {
    return (await embed(texts, { pooling: 'mean', normalize: true })).tolist() as number[][]
  }
  const phrases = keys.flatMap((id) =>
    [gear[id].name, gear[id].description, ...jobs[id].split(', ')].map((text) => ({ id, text })),
  )
  const index: number[][] = []
  for (let i = 0; i < phrases.length; i += 24)
    index.push(...(await vectors(phrases.slice(i, i + 24).map((p) => p.text))))
  return async (input: string) => {
    const [vec] = await vectors([input])
    const scores = index.map((row) => row.reduce((n, x, i) => n + x * vec[i], 0))
    return keys
      .map((id) => ({ id, score: Math.max(...scores.filter((_, i) => phrases[i].id === id)) }))
      .sort((a, b) => b.score - a.score)
  }
}
let engine: ReturnType<typeof prepare> | undefined
let busy = false
const send = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })

const maxBytes = 4096
async function readQuestion(req: Request): Promise<string> {
  const reader = req.body?.getReader()
  if (!reader) return ''
  const bytes = new Uint8Array(maxBytes)
  let size = 0
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      if (size + value.byteLength > maxBytes) {
        void reader.cancel().catch(() => {})
        return ''
      }
      bytes.set(value, size)
      size += value.byteLength
    }
    const body = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(0, size)))
    return typeof body?.question === 'string' ? body.question.trim() : ''
  } catch {
    return ''
  } finally {
    reader.releaseLock()
  }
}

export async function POST(req: Request) {
  if (
    req.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase() !== 'application/json' ||
    Number(req.headers.get('content-length') || 0) > maxBytes
  )
    return send({ error: 'Send one short question.' }, 400)
  const q = await readQuestion(req)
  if (!q || q.length > 480) return send({ error: 'Keep your question under 480 characters.' }, 400)
  if (process.env.VERCEL || busy) return send({ ...guide(q, []), mode: 'guided' })
  busy = true
  try {
    const rank = await (engine ??= prepare())
    const ranked = await rank(q)
    return send({ ...guide(q, ranked), mode: 'semantic' })
  } catch {
    engine = undefined
    return send({ ...guide(q, []), mode: 'guided' })
  } finally {
    busy = false
  }
}
