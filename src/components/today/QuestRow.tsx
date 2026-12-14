import { motion } from 'motion/react'
import { useState, type FormEvent, type ReactNode } from 'react'
import type { Quest } from '../../lib/quests.ts'

type Props = {
  quest: Quest
  onTap: () => void
  /** Inline editor shown under the row while open (weight, sleep, steps). */
  editor?: ReactNode
  open?: boolean
}

export function QuestRow({ quest, onTap, editor, open = false }: Props) {
  return (
    <div className={`rounded-2xl border ${quest.done ? 'border-[#2f4a1e] bg-[#141f14]' : 'border-line bg-surface'}`}>
      <button
        type="button"
        onClick={onTap}
        aria-expanded={editor ? open : undefined}
        className="flex min-h-14 w-full items-center gap-3 px-3.5 py-2.5 text-left"
      >
        <motion.span
          key={String(quest.done)}
          initial={quest.done ? { scale: 0.4 } : false}
          animate={{ scale: 1 }}
          transition={{ type: 'spring', stiffness: 500, damping: 18 }}
          className="shrink-0"
          aria-hidden="true"
        >
          {quest.done ? (
            <svg width="26" height="26" viewBox="0 0 26 26">
              <circle cx="13" cy="13" r="12" fill="#b8f35a" />
              <path d="M8 13.5l3.2 3.2L18 10" fill="none" stroke="#0a0e14" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          ) : (
            <svg width="26" height="26" viewBox="0 0 26 26">
              <circle cx="13" cy="13" r="11.5" fill="none" stroke="#3a4a63" strokeWidth="2" />
            </svg>
          )}
        </motion.span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className={`text-[15px] font-semibold ${quest.done ? 'text-[#b9c4b0]' : 'text-ink'}`}>
            {quest.title}
            <span className="sr-only">{quest.done ? ', done' : ', not done'}</span>
          </span>
          <span className="text-xs text-muted">{quest.detail}</span>
        </span>
        <span className="text-xs font-bold text-cyan">+{quest.xp}</span>
      </button>
      {open && editor && <div className="px-3.5 pb-3.5">{editor}</div>}
    </div>
  )
}

type NumberEditorProps = {
  label: string
  unit: string
  placeholder: string
  min: number
  max: number
  integer?: boolean
  onSave: (value: number) => void
}

export function NumberEditor({ label, unit, placeholder, min, max, integer = false, onSave }: NumberEditorProps) {
  const [text, setText] = useState('')
  function submit(e: FormEvent) {
    e.preventDefault()
    const n = Number(text.replace(/[,\s]/g, (c) => (c === ',' && !integer ? '.' : '')))
    if (!Number.isFinite(n) || n < min || n > max) return
    onSave(integer ? Math.round(n) : n)
    setText('')
  }
  return (
    <form onSubmit={submit} className="flex gap-2">
      <input
        aria-label={label}
        inputMode={integer ? 'numeric' : 'decimal'}
        placeholder={placeholder}
        value={text}
        onChange={(e) => setText(e.target.value)}
        autoFocus
        className="h-12 min-w-0 flex-1 rounded-2xl border border-line-strong bg-surface-2 px-4 text-base outline-none placeholder:text-muted focus:border-lime"
      />
      <span className="self-center text-sm text-muted">{unit}</span>
      <button type="submit" className="h-12 rounded-2xl bg-lime px-5 font-bold text-ground">
        Save
      </button>
    </form>
  )
}

export function ChoiceEditor({ label, options, onPick }: { label: string; options: number[]; onPick: (n: number) => void }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
      {options.map((o) => (
        <button
          key={o}
          type="button"
          onClick={() => onPick(o)}
          className="h-11 min-w-14 rounded-xl border border-line-strong bg-surface-2 px-3 text-sm font-semibold"
        >
          {o} h
        </button>
      ))}
    </div>
  )
}
