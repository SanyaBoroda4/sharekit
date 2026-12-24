// Optional, one-time download for the local prototype. Application requests never fetch weights.
import { createHash, randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
const id = 'Xenova/all-MiniLM-L6-v2'
const revision = '751bff37182d3f1213fa05d7196b954e230abad9'
const files = {
  'config.json': '7135149F7CFFA1A573466C6E4D8423ED73B62FD2332C575BF738A0D033F70DF7',
  'special_tokens_map.json': 'B6D346BE366A7D1D48332DBC9FDF3BF8960B5D879522B7799DDBA59E76237EE3',
  'tokenizer_config.json': '9261E7D79B44C8195C1CADA2B453E55B00AEB81E907A6664974B4D7776172AB3',
  'tokenizer.json': 'DA0E79933B9ED51798A3AE27893D3C5FA4A201126CEF75586296DF9B4D2C62A0',
  'onnx/model_quantized.onnx': 'AFDB6F1A0E45B715D0BB9B11772F032C399BABD23BFC31FED1C170AFC848BDB1',
}
for (const [file, digest] of Object.entries(files)) {
  const path = resolve('.models', id, file)
  let data = await readFile(path).catch((err) => {
    if (err.code !== 'ENOENT') throw err
  })
  const download = !data
  if (download) {
    const res = await fetch('https://huggingface.co/' + id + '/resolve/' + revision + '/' + file, {
      signal: AbortSignal.timeout(90000),
    })
    if (!res.ok) throw new Error('Unable to fetch ' + file)
    data = Buffer.from(await res.arrayBuffer())
  }
  if (createHash('sha256').update(data).digest('hex').toUpperCase() !== digest)
    throw new Error('Unexpected contents in ' + file)
  if (download) {
    await mkdir(dirname(path), { recursive: true })
    const temporary = path + '.' + randomUUID() + '.part'
    try {
      await writeFile(temporary, data, { flag: 'wx' })
      await rename(temporary, path)
    } finally {
      await rm(temporary, { force: true })
    }
  }
  console.log('Verified ' + file)
}
