const ROWS = [
  { title: 'The problem', text: 'Teams change UI on gut feel.' },
  { title: 'What gatefall shows', text: 'The whole experiment loop, live, on real Flagsmith calls.' },
  { title: 'Why it matters', text: 'Decide with data, then ship the winner with one call.' },
] as const;

/** One row of three under the hero, divided by hairlines (not cards). */
export function WhyItMatters() {
  return (
    <section className="st-why" data-story-block data-opaque="true" aria-labelledby="why-title">
      <h2 id="why-title" className="sr-only">
        Why gatefall
      </h2>
      <ul className="st-why-row">
        {ROWS.map((r) => (
          <li key={r.title} className="st-why-item" data-reveal>
            <h3 className="st-why-title">{r.title}</h3>
            <p className="st-why-text">{r.text}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
