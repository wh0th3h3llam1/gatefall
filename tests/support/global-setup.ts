// Runs after the web server is up. Refuses to test a server that is not the development build.
import { QA_BASE_URL, qaEnv } from './env';

export default async function globalSetup(): Promise<void> {
  const env = qaEnv();
  console.log(
    `[qa] server env from ${env.sourceFile ?? '(no .env file: Flagsmith and API suites will skip)'}; ` +
      `dev key ${env.hasDevKey ? 'set' : 'MISSING'}; "real" source redirected to development.`,
  );
  const res = await fetch(`${QA_BASE_URL}/api/health`).catch(() => null);
  if (!res || res.status === 404) {
    console.log('[qa] /api/health not available yet (C not merged); envLabel check skipped.');
    return;
  }
  const body = (await res.json().catch(() => null)) as { envLabel?: string } | null;
  if (body?.envLabel && body.envLabel !== 'development') {
    throw new Error(
      `QA guard: the server on ${QA_BASE_URL} reports envLabel=${body.envLabel}. ` +
        'Stop it, or run with GF_QA_FRESH=1 so Playwright builds a development server.',
    );
  }
}
