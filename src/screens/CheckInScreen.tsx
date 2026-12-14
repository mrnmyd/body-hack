import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { ScreenHeader } from '../components/ScreenHeader.tsx'
import { PROFILE } from '../data/profile.ts'
import { blobToDataUrl } from '../db/backup.ts'
import { db, type Measurement, type ProgressPhoto } from '../db/db.ts'
import { navyBodyFatMale, waistToHeight } from '../lib/bodyFat.ts'
import { shortDate } from '../lib/dates.ts'
import { bodyFatOf, checkInStatus, START_BODY_FAT } from '../lib/journey.ts'
import { useToday } from '../lib/useToday.ts'

type Field = 'waistIn' | 'neckIn' | 'chestIn' | 'bicepsIn' | 'thighsIn'
const MAIN: { key: Field; label: string; hint: string }[] = [
  { key: 'waistIn', label: 'Waist', hint: 'At the navel, relaxed, after exhaling' },
  { key: 'neckIn', label: 'Neck', hint: 'Just below the larynx, tape sloping down to the front' },
]
const MORE: { key: Field; label: string }[] = [
  { key: 'chestIn', label: 'Chest' },
  { key: 'bicepsIn', label: 'Biceps' },
  { key: 'thighsIn', label: 'Thighs' },
]
const POSES: ProgressPhoto['pose'][] = ['front', 'side', 'back']

const num = (s: string) => (s.trim() === '' ? undefined : Number(s))
const valid = (n: number | undefined, min: number, max: number): n is number => n !== undefined && Number.isFinite(n) && n >= min && n <= max

/** Downscale to 1280 px JPEG so photos don't fill the phone; keep the original if that fails. */
async function shrink(file: File): Promise<Blob> {
  try {
    const bmp = await createImageBitmap(file)
    const scale = Math.min(1, 1280 / Math.max(bmp.width, bmp.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(bmp.width * scale)
    canvas.height = Math.round(bmp.height * scale)
    canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height)
    return await new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob'))), 'image/jpeg', 0.82))
  } catch {
    return file
  }
}

export function CheckInScreen() {
  const { today } = useToday()
  const measurements = useLiveQuery(() => db.measurements.orderBy('date').toArray(), [])
  const photos = useLiveQuery(() => db.photos.toArray(), [])
  if (!measurements || !photos) return null
  // Remount the form when the day changes, so it starts from that day's values.
  return <CheckInForm key={today} today={today} measurements={measurements} photos={photos} />
}

type FormProps = { today: string; measurements: Measurement[]; photos: ProgressPhoto[] }

function CheckInForm({ today, measurements, photos }: FormProps) {
  const navigate = useNavigate()
  const { search } = useLocation()
  const existing = measurements.find((m) => m.date === today)
  const previous = measurements.findLast((m) => m.date < today)
  const base: Partial<Measurement> = existing ?? previous ?? PROFILE.start
  const [values, setValues] = useState<Record<Field, string>>(() => ({
    waistIn: String(base.waistIn ?? ''),
    neckIn: String(base.neckIn ?? ''),
    chestIn: String(base.chestIn ?? ''),
    bicepsIn: String(base.bicepsIn ?? ''),
    thighsIn: String(base.thighsIn ?? ''),
  }))
  // Optional measurements are saved only when entered today, so a pre-fill is never stored as new data.
  const [touched, setTouched] = useState<Set<Field>>(
    () => new Set(MORE.filter((f) => existing?.[f.key] !== undefined).map((f) => f.key)),
  )
  const [showMore, setShowMore] = useState(touched.size > 0)
  const [bia, setBia] = useState(existing?.biaBodyFatPct !== undefined ? String(existing.biaBodyFatPct) : '')

  const waist = num(values.waistIn)
  const neck = num(values.neckIn)
  const ok = valid(waist, 20, 70) && valid(neck, 10, 30) && waist > neck
  const bf = ok ? navyBodyFatMale(PROFILE.heightCm, waist, neck) : undefined
  const prevBf = bodyFatOf(previous) ?? START_BODY_FAT
  const status = checkInStatus(today, measurements, photos.map((p) => p.date))
  const todays = photos.filter((p) => p.date === today)

  const set = (key: Field, v: string) => {
    setValues((s) => ({ ...s, [key]: v }))
    setTouched((t) => new Set(t).add(key))
  }
  const step = (key: Field, delta: number) => {
    setValues((s) => {
      const n = num(s[key]) ?? 0
      return { ...s, [key]: String(Math.max(0, Math.round((n + delta) * 4) / 4)) }
    })
    setTouched((t) => new Set(t).add(key))
  }

  async function save() {
    if (!ok) return
    const patch: Measurement = { date: today, waistIn: waist, neckIn: neck }
    for (const f of MORE) {
      const v = num(values[f.key])
      if (touched.has(f.key) && valid(v, 5, 80)) patch[f.key] = v
    }
    const b = num(bia)
    await db.transaction('rw', db.measurements, async () => {
      const stored = await db.measurements.get(today)
      const next: Measurement = { ...stored, ...patch }
      if (valid(b, 3, 60)) next.biaBodyFatPct = b
      else delete next.biaBodyFatPct
      await db.measurements.put(next)
    })
    navigate(`/journey${search}`)
  }

  async function addPhoto(pose: ProgressPhoto['pose'], file: File | undefined) {
    if (!file) return
    const blob = await shrink(file)
    await db.transaction('rw', db.photos, async () => {
      await db.photos.where('date').equals(today).filter((p) => p.pose === pose).delete()
      await db.photos.add({ date: today, pose, blob })
    })
  }

  const stepper = (f: { key: Field; label: string }) => (
    <div className="flex items-center gap-2">
      <button type="button" aria-label={`Less ${f.label.toLowerCase()}`} onClick={() => step(f.key, -0.25)} className="size-11 rounded-xl bg-surface-2 text-xl font-bold">
        −
      </button>
      <input
        aria-label={`${f.label} in inches`}
        inputMode="decimal"
        value={values[f.key]}
        onChange={(e) => set(f.key, e.target.value)}
        className="h-11 w-20 rounded-xl border border-line-strong bg-ground text-center font-display text-lg font-semibold"
      />
      <button type="button" aria-label={`More ${f.label.toLowerCase()}`} onClick={() => step(f.key, 0.25)} className="size-11 rounded-xl bg-surface-2 text-xl font-bold">
        +
      </button>
      <span className="text-xs text-muted">in</span>
    </div>
  )

  return (
    <div className="flex flex-col gap-4">
      <ScreenHeader
        eyebrow={`${shortDate(today)} · ${status.daysToSunday === 0 ? 'Sunday' : 'early, any day this week counts'}`}
        title="Weekly check-in"
        aside={
          <Link to={`/journey${search}`} className="pb-1 text-sm font-semibold text-cyan">
            Back
          </Link>
        }
      />

      <section className="flex flex-col gap-4 rounded-3xl border border-line bg-surface p-4">
        <p className="text-[13px] text-ink-soft">Fasted, after the bathroom, same time each week. Tape snug, not tight.</p>
        {MAIN.map((f) => (
          <div key={f.key} className="flex flex-col gap-1.5">
            <div className="flex items-baseline justify-between">
              <span className="font-semibold">{f.label}</span>
              {previous?.[f.key] !== undefined && <span className="text-xs text-muted">last {previous[f.key]} in</span>}
            </div>
            {stepper(f)}
            <span className="text-xs text-muted">{f.hint}</span>
          </div>
        ))}
      </section>

      <section aria-label="Body fat estimate" className="flex items-center justify-between gap-3 rounded-3xl border border-lime-line bg-gradient-to-br from-lime-deep to-surface to-70% p-4">
        <div className="flex flex-col">
          <span className="text-[11px] font-semibold tracking-widest text-lime">US NAVY ESTIMATE</span>
          <span className="font-display text-3xl font-bold">{bf === undefined ? '–' : `${bf.toFixed(1)}%`}</span>
          {bf !== undefined && waist !== undefined && (
            <span className="text-xs text-muted">Waist-to-height {waistToHeight(waist, PROFILE.heightCm).toFixed(3)}</span>
          )}
        </div>
        {bf !== undefined && (
          <span className={`font-display text-lg font-semibold ${bf <= prevBf ? 'text-lime' : 'text-amber'}`}>
            {Math.abs(bf - prevBf) < 0.05 ? 'no change' : `${bf < prevBf ? '−' : '+'}${Math.abs(bf - prevBf).toFixed(1)}%`}
            <span className="block text-right text-[11px] font-normal text-muted">vs {previous ? shortDate(previous.date) : 'start'}</span>
          </span>
        )}
      </section>
      {!ok && <p className="text-sm text-amber">Enter waist and neck in inches; the waist has to be bigger than the neck.</p>}

      <section className="flex flex-col gap-3 rounded-3xl border border-line bg-surface p-4">
        <button type="button" onClick={() => setShowMore((s) => !s)} aria-expanded={showMore} className="flex flex-col items-start gap-0.5 text-left">
          <span className="font-semibold">More measurements {showMore ? '−' : '+'}</span>
          <span className="text-xs text-muted">Chest, biceps, thighs and scale body fat · optional</span>
        </button>
        {showMore && (
          <div className="flex flex-col gap-3">
            {MORE.map((f) => (
              <div key={f.key} className="flex items-center justify-between gap-2">
                <span className="text-sm">{f.label}</span>
                {stepper(f)}
              </div>
            ))}
            <label className="flex items-center justify-between gap-2 text-sm">
              <span>
                Scale body fat <span className="text-xs text-muted">(BIA, ±3–5%)</span>
              </span>
              <input
                aria-label="Scale body fat percent"
                inputMode="decimal"
                value={bia}
                onChange={(e) => setBia(e.target.value)}
                placeholder="%"
                className="h-11 w-20 rounded-xl border border-line-strong bg-ground text-center"
              />
            </label>
          </div>
        )}
      </section>

      <section className="flex flex-col gap-3 rounded-3xl border border-line bg-surface p-4" aria-label="Progress photos">
        <div className="flex items-baseline justify-between">
          <span className="font-semibold">Progress photos</span>
          <span className={`text-xs ${status.photosDue ? 'text-amber' : 'text-muted'}`}>
            {status.photosDue ? 'Due this week' : `Next in ${status.photosInDays} days · optional now`}
          </span>
        </div>
        <p className="text-xs text-muted">Same spot, same light, every 2 weeks. They stay on this phone and go into backups.</p>
        <div className="grid grid-cols-3 gap-2.5">
          {POSES.map((pose) => (
            <PhotoSlot key={pose} pose={pose} photo={todays.find((p) => p.pose === pose)} onPick={(f) => void addPhoto(pose, f)} />
          ))}
        </div>
      </section>

      <button
        type="button"
        disabled={!ok}
        onClick={() => void save()}
        className="flex min-h-13 items-center justify-center gap-1.5 rounded-2xl bg-lime font-bold text-ground disabled:opacity-40"
      >
        {existing ? 'Update check-in' : 'Save check-in'} {!existing && <span className="text-xs font-semibold opacity-70">+40 XP on Sunday</span>}
      </button>
    </div>
  )
}

function PhotoSlot({ pose, photo, onPick }: { pose: string; photo?: ProgressPhoto; onPick: (f: File | undefined) => void }) {
  // A data URL rather than an object URL: nothing to revoke, and StrictMode's double effects can't break it.
  const [url, setUrl] = useState<{ photo: ProgressPhoto; src: string }>()
  useEffect(() => {
    if (!photo) return
    let live = true
    void blobToDataUrl(photo.blob).then((src) => live && setUrl({ photo, src }))
    return () => {
      live = false
    }
  }, [photo])
  const src = photo && url?.photo === photo ? url.src : undefined
  const name = pose[0].toUpperCase() + pose.slice(1)
  return (
    <label className="relative flex aspect-[3/4] cursor-pointer flex-col items-center justify-center gap-1 overflow-hidden rounded-2xl border border-dashed border-line-strong bg-ground text-xs text-muted">
      {src ? <img src={src} alt={`${name} photo`} className="absolute inset-0 size-full object-cover" /> : <span className="text-2xl text-line-strong">+</span>}
      <span className={`relative rounded-full px-2 py-0.5 ${photo ? 'bg-ground/80 text-lime' : ''}`}>
        {name}
        {photo ? ' ✓' : ''}
      </span>
      <input type="file" accept="image/*" aria-label={`${photo ? 'Replace' : 'Add'} ${pose} photo`} className="sr-only" onChange={(e) => onPick(e.target.files?.[0])} />
    </label>
  )
}
