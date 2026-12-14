type Props = {
  done: boolean
  /** Highlights the next thing to tap. */
  next?: boolean
  size?: 'md' | 'lg'
  label: string
  onClick: () => void
}

/** The big ✓ used for one-tap logging. */
export function CheckButton({ done, next = false, size = 'lg', label, onClick }: Props) {
  const box = size === 'lg' ? 'size-14 rounded-2xl' : 'size-12 rounded-[14px]'
  const tone = done
    ? 'border-lime bg-lime text-ground'
    : next
      ? 'border-lime bg-transparent text-lime'
      : 'border-line-strong bg-transparent text-[#3a4a63]'
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-pressed={done}
      className={`${box} ${tone} flex shrink-0 items-center justify-center border-2 transition-transform active:scale-90`}
    >
      <svg width="24" height="24" viewBox="0 0 26 26" aria-hidden="true">
        <path
          d="M6 13.5l4.5 4.5L20 8.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </button>
  )
}
