// Minimal CDP client for headless Edge on :9333. Usage:
//   node cdp.mjs nav <url>            navigate the first page target, wait for load
//   node cdp.mjs eval "<expr>"        evaluate (awaitPromise) and print JSON
export async function connect(port = 9333) {
  const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  let page = list.find((t) => t.type === 'page');
  if (!page) page = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r, j) => {
    ws.onopen = r;
    ws.onerror = j;
  });
  let id = 0;
  const pending = new Map();
  const listeners = new Map();
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const { res, rej } = pending.get(msg.id);
      pending.delete(msg.id);
      msg.error ? rej(new Error(JSON.stringify(msg.error))) : res(msg.result);
    } else if (msg.method) {
      for (const fn of listeners.get(msg.method) ?? []) fn(msg.params);
    }
  };
  const send = (method, params = {}) =>
    new Promise((res, rej) => {
      const i = ++id;
      pending.set(i, { res, rej });
      ws.send(JSON.stringify({ id: i, method, params }));
    });
  const on = (method, fn) => {
    if (!listeners.has(method)) listeners.set(method, []);
    listeners.get(method).push(fn);
  };
  const evaluate = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails).slice(0, 800));
    return r.result.value;
  };
  return { ws, send, on, evaluate, close: () => ws.close() };
}

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}`) {
  const [cmd, arg] = process.argv.slice(2);
  const c = await connect();
  if (cmd === 'nav') {
    await c.send('Page.enable');
    const loaded = new Promise((r) => c.on('Page.loadEventFired', r));
    await c.send('Page.navigate', { url: arg });
    await loaded;
    console.log('loaded', arg);
  } else if (cmd === 'eval') {
    console.log(JSON.stringify(await c.evaluate(arg), null, 1));
  }
  c.close();
}
