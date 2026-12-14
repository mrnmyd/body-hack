type Props = { items: string[] }

/** Placeholder card for screens not built yet; lists what the mockup puts there. */
export function ComingSoon({ items }: Props) {
  return (
    <section className="rounded-3xl border border-dashed border-line-strong p-5">
      <div className="text-[11px] font-semibold tracking-widest text-cyan">COMING NEXT</div>
      <ul className="mt-3 flex flex-col gap-2 text-sm text-ink-soft">
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </section>
  )
}
