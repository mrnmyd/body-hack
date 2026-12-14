import type { ReactNode } from 'react'

type Props = { eyebrow?: string; title: string; aside?: ReactNode }

export function ScreenHeader({ eyebrow, title, aside }: Props) {
  return (
    <header className="flex items-end justify-between gap-3">
      <div className="flex flex-col gap-0.5">
        {eyebrow && <span className="text-[13px] text-muted">{eyebrow}</span>}
        <h1 className="font-display text-[26px] font-bold tracking-tight">{title}</h1>
      </div>
      {aside}
    </header>
  )
}
