// T5: axe on every route. Gate: 0 serious or critical violations.
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { ROUTES } from '../support/app';
import { settle } from '../support/guards';

const OUT = process.env.GF_QA_ROUND
  ? path.resolve(__dirname, '..', '..', 'docs', 'qa', `round-${process.env.GF_QA_ROUND}`, 'axe')
  : null;

for (const route of ROUTES) {
  test(`axe ${route}: 0 serious/critical`, async ({ page }, info) => {
    await page.goto(route);
    await settle(page, 800);
    // @axe-core/playwright resolves playwright-core 1.65.1, @playwright/test uses 1.65.0: same runtime
    // API, different type identities. Cast until the Lead pins an npm override (logged in STATUS.md).
    type AxePage = ConstructorParameters<typeof AxeBuilder>[0]['page'];
    const results = await new AxeBuilder({ page: page as unknown as AxePage }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
    const summary = results.violations.map((v) => ({
      id: v.id,
      impact: v.impact,
      nodes: v.nodes.length,
      help: v.help,
      targets: v.nodes.slice(0, 5).map((n) => n.target.join(' ')),
    }));
    await info.attach('axe-violations.json', { body: JSON.stringify(summary, null, 2), contentType: 'application/json' });
    if (OUT) {
      mkdirSync(OUT, { recursive: true });
      writeFileSync(path.join(OUT, `${route === '/' ? 'home' : route.slice(1)}.json`), JSON.stringify(summary, null, 2));
    }
    for (const v of summary) info.annotations.push({ type: `axe-${v.impact}`, description: `${v.id} ×${v.nodes}` });
    const blocking = summary.filter((v) => v.impact === 'serious' || v.impact === 'critical');
    expect(blocking, `serious/critical axe violations on ${route}`).toEqual([]);
  });
}
