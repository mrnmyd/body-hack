import { expect } from 'vitest'
import type { DriveFile } from '../db/drive.ts'

/** An in-memory Drive answering the few requests the client makes. */
export class FakeDrive {
  files = new Map<string, DriveFile & { bytes: Uint8Array; parents?: string[] }>()
  requests: string[] = []
  private clock = 0
  private nextId = 0

  private stamp() {
    return new Date(Date.UTC(2027, 0, 1, 0, 0, this.clock++)).toISOString()
  }

  fetch = async (input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> => {
    const url = new URL(String(input))
    const method = init.method ?? 'GET'
    this.requests.push(`${method} ${url.pathname}`)
    expect(new Headers(init.headers).get('Authorization')).toBe('Bearer test-token')
    const json = (data: unknown) => new Response(JSON.stringify(data), { headers: { 'Content-Type': 'application/json' } })
    const meta = ({ bytes: _bytes, parents: _parents, ...f }: DriveFile & { bytes: Uint8Array; parents?: string[] }) => ({ ...f, size: String(_bytes.length) })

    if (method === 'GET' && url.pathname === '/drive/v3/files') {
      const kind = /value='(\w+)'/.exec(url.searchParams.get('q')!)![1]
      const found = [...this.files.values()].filter((f) => f.appProperties?.bodyhack === kind).sort((a, b) => b.modifiedTime.localeCompare(a.modifiedTime))
      return json({ files: found.map(meta) })
    }
    if (method === 'GET' && url.searchParams.get('alt') === 'media') {
      const f = this.files.get(url.pathname.split('/').at(-1)!)!
      return new Response(new Blob([f.bytes as BlobPart]))
    }
    if (method === 'POST' && url.pathname === '/drive/v3/files') {
      const body = JSON.parse(init.body as string)
      const id = `f${this.nextId++}`
      this.files.set(id, { id, name: body.name, modifiedTime: this.stamp(), appProperties: body.appProperties, bytes: new Uint8Array() })
      return json({ id })
    }
    const { metadata, content } = await parseMultipart(init.body as Blob, new Headers(init.headers).get('Content-Type')!)
    if (method === 'POST') {
      const id = `f${this.nextId++}`
      this.files.set(id, { id, name: metadata.name, parents: metadata.parents, modifiedTime: this.stamp(), appProperties: metadata.appProperties, bytes: content })
      return json(meta(this.files.get(id)!))
    }
    const f = this.files.get(url.pathname.split('/').at(-1)!)!
    Object.assign(f, { bytes: content, modifiedTime: this.stamp() })
    return json(meta(f))
  }
}

async function parseMultipart(body: Blob, type: string) {
  const boundary = /boundary=(.+)$/.exec(type)![1]
  const text = new TextDecoder('latin1').decode(await body.arrayBuffer())
  const [metaPart, contentPart] = text.split(`--${boundary}`).slice(1, 3)
  const metadata = JSON.parse(metaPart.split('\r\n\r\n')[1].trim())
  const raw = contentPart.slice(contentPart.indexOf('\r\n\r\n') + 4, -2)
  return { metadata, content: Uint8Array.from(raw, (c) => c.charCodeAt(0)) }
}

