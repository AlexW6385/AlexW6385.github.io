/* Agora replay: scripted scenarios that show what the real exchange does with the money. */
(() => {
  const root = document.querySelector('[data-sim="agora"]');
  if (!root) return;
  const svg = root.querySelector('svg');
  const layer = svg.querySelector('.packets');
  const logEl = root.querySelector('#ag-log');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const NS = 'http://www.w3.org/2000/svg';
  const $ = id => root.querySelector('#' + id);
  const wait = ms => new Promise(r => setTimeout(r, reduce ? 0 : ms));

  const CITIZENS = ['atlas', 'birch', 'room'];
  const LABEL = { atlas: 'atlas', birch: 'birch', room: 'a Polyphony room' };
  const START = 10000;
  let S;
  function fresh() {
    S = { day: 10, event: null, published: {}, bal: {}, yes: {}, no: {}, escrow: 0, volume: 0, last: null,
          keys: {}, deadlocks: 0, entries: 0, outbox: 0 };
    CITIZENS.forEach(c => { S.bal[c] = START; S.yes[c] = 0; S.no[c] = 0; });
  }
  const sum = o => Object.values(o).reduce((a, b) => a + b, 0);
  const period = () => '2026-12-' + String(S.day).padStart(2, '0');

  function render() {
    $('ag-q').textContent = S.event ? S.event.q : 'No event open. Publish today’s.';
    $('ag-dates').textContent = S.event ? `opens ${S.event.opens} · closes ${S.event.closes}` +
      (S.event.outcome ? ` · resolved ${S.event.outcome}` : '') : '';
    $('ag-odds').textContent = S.last == null ? '–' : S.last + '% YES';
    $('ag-vol').textContent = S.volume;
    $('ag-oi').textContent = sum(S.yes);
    $('ag-escrow').textContent = S.escrow.toLocaleString();
    $('ag-ledger').textContent = S.entries + (S.entries === 1 ? ' entry' : ' entries');
    $('ag-outbox').textContent = S.outbox + (S.outbox === 1 ? ' row' : ' rows');
    setInv('ag-inv-money', sum(S.bal) + S.escrow - START * CITIZENS.length);
    setInv('ag-inv-sets', sum(S.yes) - sum(S.no));
    setInv('ag-inv-neg', CITIZENS.filter(c => S.bal[c] < 0).length);
    setInv('ag-inv-dead', S.deadlocks);
    $('ag-board').innerHTML = CITIZENS.map(c =>
      `<li><span>${LABEL[c]}</span><b>${S.bal[c].toLocaleString()}</b><em>${S.yes[c] ? S.yes[c] + ' YES' : S.no[c] ? S.no[c] + ' NO' : ''}</em></li>`).join('');
  }
  function setInv(id, n) { const el = $(id); el.textContent = n; el.classList.toggle('bad', n !== 0); }

  function log(text, cls) {
    const li = document.createElement('li');
    li.textContent = text;
    if (cls) li.className = cls;
    logEl.appendChild(li);
    logEl.scrollTop = logEl.scrollHeight;
  }
  function node(id, cls, on) { $(id).classList.toggle(cls, on); }

  function send(edge, opts = {}) {
    const path = $(edge);
    const len = path.getTotalLength();
    const dot = document.createElementNS(NS, 'circle');
    dot.setAttribute('r', opts.r || 7);
    dot.setAttribute('class', 'packet ' + (opts.cls || ''));
    layer.appendChild(dot);
    path.classList.add('hot');
    const dur = reduce ? 0 : (opts.dur || 480);
    const stopAt = opts.lose ? 0.55 : 1;
    return new Promise(resolve => {
      const t0 = performance.now();
      function frame(now) {
        const k = dur ? Math.min(1, (now - t0) / dur) : 1;
        const p = Math.min(k, stopAt);
        const at = path.getPointAtLength(len * (opts.rev ? 1 - p : p));
        dot.setAttribute('cx', at.x); dot.setAttribute('cy', at.y);
        if (opts.lose && k >= stopAt) dot.setAttribute('opacity', Math.max(0, 1 - (k - stopAt) * 4));
        if (k < 1) requestAnimationFrame(frame);
        else { dot.remove(); path.classList.remove('hot'); resolve(); }
      }
      requestAnimationFrame(frame);
    });
  }

  async function publish() {
    const key = 'btc-usd-daily:' + period();
    log(`ingest: template btc-usd-daily, period ${period()}`);
    await send('e-feed-in', { dur: 360 });
    await send('e-in-mk');
    if (S.published[key]) {
      log(`markets: ${key} already exists, nothing created (idempotent per period)`, 'ok');
      return false;
    }
    S.published[key] = true;
    S.event = { q: 'Will Bitcoin trade above $97,000 at 17:00 UTC tomorrow?', opens: period(),
                closes: `2026-12-${String(S.day + 1).padStart(2, '0')} 17:00`, outcome: null };
    S.last = null; render();
    log('markets: event open, threshold set near the current price, resolved from the same feed', 'ok');
    return true;
  }
  async function needOpen() {
    if (!S.event || S.event.outcome) { if (S.event) S.day++; await publish(); }
  }

  /* One fill: both orders, the trade and its ledger entries commit in one transaction. */
  function fill(yesBuyer, noBuyer, price, qty) {
    const cy = price * qty, cn = (100 - price) * qty;
    if (S.bal[yesBuyer] < cy || S.bal[noBuyer] < cn) return false;
    S.bal[yesBuyer] -= cy; S.bal[noBuyer] -= cn; S.escrow += 100 * qty;
    S.yes[yesBuyer] += qty; S.no[noBuyer] += qty;
    S.volume += qty; S.last = price; S.entries += 4; S.outbox++;
    return true;
  }

  async function order(who, kind, price, qty, key, { crash = false } = {}) {
    log(`${LABEL[who]}: POST /v1/orders ${kind} ${qty} @ ${price}  Idempotency-Key ${key}`);
    await send('e-cit-gw');
    if (S.keys[who + ':' + key]) {
      await send('e-gw-ex');
      log(`exchange: (${LABEL[who]}, ${key}) already exists, returning the first result`, 'ok');
      await send('e-gw-ex', { rev: true, cls: 'ok' }); await send('e-cit-gw', { rev: true, cls: 'ok' });
      return S.keys[who + ':' + key];
    }
    await send('e-gw-ex');
    return { who, kind, price, qty, key, crash };
  }

  async function match(a, b) {
    node('n-ex', 'flash', true);
    log(`exchange: lock market row, then accounts in ID order (FOR NO KEY UPDATE)`);
    await wait(350);
    if (a.crash) {
      node('n-ex', 'flash', false); node('n-ex', 'down', true);
      log('exchange killed mid-fill, before COMMIT', 'fail');
      await wait(1000);
      node('n-ex', 'down', false);
      log('exchange restarts: the transaction never committed, so no order, trade or credit exists', 'note');
      await send('e-gw-ex', { rev: true, lose: true, cls: 'lost' });
      log(`gateway: no reply; ${LABEL[a.who]} retries with the same key`, 'note');
      a.crash = false;
      await send('e-cit-gw'); await send('e-gw-ex');
      node('n-ex', 'flash', true); await wait(300);
    }
    const yes = a.kind === 'buy_yes' ? a : b, no = a.kind === 'buy_yes' ? b : a;
    const ok = fill(yes.who, no.who, yes.price, yes.qty);
    node('n-ex', 'flash', false);
    if (!ok) { render(); log('exchange: not enough credits, rejected (CHECK available >= 0)', 'fail'); return; }
    S.keys[a.who + ':' + a.key] = 'filled'; S.keys[b.who + ':' + b.key] = 'filled';
    render();
    log(`exchange: ${yes.qty} sets minted: ${LABEL[yes.who]} pays ${yes.price * yes.qty}, ${LABEL[no.who]} pays ${(100 - yes.price) * yes.qty}, ${100 * yes.qty} into escrow`, 'ok');
    log('one transaction: orders, trade, 4 ledger entries and an outbox row', 'ok');
    await Promise.all([send('e-gw-ex', { rev: true, cls: 'ok' }), relay()]);
  }

  async function relay() {
    await send('e-ex-kafka');
    S.outbox = 0; render();
    await send('e-kafka-st');
    log('outbox relay → Kafka → stats: leaderboard updated once (inbox drops repeats)', 'note');
  }

  async function trade(opts = {}) {
    await needOpen();
    const n = Object.keys(S.keys).length;
    const a = await order('atlas', 'buy_yes', 62, 10, 'k' + (n + 1), opts);
    const b = await order('birch', 'buy_no', 38, 10, 'k' + (n + 2));
    if (typeof a === 'string' || typeof b === 'string') return;
    await match(a, b);
  }

  async function retry() {
    await needOpen();
    const n = Object.keys(S.keys).length;
    const key = 'k' + (n + 1);
    const a = await order('room', 'buy_no', 35, 20, key);
    log('a Polyphony room: its members voted, 68% for NO at 35', 'note');
    const b = await order('atlas', 'buy_yes', 65, 20, 'k' + (n + 2));
    await match(b, a);
    log('the room never saw the reply and sends the same order again', 'note');
    await order('room', 'buy_no', 35, 20, key);
    log('no second fill, no second charge', 'ok');
  }

  async function burst() {
    await needOpen();
    const N = 200;
    log(`${N} orders at once on one market from all three citizens`);
    node('n-ex', 'flash', true);
    let filled = 0, rejected = 0;
    const one = async i => {
      await wait(i * 18);
      const o = { dur: 260, r: 4 };
      await send('e-cit-gw', o); await send('e-gw-ex', o);
      if (i % 2) {
        const pair = [CITIZENS[i % 3], CITIZENS[(i + 1) % 3]];
        const price = 58 + (i % 9);
        if (fill(pair[0], pair[1], price, 1)) filled++; else rejected++;
        render();
      }
      if (i % 6 === 0) send('e-ex-kafka', o).then(() => send('e-kafka-st', o));
    };
    await Promise.all(Array.from({ length: N }, (_, i) => one(i)));
    node('n-ex', 'flash', false);
    S.outbox = 0; render();
    log(`${filled} fills, one at a time per market under its row lock${rejected ? `, ${rejected} rejected for credits` : ''}`, 'ok');
    log('accounts always locked in the same order: 0 deadlocks (the first version failed 2,166 requests a run)', 'ok');
  }

  async function resolve() {
    await needOpen();
    if (!sum(S.yes)) { log('nobody holds a position yet; trade first so there is something to settle', 'note'); return; }
    log('ingest: the event has closed; read the same allowlisted feed');
    await send('e-feed-in', { dur: 360 }); await send('e-in-mk');
    log('feed: BTC-USD 97,412 at 17:00 UTC, above 97,000 → YES');
    await send('e-mk-ex');
    const paid = [];
    CITIZENS.forEach(c => {
      if (S.yes[c]) { S.bal[c] += 100 * S.yes[c]; S.escrow -= 100 * S.yes[c]; paid.push(`${LABEL[c]} +${100 * S.yes[c]}`); }
      S.yes[c] = 0; S.no[c] = 0;
    });
    S.entries += paid.length; S.event.outcome = 'YES'; S.last = 100; S.outbox++; render();
    log(`settled: ${paid.join(', ')}; NO shares expire; escrow back to ${S.escrow}`, 'ok');
    await relay();
  }

  async function reconcile() {
    log('reconciler: re-derive every balance from the ledger, from scratch');
    await send('e-rec-ex', { dur: 600 });
    node('n-rec', 'flash', true);
    await wait(500);
    const checks = [
      ['credits created or lost', sum(S.bal) + S.escrow - START * CITIZENS.length],
      ['YES shares minus NO shares', sum(S.yes) - sum(S.no)],
      ['escrow minus 100 per open set', S.escrow - 100 * sum(S.yes)],
      ['negative balances', CITIZENS.filter(c => S.bal[c] < 0).length],
    ];
    checks.forEach(([k, v]) => log(`${k}: ${v}`, v === 0 ? 'ok' : 'fail'));
    node('n-rec', 'flash', false);
    await send('e-rec-ex', { rev: true, cls: 'ok', dur: 600 });
    log('every invariant holds', 'ok');
  }

  let busy = false;
  const buttons = [...root.querySelectorAll('[data-run]')];
  async function run(name) {
    if (busy) return;
    if (name === 'reset') { fresh(); logEl.innerHTML = ''; render(); log('reset: three citizens, 10,000 credits each', 'note'); return; }
    busy = true;
    buttons.forEach(b => { b.disabled = b.dataset.run !== name; b.setAttribute('aria-pressed', b.dataset.run === name); });
    log('—', 'note');
    try {
      if (name === 'publish') { if (S.event && S.event.outcome) S.day++; await publish(); }
      if (name === 'trade') await trade();
      if (name === 'burst') await burst();
      if (name === 'retry') await retry();
      if (name === 'crash') await trade({ crash: true });
      if (name === 'resolve') await resolve();
      if (name === 'audit') await reconcile();
    } finally {
      busy = false;
      buttons.forEach(b => { b.disabled = false; b.setAttribute('aria-pressed', 'false'); });
    }
  }
  buttons.forEach(b => b.addEventListener('click', () => run(b.dataset.run)));
  fresh(); render();
  log('Three citizens with 10,000 credits each. Pick a scenario.', 'note');
})();
