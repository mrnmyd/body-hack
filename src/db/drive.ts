/**
 * A minimal Google Drive v3 client for the browser, scoped to `drive.file`: the app can only
 * see files it created. Uploads are multipart (one request, up to 5 MB each), so the data file
 * and every photo travel separately and no file gets near the limit.
 */

const API = 'https://www.googleapis.com/drive/v3/files'
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files'
const FIELDS = 'id,name,size,modifiedTime,appProperties'
const FOLDER_MIME = 'application/vnd.google-apps.folder'

export type DriveFile = {
  id: string
  name: string
  /** Bytes, as a string (Drive's format); absent for folders. */
  size?: string
  modifiedTime: string
  appProperties?: Record<string, string>
}

export class DriveError extends Error {
  readonly status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

type Fetch = typeof fetch

/** Files tagged with appProperties.bodyhack = kind (data, photo, folder). */
const tagged = (kind: string) => `appProperties has { key='bodyhack' and value='${kind}' } and trashed=false`

function multipart(metadata: object, content: Blob | string, contentType: string) {
  const boundary = `bodyhack-${Math.random().toString(36).slice(2)}`
  const body = new Blob([
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n`,
    `--${boundary}\r\nContent-Type: ${contentType}\r\n\r\n`,
    content,
    `\r\n--${boundary}--`,
  ])
  return { body, type: `multipart/related; boundary=${boundary}` }
}

export function driveClient(token: string, fetchFn: Fetch = (...a) => fetch(...a)) {
  async function call(url: string, init: RequestInit = {}): Promise<Response> {
    const res = await fetchFn(url, { ...init, headers: { ...init.headers, Authorization: `Bearer ${token}` } })
    if (!res.ok) {
      const text = await res.text().catch(() => '')
      const reason = /"message":\s*"([^"]+)"/.exec(text)?.[1] ?? res.statusText
      throw new DriveError(`Google Drive: ${reason || `error ${res.status}`}`, res.status)
    }
    return res
  }

  async function list(kind: string): Promise<DriveFile[]> {
    const q = encodeURIComponent(tagged(kind))
    const res = await call(`${API}?q=${q}&spaces=drive&pageSize=1000&orderBy=modifiedTime desc&fields=files(${FIELDS})`)
    return ((await res.json()) as { files: DriveFile[] }).files
  }

  return {
    list,

    /** The app's "BodyHack" folder in My Drive, created on first use. */
    async folder(): Promise<string> {
      const [existing] = await list('folder')
      if (existing) return existing.id
      const res = await call(`${API}?fields=id`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'BodyHack', mimeType: FOLDER_MIME, appProperties: { bodyhack: 'folder' } }),
      })
      return ((await res.json()) as { id: string }).id
    },

    async create(meta: { name: string; parents: string[]; appProperties: Record<string, string> }, content: Blob | string, contentType: string) {
      const { body, type } = multipart({ ...meta, mimeType: contentType }, content, contentType)
      const res = await call(`${UPLOAD}?uploadType=multipart&fields=${FIELDS}`, { method: 'POST', headers: { 'Content-Type': type }, body })
      return (await res.json()) as DriveFile
    },

    async update(id: string, content: Blob | string, contentType: string) {
      const { body, type } = multipart({}, content, contentType)
      const res = await call(`${UPLOAD}/${id}?uploadType=multipart&fields=${FIELDS}`, { method: 'PATCH', headers: { 'Content-Type': type }, body })
      return (await res.json()) as DriveFile
    },

    async download(id: string): Promise<Blob> {
      return (await call(`${API}/${id}?alt=media`)).blob()
    },
  }
}

export type DriveClient = ReturnType<typeof driveClient>
