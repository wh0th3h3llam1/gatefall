// Flagsmith network recorder: identify calls and events batches. Owner: Agent E.
//
// Endpoints, read from the installed @flagsmith/flagsmith 12.4.0 bundle:
//   identify:  GET  https://edge.api.flagsmith.com/api/v1/identities/?identifier=…
//              POST https://edge.api.flagsmith.com/api/v1/identities/   (identify with traits)
//   flags:     GET  https://edge.api.flagsmith.com/api/v1/flags/
//   events:    POST https://events.api.flagsmith.com/v1/events   body { events: IEvent[] }
//              header X-Environment-Key; flushed every 10 s (flushInterval 1e4) or on flushEvents().
import type { Page, Request, Response } from '@playwright/test';
import { qaEnv } from './env';

export const IDENTIFY_URL = /https:\/\/edge\.api\.flagsmith\.com\/api\/v1\/identities\//;
export const FLAGS_URL = /https:\/\/edge\.api\.flagsmith\.com\/api\/v1\/flags\//;
export const EVENTS_URL = /https:\/\/events\.api\.flagsmith\.com\/v1\/events/;
export const ANY_FLAGSMITH = /flagsmith\.com\//;

export interface SentEvent {
  event: string;
  feature_name: string | null;
  identifier: string | null;
  value: string | null;
  timestamp: number;
  /** Date.now() in the test process when the batch request was sent. */
  sentAt: number;
}

export interface FlagsmithRecorder {
  identify: { method: string; url: string; status: number | null }[];
  events: SentEvent[];
  batches: { status: number | null; count: number }[];
  /** Environment keys seen on Flagsmith requests, reduced to 'development' | 'OTHER' (never the value). */
  envKeysSeen: Set<'development' | 'OTHER' | 'none'>;
  count(eventName: string): number;
  names(): string[];
}

/** Attach BEFORE page.goto. Observes only; never modifies or blocks traffic. */
export function recordFlagsmith(page: Page): FlagsmithRecorder {
  const dev = qaEnv().devEnvKey;
  const rec: FlagsmithRecorder = {
    identify: [],
    events: [],
    batches: [],
    envKeysSeen: new Set(),
    count: (name) => rec.events.filter((e) => e.event === name).length,
    names: () => rec.events.map((e) => e.event),
  };
  const identifyIdx = new Map<Request, number>();
  const batchIdx = new Map<Request, number>();

  page.on('request', (req) => {
    const url = req.url();
    if (!ANY_FLAGSMITH.test(url)) return;
    const key = req.headers()['x-environment-key'];
    rec.envKeysSeen.add(!key ? 'none' : key === dev ? 'development' : 'OTHER');

    if (IDENTIFY_URL.test(url)) {
      identifyIdx.set(req, rec.identify.push({ method: req.method(), url, status: null }) - 1);
    }
    if (EVENTS_URL.test(url) && req.method() === 'POST') {
      let list: Omit<SentEvent, 'sentAt'>[] = [];
      try {
        list = (req.postDataJSON() as { events?: Omit<SentEvent, 'sentAt'>[] })?.events ?? [];
      } catch {
        list = [];
      }
      const sentAt = Date.now();
      for (const e of list) rec.events.push({ ...e, sentAt });
      batchIdx.set(req, rec.batches.push({ status: null, count: list.length }) - 1);
    }
  });
  page.on('response', (res: Response) => {
    const req = res.request();
    const i = identifyIdx.get(req);
    if (i !== undefined) rec.identify[i].status = res.status();
    const b = batchIdx.get(req);
    if (b !== undefined) rec.batches[b].status = res.status();
  });
  return rec;
}
