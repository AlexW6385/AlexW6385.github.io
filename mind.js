/* Polyphony replay: a group's meeting room. Every member listens to each new thought and a few
   choose to speak; members can hand the investigator a task and ask for a vote; the secretary
   decides whether to call one; a vote weighs the members on the question, then counts. */
(() => {
  const root = document.querySelector('[data-sim="mind"]');
  if (!root) return;
  const NS = 'http://www.w3.org/2000/svg';
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const wait = ms => new Promise(r => setTimeout(r, reduce ? 0 : ms));
  const svg = root.querySelector('svg.ring');
  svg.setAttribute('viewBox', '-75 -10 570 440');
  const vg = svg.querySelector('.voices'), sg = svg.querySelector('.spokes');
  const logEl = root.querySelector('#mind-log'), cad = root.querySelector('#cadence');
  const $ = id => root.querySelector('#' + id);

  const NAMES = ['life', 'discipline', 'safety', 'tech', 'knowledge', 'money', 'people', 'culture', 'future'];
  const V = {};
  NAMES.forEach((name, i) => {
    const a = -Math.PI / 2 + i * 2 * Math.PI / NAMES.length;
    const x = 210 + 150 * Math.cos(a), y = 215 + 150 * Math.sin(a);
    const line = document.createElementNS(NS, 'line');
    line.setAttribute('x1', x); line.setAttribute('y1', y); line.setAttribute('x2', 210); line.setAttribute('y2', 215);
    sg.appendChild(line);
    const g = document.createElementNS(NS, 'g');
    g.setAttribute('class', 'voice');
    const c = document.createElementNS(NS, 'circle');
    c.setAttribute('cx', x); c.setAttribute('cy', y); c.setAttribute('r', 13);
    const t = document.createElementNS(NS, 'text');
    const ca = Math.cos(a), lx = 210 + 172 * ca, ly = 215 + 176 * Math.sin(a) + 5;
    t.setAttribute('x', lx); t.setAttribute('y', ly);
    t.setAttribute('text-anchor', ca > 0.25 ? 'start' : ca < -0.25 ? 'end' : 'middle');
    t.textContent = name;
    g.append(c, t); vg.appendChild(g);
    V[name] = { g, line };
  });
  const ROLE = {};
  [['secretary', -70, 396], ['investigator', 360, 396]].forEach(([name, x, y]) => {
    const g = document.createElementNS(NS, 'g');
    g.setAttribute('class', 'role');
    const r = document.createElementNS(NS, 'rect');
    r.setAttribute('x', x); r.setAttribute('y', y); r.setAttribute('width', 130); r.setAttribute('height', 36); r.setAttribute('rx', 6);
    const t = document.createElementNS(NS, 'text');
    t.setAttribute('x', x + 65); t.setAttribute('y', y + 23); t.textContent = name;
    g.append(r, t); svg.appendChild(g);
    ROLE[name] = g;
  });
  const role = (name, on) => ROLE[name].classList.toggle('on', on);

  const SCRIPTS = [
    {
      q: 'A storm is forecast for Saturday, the day of our festival. Go ahead or postpone?',
      rounds: [
        { say: [['safety', 'Depends on the warning level. A field of tents and people in a severe thunderstorm is the one place not to be.'],
                ['culture', 'We have promised this festival for months. Postponing kills the momentum; move it under cover instead.']],
          ask: ['safety', 'Saturday’s forecast for our area: warning level, wind and timing.'] },
        { say: [['money', 'The tent and stage deposits are lost if we cancel inside 48 hours. A day’s move costs about the same as going ahead indoors.'],
                ['life', 'Whatever we pick, people need to know by Thursday to rearrange childcare and travel.']],
          report: ['safety', 'Saturday: severe thunderstorm watch 14:00–20:00, gusts to 90 km/h. Sunday: clear, light wind. Source: the national weather service’s forecast, issued this morning.'] },
        { say: [['people', 'Most volunteers I heard from can do Sunday; two vendors cannot.'],
                ['discipline', 'We agreed that a safety call outranks the schedule. If the watch holds, that settles which way we lean.'],
                ['future', 'Moving it a day is cheap to undo. Holding it in a storm is not.']] },
      ],
      want: 7,
      secretary: 'the alternatives are on the table and argued; calling a vote',
      during: ['tech', 'The sound system packs in an hour either way; tell me by Friday noon.'],
      cadence: {
        q: 'Saturday’s festival, given the storm forecast?',
        weights: [['safety', .17], ['life', .13], ['people', .12], ['money', .11], ['culture', .11], ['discipline', .10], ['future', .09], ['tech', .09], ['knowledge', .08]],
        options: [['Move it to Sunday', 71], ['Go ahead Saturday, under cover', 19], ['Cancel this year', 10]],
        digest: 'Decided at 71%: the festival moves to Sunday.',
      },
    },
    {
      q: 'What do you make of people moving to smaller cities?',
      rounds: [
        { say: [['knowledge', 'It has happened before: remote work pulled people out of big cities in 2020 and 2021, and part of it reversed once offices reopened.'],
                ['life', 'For a family it is mostly rent and space. A smaller city buys a spare room for the same money.']] },
        { say: [['culture', 'Smaller cities lose the strangers you only meet in a big one. That matters more than people admit.'],
                ['future', 'Watch broadband and hospitals. They decide whether a town can keep the people it gains.']] },
        { say: [['people', 'People who move often keep their old friends online and struggle to make new ones locally.']] },
      ],
      want: 2,
      secretary: 'this was a question to talk over, not a decision; no vote',
      digest: 'No vote, as it should be: an open question, with five distinct views on the record.',
    },
  ];

  let seq = 0, listens = 0, spoke = 0, busy = false;
  function counters(want) {
    $('seq').textContent = 'seq ' + seq; $('m-listens').textContent = listens; $('m-spoke').textContent = spoke;
    if (want !== undefined) $('m-want').textContent = want + ' of ' + NAMES.length;
  }
  function setAll(cls) { NAMES.forEach(n => { V[n].g.setAttribute('class', 'voice ' + cls); V[n].line.classList.remove('on'); }); }
  function line(text, cls) {
    const empty = logEl.querySelector('.empty'); if (empty) empty.remove();
    const li = document.createElement('li'); li.className = cls; li.textContent = text;
    logEl.appendChild(li); logEl.scrollTop = logEl.scrollHeight;
  }
  function add(who, text, cls) {
    const empty = logEl.querySelector('.empty'); if (empty) empty.remove();
    const li = document.createElement('li');
    if (cls) li.className = cls;
    const b = document.createElement('b'); b.textContent = who + ' ';
    li.append(b, document.createTextNode(text));
    logEl.appendChild(li); logEl.scrollTop = logEl.scrollHeight;
    seq++; counters();
  }

  async function speak(name, text) {
    V[name].g.setAttribute('class', 'voice speaking'); V[name].line.classList.add('on');
    await wait(650);
    add(name, text);
    spoke++; counters();
    V[name].g.setAttribute('class', 'voice quiet'); V[name].line.classList.remove('on');
    await wait(350);
  }

  async function round(r) {
    setAll('listening');
    listens += NAMES.length; counters();
    await wait(850);
    const who = r.say.map(s => s[0]);
    NAMES.forEach(n => V[n].g.setAttribute('class', 'voice ' + (who.includes(n) ? 'listening' : 'quiet')));
    line(`${NAMES.length - who.length} members listened and stayed quiet`, 'quiet');
    await wait(400);
    if (r.report) {
      role('investigator', true);
      await wait(500);
      add('[report]', `for ${r.report[0]}: ${r.report[1]}`, 'report');
      role('investigator', false);
      await wait(400);
    }
    for (const [name, text] of r.say) await speak(name, text);
    if (r.ask) {
      role('investigator', true);
      line(`${r.ask[0]} hands the investigator a task: ${r.ask[1]}`, 'role-line');
      await wait(500);
      role('investigator', false);
    }
  }

  async function vote(c, during) {
    cad.hidden = false; cad.innerHTML = '';
    const h = document.createElement('h4'); h.textContent = 'Vote: ' + c.q;
    const note = document.createElement('p'); note.className = 'weights';
    note.textContent = 'Round 1, members weigh each other on this question:';
    cad.append(h, note);
    setAll('listening');
    listens += NAMES.length; counters();
    await wait(700);
    const w = document.createElement('p'); w.className = 'weights';
    w.textContent = c.weights.map(([n, x]) => `${n} ${x.toFixed(2)}`).join(' · ');
    cad.appendChild(w);
    if (during) { setAll(''); await speak(during[0], during[1]); line('the talk goes on while the vote runs; the vote reads the stream as it was when called', 'quiet'); }
    const r2 = document.createElement('p'); r2.className = 'weights'; r2.textContent = 'Round 2, they vote with those weights; 60% decides:';
    cad.appendChild(r2);
    setAll('listening'); listens += NAMES.length; counters();
    const top = Math.max(...c.options.map(o => o[1]));
    const fills = c.options.map(([label, pct]) => {
      const row = document.createElement('div'); row.className = 'bar' + (pct === top && pct >= 60 ? ' win' : '');
      const l = document.createElement('span'); l.textContent = label;
      const b = document.createElement('b'); b.textContent = pct + '%';
      const track = document.createElement('div'); track.className = 'track';
      const fill = document.createElement('div'); fill.className = 'fill';
      track.appendChild(fill); row.append(l, b, track); cad.appendChild(row);
      return [fill, pct];
    });
    await wait(300);
    fills.forEach(([f, pct]) => { f.style.width = pct + '%'; });
    await wait(1200);
    setAll('');
    const d = document.createElement('p'); d.className = 'digest'; d.textContent = c.digest;
    cad.appendChild(d);
  }

  const buttons = [...root.querySelectorAll('[data-q]')];
  async function play(i) {
    if (busy) return;
    busy = true;
    buttons.forEach(b => { b.disabled = true; b.setAttribute('aria-pressed', b.dataset.q === String(i)); });
    const s = SCRIPTS[i];
    logEl.innerHTML = ''; cad.hidden = true; seq = 0; listens = 0; spoke = 0; counters(0); setAll('');
    add('convener', s.q, 'conscious');
    for (const r of s.rounds) await round(r);
    counters(s.want);
    const motion = s.want * 3 >= NAMES.length * 2;
    line(motion ? `${s.want} of ${NAMES.length} members want a vote, at least two thirds: the secretary looks now`
                : `${s.want} of ${NAMES.length} members want a vote; the room falls quiet and the secretary looks`, 'quiet');
    role('secretary', true);
    await wait(900);
    line('secretary: ' + s.secretary, 'role-line');
    role('secretary', false);
    if (s.cadence) await vote(s.cadence, s.during);
    else {
      setAll('quiet');
      cad.hidden = false; cad.innerHTML = '';
      const d = document.createElement('p'); d.className = 'digest'; d.textContent = s.digest;
      cad.appendChild(d);
      await wait(400); setAll('');
    }
    busy = false;
    buttons.forEach(b => { b.disabled = false; b.setAttribute('aria-pressed', 'false'); });
  }
  buttons.forEach(b => b.addEventListener('click', () => play(Number(b.dataset.q))));
  counters(0);
})();
