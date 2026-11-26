// Scaffold placeholder by the Lead. Owner: Agent B (03_AGENT_FRONTEND.md T4).
import Link from 'next/link';

export default function Home() {
  return (
    <main
      id="main"
      style={{ minHeight: '100svh', background: 'var(--field-ink)', color: 'var(--on-field)', padding: '24px' }}
    >
      <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 'clamp(96px, 10vw, 160px)', letterSpacing: '-0.04em', lineHeight: 0.88, margin: '86px 0 32px' }}>
        gatefall
      </h1>
      <p style={{ fontSize: 20, maxWidth: '46ch' }}>
        A 45-second marble machine where you are the feature flag. Every run is part of a live A/B test.
      </p>
      <p style={{ marginTop: 32 }}>
        Scaffold only.{' '}
        <Link href="/play" style={{ color: 'var(--accent)' }}>
          /play
        </Link>{' '}
        ·{' '}
        <Link href="/lab" style={{ color: 'var(--accent)' }}>
          /lab
        </Link>
      </p>
    </main>
  );
}
