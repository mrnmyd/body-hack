import { youtubeSearchUrl } from '../../lib/training.ts'

/** A small play button that searches YouTube for the exercise, for checking form between sets. */
export function VideoSearchLink({ name }: { name: string }) {
  return (
    <a
      href={youtubeSearchUrl(name)}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Search YouTube for ${name}`}
      title="Search YouTube"
      className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-line text-muted transition-transform active:scale-90 active:text-coral"
    >
      <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
        <rect x="2.5" y="5" width="19" height="14" rx="4" fill="none" stroke="currentColor" strokeWidth="1.8" />
        <path d="M10 9.2v5.6l4.8-2.8z" fill="currentColor" />
      </svg>
    </a>
  )
}
