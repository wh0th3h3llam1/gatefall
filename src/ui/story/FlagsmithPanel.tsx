'use client';

// What Flagsmith controls (M7): every part of the page that Flagsmith decides, with its live status.
// The last three rows read the remote flags (demo_mode, site_banner, demo_speed) live.
import { useRemoteFlags } from '../demo/useRemoteFlags';

type Row = { thing: string; item: string; status: string; on: boolean };

export function FlagsmithPanel() {
  const f = useRemoteFlags();
  const rows: Row[] = [
    { thing: 'Which end screen a player sees', item: 'end_screen flag', status: 'Live', on: true },
    { thing: 'Replay, run and share counts', item: '4 events', status: 'Live', on: true },
    { thing: 'Shipping the winner', item: 'complete API', status: 'Live', on: true },
    { thing: 'Show or hide the demo', item: 'demo_mode flag', status: f.demoMode ? 'On' : 'Off', on: f.demoMode },
    {
      thing: 'Top-of-page notice',
      item: 'site_banner flag',
      status: f.banner ? `On: “${f.banner}”` : 'Off',
      on: Boolean(f.banner),
    },
    { thing: 'Demo marble speed', item: 'demo_speed flag', status: `On: ${f.demoSpeed}×`, on: true },
  ];
  return (
    <section id="flagsmith" className="st-panel" data-story-block data-opaque="true" aria-labelledby="panel-title" data-testid="flagsmith-panel">
      <h2 id="panel-title" className="st-section-title">
        What Flagsmith controls
      </h2>
      <table className="st-panel-table">
        <thead>
          <tr>
            <th scope="col">On this site</th>
            <th scope="col">In Flagsmith</th>
            <th scope="col">Status</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.item}>
              <th scope="row">{r.thing}</th>
              <td>
                <code>{r.item}</code>
              </td>
              <td className="st-panel-status" data-on={r.on}>
                {r.status}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
