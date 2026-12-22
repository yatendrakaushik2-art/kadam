/* Kadam: screens. All planning rules live in plan.js, all study data in data.js. */
(function () {
  'use strict';
  const D = window.KADAM_DATA, P = window.KPlan, KEY = 'kadam-v1';
  const $ = (s, r) => (r || document).querySelector(s), app = $('#app');
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const COL = { ren: 'aqua', gi: 'peach', cvs: 'guava', end: 'mango', psy: 'jamun', res: 'sky', hem: 'guava', neu: 'jamun', rhe: 'lime', der: 'peach', sur: 'mint', pat: 'guava', imm: 'lime', obg: 'jamun', ane: 'aqua', ped: 'mango', pha: 'mint', psm: 'sky', rad: 'jamun', mic: 'lime', oph: 'sky', ent: 'peach', ort: 'mango', fmt: 'aqua', phy: 'guava', bio: 'mint', ana: 'peach' };
  const BLK = Object.fromEntries(D.blocks.map(b => [b[0], b]));
  const EXAMS = [['ini', 'INI-CET', '2027-05-22', 'tentative'], ['cms', 'UPSC CMS', '2027-07-18', ''], ['neet', 'NEET PG', '', 'date not announced'], ['rmo', 'Rajasthan MO', '', 'postponed, no date yet']];

  /* ---------- saved state ---------- */
  function fresh() {
    const done = {};
    D.blocks.forEach(b => { if (b[2]) b[6].forEach((p, i) => { if (p[1]) done['a:' + b[0] + ':' + i + '#0'] = 1 }) });   // videos already watched before 22 Dec
    return { v: 1, done, days: {}, log: [], timer: null, set: { speed: 1.25, hours: null, order: null, off: {}, exams: {} } };
  }
  let S;
  try { S = JSON.parse(localStorage.getItem(KEY)) } catch (e) { }
  // A backup or an older save may miss a field: fill it, never crash on it
  const whole = x => { const f = fresh(); if (!x || x.v !== 1 || typeof x.done !== 'object' || !x.done) return f; x.days = x.days || {}; x.log = Array.isArray(x.log) ? x.log : []; x.set = Object.assign(f.set, x.set || {}); x.set.off = x.set.off || {}; x.set.exams = x.set.exams || {}; if (!(x.set.speed >= 1 && x.set.speed <= 3)) x.set.speed = 1.25; if (x.set.order && (x.set.order.length !== D.blocks.length || !x.set.order.every(k => BLK[k]))) x.set.order = null; return x };
  S = whole(S);
  let saveOk = true;
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); saveOk = true } catch (e) { saveOk = false; toast('Could not save on this phone. Take a backup from More.') } };
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => { });

  let cards, byId, modKey;    // modKey: Marrow module -> the step that covers it
  const rebuild = () => { cards = P.build(D, S.set); byId = {}; Object.values(cards).flat().forEach(c => byId[c.id] = c); modKey = {}; Object.values(cards).flat().forEach(c => c.steps.forEach((x, i) => { if (x.mod) modKey[x.mod] = x.k })) };
  rebuild();
  const rename = () => { if (!S.k2) { P.migrate(cards, S.done); S.k2 = 1; save() } };   // ticks saved before 1.4.0
  rename();

  /* ---------- small helpers ---------- */
  // The study day changes at 4 in the morning, so a late night still counts.
  const now = () => new Date(Date.now() + (window.__shift || 0));
  const today = () => P.iso(new Date(now().getTime() - 4 * 3600e3));
  const dt = (s, o) => P.parse(s).toLocaleDateString('en-IN', o);
  const mins = m => { m = Math.round(m); const h = Math.floor(m / 60), r = m % 60; return h ? h + ' h' + (r ? ' ' + r + ' min' : '') : r + ' min' };
  const daysTo = s => Math.round((P.parse(s) - P.parse(today())) / 864e5);
  const blkName = c => c.id[0] === 't' ? 'Sunday' : c.own ? 'My own' : BLK[c.blk][1];

  const own1 = o => typeof o === 'string' ? { t: o, m: 30, on: true } : o || { t: '', m: 30, on: true };   // before 1.3.0 own items were plain text
  function cardOf(id, day) { const c = cardOf0(id, day); return c && P.name(c) }
  function cardOf0(id, day) {
    if (id === 'bad') { const w = (S.days[day] || {}).was, f = w && w.ids.map(i => byId[i]).find(Boolean); return { id: 'bad@' + day, blk: f ? f.blk : null, col: 'sky', head: 'Small day', title: 'This still counts as a day kept', steps: [{ kind: 'mcq', label: 'Any 25 questions from your current topic', min: 35, q: 25 }, { kind: 'recall', label: 'Read the wrong ones and write one line each', min: 15, q: 0 }] } }
    if (id[0] === 't') { const t = P.testSteps(id.slice(2)); return { id, blk: null, col: 'mango', head: t.title, title: P.TESTS[id.slice(2)] ? 'Test, then learn from it, then rest' : 'Rest today. Only this one small thing', steps: t.steps } }
    if (id.startsWith('own:')) { const o = own1((S.days[day].own || [])[+id.slice(4)]); return { id: id + '@' + day, own: 1, col: 'lime', head: o.t, title: 'You added this one', steps: [{ kind: 'own', label: 'Do it now', min: o.m, q: 0 }] } }
    return byId[id];
  }
  const col = c => c.col || COL[c.blk], headOf = c => c.head || BLK[c.blk][1];
  const upto = (c, day) => { const n = S.days[day] && S.days[day].cut && S.days[day].cut[c.id]; return n || c.steps.length };
  const nextStep = (c, day) => { const n = upto(c, day); for (let i = 0; i < n; i++) if (!S.done[c.steps[i].k]) return i; return -1 };

  /* ---------- toast and sheet ---------- */
  let tt;
  function toast(msg, undo) {
    const t = $('#toast'); t.innerHTML = '<span>' + esc(msg) + '</span>' + (undo ? '<button>Undo</button>' : ''); t.className = 'on';
    if (undo) $('button', t).onclick = () => { undo(); t.className = '' };
    clearTimeout(tt); tt = setTimeout(() => t.className = '', undo ? 6000 : 3500);
  }
  function sheet(html, wire) { $('#toast').className = ''; const s = $('#sheet'); s.innerHTML = '<div role="dialog" aria-modal="true">' + html + '</div>'; s.hidden = false; s.onclick = e => { if (e.target === s) closeSheet() }; wire(s) }
  function closeSheet() { $('#sheet').hidden = true; $('#sheet').innerHTML = '' }

  /* ---------- Today ---------- */
  let tab = 'today', sub = null, draft = null;
  const clockHtml = () => { const d = now(); return '<div class="clock"><span class="big" id="clk">' + d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }) + '</span><span>' + dt(today(), { weekday: 'long', day: 'numeric', month: 'long' }) + '</span></div>' };

  function vToday() {
    const day = today(), rec = S.days[day];
    if (day >= P.INI) return vAfter(day);
    if (!rec) return vPick(day);
    const list = rec.ids.map(id => cardOf(id, day)).filter(Boolean), open = list.filter(c => nextStep(c, day) >= 0);
    if (!open.length) return vDone(day, list);
    const c = open[0], i = nextStep(c, day), x = c.steps[i], n = upto(c, day);
    const run = S.timer && S.timer.k === x.k ? S.timer : null;
    app.innerHTML = clockHtml() + '<section class="field ' + col(c) + '"><h1>' + esc(headOf(c)) + '</h1><p class="topic">' + esc(c.title) + '</p>'
      + '<div class="stones" role="img" aria-label="Step ' + (i + 1) + ' of ' + n + '">' + c.steps.slice(0, n).map((s, j) => '<span class="stone' + (S.done[s.k] ? ' ok' : j === i ? ' now' : '') + '"></span>').join('') + '</div>'
      + '<p class="do">' + esc(x.label) + '</p>'
      + '<p class="time' + (run ? ' run' : '') + '" id="tm">' + (run ? '' : 'About ' + mins(x.min) + (x.q ? ', ' + x.q + ' questions' : '')) + '</p>'
      + '<div class="acts">' + (run ? '<button class="btn alt" id="stop">Pause</button>' : '<button class="btn alt" id="start">Start</button>') + '<button class="btn" id="done">Done</button></div></section>'
      + '<div class="then">' + open.slice(1).map(o => '<div class="' + col(o) + '"><span class="dot"></span><span>Then ' + esc(headOf(o)) + '</span></div>').join('') + '</div>'
      + '<div class="links">' + (rec.ids[0] === 'bad' ? '' : '<button class="link" id="bad">I can\'t do much today</button>') + '<button class="link" id="redo">Change today\'s page</button></div>';
    if ($('#start')) $('#start').onclick = () => { const left = S.paused && S.paused.k === x.k ? S.paused.left : x.min * 60e3; S.timer = { k: x.k, end: now().getTime() + left, name: x.label }; delete S.paused; save(); draw() };
    if ($('#stop')) $('#stop').onclick = () => { S.paused = { k: S.timer.k, left: Math.max(0, S.timer.end - now().getTime()) }; S.timer = null; save(); draw() };
    $('#done').onclick = () => finish(c, i, day);
    if ($('#bad')) $('#bad').onclick = () => { S.days[day] = { ids: ['bad'], was: rec }; S.timer = null; save(); draw() };
    $('#redo').onclick = () => { { const p = P.propose(cards, S.done, S.set, day); draft = { day, ids: p.ids, on: p.ids.map(() => true), own: (rec.own || []).map(own1).filter((o, j) => !S.done['own:' + j + '@' + day + '#0']), cut: p.cut || {} }; S.draft = draft } Object.keys(S.done).forEach(k => { if (k.startsWith('own:') && k.includes('@' + day)) delete S.done[k] }); delete S.days[day]; S.timer = null; save(); draw() };
    tick();
  }
  function finish(c, i, day) {
    const x = c.steps[i], k = x.k;
    S.done[k] = day; S.timer = null; delete S.paused; save(); draw();
    const undo = () => { delete S.done[k]; save(); draw() };
    if (x.kind === 'mcq' || x.kind === 'marrow' || x.kind === 'pyq' || x.kind === 'test' || c.id.startsWith('bad@')) askMistakes(c, undo); else toast('Step done', undo);
  }
  function askMistakes(c, undo) {
    sheet('<h2>What did you get wrong?</h2><p>One short line for each fact. You will read these every Sunday.</p><textarea class="field-in" id="mt" aria-label="Your mistakes, one per line"></textarea><div class="acts"><button class="btn plain" id="mno">Nothing to add</button><button class="btn" id="mok">Save mistakes</button></div>', s => {
      $('#mno').onclick = () => { closeSheet(); toast('Step done', undo) };
      $('#mok').onclick = () => { const L = $('#mt').value.split('\n').map(t => t.trim()).filter(Boolean); L.forEach(t => S.log.push({ d: today(), b: c.blk || '', t })); save(); closeSheet(); toast(L.length ? L.length + (L.length > 1 ? ' mistakes saved' : ' mistake saved') : 'Step done', undo) };
    });
  }

  // A changed setting refits the suggestions but keeps what he wrote himself
  function dropDraft() { const d = draft || S.draft, day = today(); draft = null; delete S.draft; if (d && d.day === day && d.own.length && !S.days[day]) { const p = P.propose(cards, S.done, S.set, day); S.draft = { day, ids: p.ids, on: p.ids.map(() => true), own: d.own, cut: p.cut || {}, off: p.off } } }

  /* Morning page: he decides, the app only suggests */
  function vPick(day) {
    if (!draft && S.draft && S.draft.day === day) draft = S.draft;
    if (draft && draft.day === day && draft.ids.some(id => !cardOf(id, day))) { const own = draft.own || []; draft = null; const p = P.propose(cards, S.done, S.set, day); draft = { day, ids: p.ids.slice(), on: p.ids.map(() => true), own, cut: p.cut || {}, off: p.off } }   // the plan was updated since this page was drafted
    if (!draft || draft.day !== day) { const p = P.propose(cards, S.done, S.set, day); draft = { day, ids: p.ids.slice(), on: p.ids.map(() => true), own: [], cut: p.cut || {}, off: p.off } }
    const keep = () => { S.draft = draft; save(); draw() };
    const T = draft.ids.map(id => cardOf(id, day)), m = T.reduce((s, c, i) => s + (draft.on[i] ? stepsLeft(c, draft.cut[c.id]) : 0), 0) + draft.own.reduce((s, o) => s + (o.on ? o.m : 0), 0);
    app.innerHTML = clockHtml() + '<div class="page"><h1>Today\'s page</h1><p>' + (draft.off ? 'You marked today as a day off. Rest.' : 'These fit today. Each card lists what to do and where. Tap a card to leave it for another day, or add your own.') + '</p>'
      + (stale(day) ? '<div class="note"><b>No step was ticked yesterday, so the same topics are here again.</b> Kadam moves on only when a step is marked done.</div>' : '')
      + (T.some(c => c.ph) ? '<button class="btn plain wide" id="did">I already did some of this</button>' : '')
      + T.map((c, i) => '<button class="pick ' + col(c) + '" data-i="' + i + '" aria-pressed="' + draft.on[i] + '"><span class="grow"><b>' + esc(headOf(c)) + '</b><small>' + esc(c.title) + '</small>' + todo(c, draft.cut[c.id]) + '</span><span class="m">' + mins(stepsLeft(c, draft.cut[c.id])) + '</span></button>').join('')
      + draft.own.map((o, i) => '<div class="pick mine lime" aria-pressed="' + o.on + '"><button class="grow" data-o="' + i + '" aria-pressed="' + o.on + '"><b>' + esc(o.t) + '</b><small>Added by you</small></button><button class="m" data-e="' + i + '" aria-label="Change ' + esc(o.t) + ', ' + mins(o.m) + '">' + mins(o.m) + '</button></div>').join('')
      + '<div class="add"><input class="field-in" id="own" placeholder="Write one more thing" aria-label="Write one more thing" enterkeyhint="done"><button class="btn plain" id="add">Add</button></div>'
      + '<div class="acts stick"><button class="btn" id="go">' + (m ? 'This is my day, ' + mins(m) : 'This is my day') + '</button></div></div>';
    app.querySelectorAll('[data-i]').forEach(b => b.onclick = () => { draft.on[b.dataset.i] = !draft.on[b.dataset.i]; keep() });
    app.querySelectorAll('[data-o]').forEach(b => b.onclick = () => { const o = draft.own[b.dataset.o]; o.on = !o.on; keep() });
    app.querySelectorAll('[data-e]').forEach(b => b.onclick = () => askTime(draft.own[b.dataset.e], +b.dataset.e, keep));
    if ($('#did')) $('#did').onclick = () => askDid(T.filter(c => c.ph));
    const add = () => { const t = $('#own').value.trim(); if (t) askTime({ t, m: 30, on: true }, -1, keep); else $('#own').focus() };
    $('#add').onclick = add; $('#own').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); add() } };
    $('#go').onclick = () => {
      if ($('#own').value.trim()) return add();           // something is typed but not added yet
      const own = draft.own.filter(o => o.on);
      S.days[day] = { ids: draft.ids.filter((x, i) => draft.on[i]).concat(own.map((o, i) => 'own:' + i)), own, cut: draft.cut }; draft = null; delete S.draft; save(); draw();
    };
  }
  // True when yesterday was a study day and nothing was marked done on it
  const stale = day => { const y = P.addDays(day, -1); return y >= '2026-12-21' && !P.isSun(y) && !S.set.off[y] && !Object.values(S.done).includes(y) };
  /* Work done without the app: tick it here and the page moves on to the next topics */
  function askDid(L) {
    const on = {};
    sheet('<h2>What have you already done?</h2><p>Tick it and new topics take its place.</p>' + L.map(c => '<h3>' + esc(c.title) + '</h3>' + c.steps.filter(x => !S.done[x.k]).map(x => '<button class="row ' + col(c) + '" data-s="' + esc(x.k) + '" aria-pressed="false"><span class="grow">' + esc(x.label) + '</span><span class="mk"><i></i></span></button>').join('')).join('') + '<div class="acts"><button class="btn plain" id="dx">Cancel</button><button class="btn" id="ds">Save</button></div>', s => {
      s.querySelectorAll('[data-s]').forEach(b => b.onclick = () => { const k = b.dataset.s; on[k] = !on[k]; b.setAttribute('aria-pressed', on[k]); $('.mk', b).classList.toggle('on', on[k]) });
      $('#dx').onclick = closeSheet;
      $('#ds').onclick = () => {
        const K = Object.keys(on).filter(k => on[k]); closeSheet(); if (!K.length) return;
        K.forEach(k => S.done[k] = P.addDays(today(), -1)); dropDraft(); save(); draw(true);
        toast(K.length + (K.length > 1 ? ' steps marked done' : ' step marked done'), () => { K.forEach(k => delete S.done[k]); dropDraft(); save(); draw() });
      };
    });
  }
  /* Name and exact time of an item he adds himself. at = its place in the list, -1 for a new one */
  function askTime(o, at, keep) {
    sheet('<h2>How long will it take?</h2><input class="field-in" id="ot" aria-label="What to do" value="' + esc(o.t) + '"><div class="hm"><label><input class="field-in" id="oh" type="number" inputmode="numeric" min="0" max="16" step="1" value="' + Math.floor(o.m / 60) + '"> hours</label><label><input class="field-in" id="om" type="number" inputmode="numeric" min="0" max="59" step="1" value="' + o.m % 60 + '"> minutes</label></div><div class="acts">' + (at < 0 ? '<button class="btn plain" id="ox">Cancel</button>' : '<button class="btn plain" id="ox">Remove</button>') + '<button class="btn" id="ok">' + (at < 0 ? 'Add' : 'Save') + '</button></div>', () => {
      ['oh', 'om'].forEach(i => $('#' + i).onfocus = e => e.target.select());
      $('#ox').onclick = () => { closeSheet(); if (at >= 0) { const x = draft.own.splice(at, 1)[0]; keep(); toast('Removed', () => { draft.own.splice(at, 0, x); keep() }) } };
      $('#ok').onclick = () => {
        const t = $('#ot').value.trim(), m = Math.round((parseFloat($('#oh').value) || 0) * 60 + (parseFloat($('#om').value) || 0));
        if (!t) return $('#ot').focus(); if (m < 1 || m > 960) { $('#om').focus(); return toast('Type a time between 1 minute and 16 hours') }
        const n = { t, m, on: true }; if (at < 0) draft.own.push(n); else draft.own[at] = n; closeSheet(); keep();
      };
    });
  }
  // What exactly is left in a card: each step with its place (CoreBTR app, BTR book, Marrow) and time
  function todo(c, n) {
    const all = c.steps.slice(0, n || c.steps.length), L = all.filter(x => !S.done[x.k]), was = all.length - L.length;
    const note = c.ph === 'a' && S.done[c.steps[0].k] && L.length ? 'Video already watched. Left to do:' : was && L.length ? was + (was > 1 ? ' steps' : ' step') + ' already done. Left to do:' : '';
    return (note ? '<span class="st note2">' + note + '</span>' : '') + L.slice(0, 6).map(x => '<span class="st">' + esc(x.label) + '<i>' + (x.q ? x.q + ' questions, ' : '') + mins(x.min) + '</i></span>').join('') + (L.length > 6 ? '<span class="st note2">and ' + (L.length - 6) + ' more steps</span>' : '');
  }
  const stepsLeft = (c, n) => c.steps.slice(0, n || c.steps.length).reduce((s, x, i) => s + (S.done[x.k] ? 0 : x.min), 0);

  function vDone(day, list) {
    const tm = P.propose(cards, S.done, S.set, P.addDays(day, 1)), f = tm.ids[0] && cardOf(tm.ids[0], day), more = P.propose(cards, S.done, S.set, P.isSun(day) ? P.addDays(day, 1) : day).ids.find(i => !S.days[day].ids.includes(i) && i[0] !== 't');
    app.innerHTML = clockHtml() + '<section class="field mint"><h1>Done for today</h1><p class="topic">' + (list.length ? 'You finished everything you put on the page.' : 'Nothing on the page today.') + '</p><div class="stones">' + list.map(() => '<span class="stone ok"></span>').join('') + '</div><p class="do">Close the book and rest.</p>' + (f ? '<p class="time">Tomorrow starts with ' + esc(headOf(f)) + '.</p>' : '') + '<div class="acts">' + (more ? '<button class="btn alt" id="more">I want one more</button>' : '') + '</div></section>';
    if ($('#more')) $('#more').onclick = () => { S.days[day].ids.push(more); save(); draw() };
  }
  function vAfter(day) {
    app.innerHTML = clockHtml() + '<section class="field mango"><h1>' + (day === P.INI ? 'INI-CET today' : 'INI-CET is over') + '</h1><p class="topic">' + (day === P.INI ? 'You have done the work. Read each question to its last line.' : 'Rest a few days. Then make the next plan with fresh eyes.') + '</p></section>';
  }

  /* ---------- Subjects ---------- */
  function prog(k, ph) { const L = cards[ph].filter(c => c.blk === k), all = L.reduce((s, c) => s + c.steps.length, 0), d = L.reduce((s, c) => s + c.steps.filter(x => S.done[x.k]).length, 0); return [d, all] }
  const order = () => S.set.order || P.ORDER;
  function vSubjects() {
    if (sub) return vSubject(sub);
    app.innerHTML = '<div class="page"><h1>Subjects</h1><p>First round, topics finished.</p>' + order().map(k => {
      const L = cards.a.filter(c => c.blk === k), d = L.filter(c => P.isDone(c, S.done)).length;
      return '<button class="row ' + COL[k] + '" data-k="' + k + '"><span class="tile">' + d + '/' + L.length + '</span><span class="grow"><b>' + esc(BLK[k][1]) + '</b><small>' + BLK[k][8] + ' videos, ' + BLK[k][9].length + ' topic QBanks</small></span></button>'
    }).join('') + '</div>';
    app.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { sub = b.dataset.k; draw(true) });
  }
  /* CoreBTR question banks. A bank has its own tick (Q:subject:n for a topic QBank, S:subject:zv|pyq|ex for a smart module).
     It also counts as done when the plan's steps have covered it, and ticking it marks those steps, so nothing is planned twice.
     S.via remembers which steps a bank tick marked, so that unticking takes back only those. */
  const stepsOf = (k, kind, i) => (kind === 'zv' ? ['a:' + k + ':' + i + '#2'] : kind === 'pyq' ? ['b:' + k + ':pyq:' + i] : ['f:' + k + ':rest:' + i]);
  const every = (k, kind) => BLK[k][6].flatMap((p, i) => stepsOf(k, kind, i));
  const partSteps = (k, i) => ['zv', 'pyq', 'ex'].flatMap(x => stepsOf(k, x, i));
  const has = L => L.every(x => S.done[x]);
  function bankOn(id) {
    if (S.done[id]) return true;
    const [t, k, n] = id.split(':');
    if (t === 'Q') return has(partSteps(k, BLK[k][9][n][2]));
    return has(every(k, 'zv')) && (n === 'zv' || has(every(k, n)));
  }
  function setBank(id, on) {
    const [t, k, n] = id.split(':'), via = S.via = S.via || {}, T = BLK[k][9], part = t === 'Q' ? T[n][2] : -1;
    const mates = T.map((x, i) => 'Q:' + k + ':' + i).filter((x, i) => T[i][2] === part);
    if (on) {
      S.done[id] = today();
      const L = t === 'Q' ? (has(mates) ? partSteps(k, part) : []) : every(k, n).concat(n !== 'zv' && bankOn('S:' + k + ':pyq') && bankOn('S:' + k + ':ex') ? every(k, 'zv') : []);
      L.forEach(x => { if (!S.done[x]) { S.done[x] = today(); via[x] = id } });
      return;
    }
    if (t === 'Q' && has(partSteps(k, part))) mates.forEach(m => { if (!S.done[m]) S.done[m] = today() });   // the other topics of this video stay done
    delete S.done[id];
    const mine = t === 'Q' ? mates : [id];
    Object.keys(via).forEach(x => { if (mine.includes(via[x])) { delete S.done[x]; delete via[x] } });
    if (bankOn(id)) (t === 'Q' ? stepsOf(k, 'ex', part) : every(k, n)).forEach(x => { delete S.done[x]; delete via[x] });
  }
  const qrow = (id, name, note) => { const on = bankOn(id); return '<div class="row"><span class="grow">' + esc(name) + '<br><small>' + esc(note) + '</small></span><button class="mk' + (on ? ' on' : '') + '" data-q="' + id + '" aria-pressed="' + on + '" aria-label="' + esc(name) + ' done"><i></i></button></div>' };
  function vSubject(k) {
    const b = BLK[k], L = cards.a.filter(c => c.blk === k), M = D.mods.filter(m => m[4] === k), rounds = [['b', 'Second round'], ['f', 'Third round'], ['c', 'INI-CET sprint']];
    const mk = (id, i, lab) => '<button class="mk' + (S.done[id + '#' + i] ? ' on' : '') + '" data-d="' + id + '#' + i + '" aria-pressed="' + !!S.done[id + '#' + i] + '" aria-label="' + esc(lab) + '"><i></i></button>';
    app.innerHTML = '<div class="page"><button class="back" id="bk">Back to subjects</button><div class="head ' + COL[k] + '"><h1>' + esc(b[1]) + '</h1><p>' + b[3] + ' CoreBTR questions, ' + M.reduce((s, m) => s + m[3], 0) + ' on Marrow</p></div>'
      + '<h2>CoreBTR videos, ' + b[8] + '</h2><div class="cols"><span>Watched</span><span>Revised</span></div><div class="' + COL[k] + '">'
      + L.map((c, i) => '<div class="row"><span class="grow">' + esc(c.title) + (b[6][i][1] ? '' : '<br><small>No video, read it from the BTR book</small>') + '</span><span class="marks">' + mk(c.id, 0, c.title + ', watched') + mk(c.id, 1, c.title + ', revised') + '</span></div>').join('') + '</div>'
      + '<h2>CoreBTR topic QBanks, ' + b[9].length + '</h2><div class="' + COL[k] + '">' + b[9].map((t, i) => qrow('Q:' + k + ':' + i, t[0], t[1] + ' questions')).join('') + '</div>'
      + '<h2>CoreBTR smart modules, 3</h2><p>These hold the same questions as the topic QBanks, sorted another way.</p><div class="' + COL[k] + '">'
      + qrow('S:' + k + ':zv', '#ZVRecommended Qs', b[4] + ' questions, first round') + qrow('S:' + k + ':pyq', 'PYQs', b[5] + ' questions, second round') + qrow('S:' + k + ':ex', 'All QBank Qs (Excluding PYQs)', b[7] + ' questions, finished in the third round') + '</div><h2>Rounds</h2>'
      + rounds.map(([p, n]) => { const [d, a] = prog(k, p); return '<div class="set"><span>' + n + '</span><b>' + d + ' of ' + a + ' steps</b></div>' }).join('')
      + '<h2>Marrow, all ' + M.length + ' modules</h2><p>Every one is planned before INI-CET. The groups only show the order.</p>'
      + [[1, 'In the second round'], [2, 'In the third round'], [3, 'At the end of the third round']].map(([t, n]) => { const g = M.filter(m => m[5] === t); return g.length ? '<h3>' + n + '</h3>' + '<div class="' + COL[k] + '">' + g.map(m => { const q = modKey[m[0] + '|' + m[1]]; return '<div class="row"><span class="grow">' + esc(m[2]) + '<br><small>' + (m[3] ? m[3] + ' questions' : 'question count not read') + '</small></span><button class="mk' + (S.done[q] ? ' on' : '') + '" data-d="' + q + '" aria-pressed="' + !!S.done[q] + '" aria-label="' + esc(m[2]) + ' done"><i></i></button></div>' }).join('') + '</div><br>' : '' }).join('') + '</div>';
    $('#bk').onclick = () => { sub = null; draw(true) };
    app.querySelectorAll('[data-q]').forEach(x => x.onclick = () => { setBank(x.dataset.q, !bankOn(x.dataset.q)); dropDraft(); save(); draw() });
    app.querySelectorAll('[data-d]').forEach(x => x.onclick = () => { const q = x.dataset.d; if (S.done[q]) delete S.done[q]; else S.done[q] = today(); save(); x.classList.toggle('on'); x.setAttribute('aria-pressed', !!S.done[q]) });
  }

  /* ---------- Plan ---------- */
  function forward() {      // from tomorrow if today's page is made, assuming that page gets finished
    const day = today(), rec = S.days[day], done = Object.assign({}, S.done); let from = day;
    if (rec) { rec.ids.forEach(id => { const c = byId[id]; if (c) c.steps.slice(0, upto(c, day)).forEach(x => done[x.k] = 1) }); from = P.addDays(day, 1) }
    return P.walk(cards, done, S.set, from, Math.max(8, daysTo(P.INI)));
  }
  function vPlan() {
    const w = forward(), cur = P.phaseFor(cards, S.done, today());
    const nice = d => dt(d, { day: 'numeric', month: 'short' });
    app.innerHTML = '<div class="page"><h1>Plan</h1><p>Miss a day and nothing turns red. The next day simply carries on, and these dates move.</p><ol class="path">'
      + P.PHASES.map((p, i) => { const e = w.ends[p.id], late = e && p.id === 'a' && e > '2027-01-31'; return '<li class="' + (p.id === cur ? 'cur' : '') + '"><span class="tile ' + ['aqua', 'mango', 'guava', 'jamun'][i] + '">' + (i + 1) + '</span><div><b>' + p.name + '</b><span>' + p.what + '</span><span>' + (cards[p.id].every(c => P.isDone(c, S.done)) ? 'Finished' : e ? 'Ends about ' + nice(e) + (late ? ', a little after January' : '') : 'Will not fit before INI-CET at this pace. Do the first cards of each day; the most asked work comes first.') + '</span></div></li>' }).join('') + '</ol>'
      + '<h2>Finished so far</h2>' + (() => { const main = Object.values(cards).flat().flatMap(c => c.steps), qa = k => main.reduce((s, x) => s + (x.kind === k && !/:again:/.test(x.k) ? x.q : 0), 0).toLocaleString('en-IN'), qd = k => main.reduce((s, x) => s + (x.kind === k && S.done[x.k] && !/:again:/.test(x.k) ? x.q : 0), 0).toLocaleString('en-IN'); const V = cards.a, v = V.filter(c => S.done[c.id + '#0']).length, md = D.mods.filter(m => S.done[modKey[m[0] + '|' + m[1]]]).length, tp = D.schema.filter(x => S.topics && S.topics[x[0]]).length; return [['CoreBTR videos', v, V.length], ['CoreBTR topic QBanks', D.blocks.reduce((s, b) => s + b[9].filter((t, i) => bankOn('Q:' + b[0] + ':' + i)).length, 0), D.blocks.reduce((s, b) => s + b[9].length, 0)], ['CoreBTR questions', qd('mcq'), qa('mcq')], ['Marrow modules', md, D.mods.length], ['Marrow questions', qd('marrow'), qa('marrow')], ['Marrow PYQ questions', qd('pyq'), qa('pyq')], ['Sunday tests', Object.keys(P.TESTS).filter(d => S.done['t:' + d + '#0']).length, Object.keys(P.TESTS).length], ['Important topics', tp, D.schema.length]].map(([n, a, b]) => '<div class="exam"><span>' + n + '</span><b>' + a + ' of ' + b + '</b></div>').join('') })()
      + '<h2>Next 7 days</h2>' + w.days.slice(0, 7).map(d => '<div class="wk"><time>' + dt(d.date, { weekday: 'short', day: 'numeric' }) + '</time><div>' + (d.off ? 'Day off' : [...new Set(d.ids.map(id => headOf(cardOf(id, d.date))))].map(esc).join(', ') || 'Free') + '</div></div>').join('')
      + '<h2>Exams</h2>' + EXAMS.map(([k, n, df, note]) => { const v = S.set.exams[k] || df, g = v && daysTo(v); return '<div class="exam"><span>' + n + '</span><b>' + (v ? (g > 0 ? g + ' days' : g === 0 ? 'Today' : 'Done') + (note && !S.set.exams[k] ? ', ' + note : '') : note) + '</b></div>' }).join('') + '</div>';
  }

  /* ---------- More ---------- */
  function vMore() {
    const pages = { mist: vMist, imp: vImp, how: vHow, set: vSet };
    if (sub && pages[sub]) return pages[sub]();
    app.innerHTML = '<div class="page"><h1>More</h1>' + [['mist', 'My mistakes', S.log.length + ' saved', 'guava'], ['imp', 'Important topics', 'Tick the ones you have completed', 'mango'], ['how', 'How this plan works', 'The rules on one page', 'mint'], ['set', 'Settings and backup', 'Hours, days off, order, exam dates', 'sky']].map(([k, n, t, c]) => '<button class="row ' + c + '" data-k="' + k + '"><span class="tile"></span><span class="grow"><b>' + n + '</b><small>' + t + '</small></span></button>').join('') + '</div>';
    app.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { sub = b.dataset.k; draw(true) });
  }
  const back = '<button class="back" id="bk">Back</button>', wireBack = () => $('#bk').onclick = () => { sub = null; draw(true) };
  function vMist() {
    app.innerHTML = '<div class="page">' + back + '<h1>My mistakes</h1><p>Newest first. Tap Known when a fact has stayed with you.</p><div class="' + 'guava">' + (S.log.map((l, i) => [l, i]).reverse().map(([l, i]) => '<div class="row"><span class="grow">' + esc(l.t) + '<br><small>' + (l.b && BLK[l.b] ? esc(BLK[l.b][1]) + ', ' : '') + dt(l.d, { day: 'numeric', month: 'short' }) + '</small></span><button class="link" data-x="' + i + '">Known</button></div>').join('') || '<div class="note">Empty for now. After each set of questions, write one line for every fact you got wrong.</div>') + '</div></div>';
    wireBack(); app.querySelectorAll('[data-x]').forEach(b => b.onclick = () => { const r = S.log.splice(+b.dataset.x, 1)[0]; save(); draw(); toast('Removed', () => { S.log.push(r); save(); draw() }) });
  }
  function vImp() {
    app.innerHTML = '<div class="page">' + back + '<h1>Important topics</h1><p>Your own list. Tick a topic when you feel it is complete. Ticking changes nothing in the plan.</p><input class="field-in" id="q" type="search" placeholder="Search a topic" aria-label="Search a topic"><div id="list"></div></div>';
    wireBack();
    let n = 40; const T = S.topics = S.topics || {};
    $('#list').onclick = e => { const b = e.target.closest('[data-t]'); if (!b) return; const t = b.dataset.t; if (T[t]) delete T[t]; else T[t] = today(); save(); b.classList.toggle('on'); b.setAttribute('aria-pressed', !!T[t]) };
    const show = () => { const q = $('#q').value.trim().toLowerCase(), L = q ? D.schema.filter(x => x[0].toLowerCase().includes(q)) : D.schema; $('#list').innerHTML = L.slice(0, n).map(x => '<div class="row mango"><span class="grow">' + esc(x[0]) + '<br><small>' + x[1] + ' questions touch this</small></span><button class="mk' + (T[x[0]] ? ' on' : '') + '" data-t="' + esc(x[0]) + '" aria-pressed="' + !!T[x[0]] + '" aria-label="' + esc(x[0]) + ' done"><i></i></button></div>').join('') + (L.length > n ? '<div class="acts"><button class="btn plain" id="mr">Show 40 more</button></div>' : L.length ? '' : '<div class="note">No topic with that name. Try a shorter word.</div>'); if ($('#mr')) $('#mr').onclick = () => { n += 40; show() } };
    $('#q').oninput = () => { n = 40; show() }; show();
  }
  function vHow() {
    app.innerHTML = '<div class="page">' + back + '<h1>How this plan works</h1><h2>A topic is done when</h2><ol class="rules"><li>You watched the video once with the BTR book open. No rewriting notes.</li><li>The same day, you revised every page in the BTR book, closed it and wrote it on paper. Time is set at about 5 minutes a page.</li><li>You did its share of the subject\'s #ZVRecommended Qs.</li><li>You wrote one line for each wrong one.</li></ol>'
      + '<h2>The four rounds</h2><ol class="rules"><li>By about 1 February: the whole course once, with 3,300 questions.</li><li>By 8 March: second revision, every CoreBTR PYQ, Marrow NEET PG 2022 to 2026 papers, the most asked Marrow modules.</li><li>By 30 April: third revision, the rest of CoreBTR and all of Marrow. Then the oldest papers, in the days that remain.</li><li>By 17 May: fourth revision, INI-CET 2023 to 2026 papers, and your wrong Marrow questions again.</li></ol>'
      + '<h2>On a bad day</h2><ol class="rules"><li>Tap "I can\'t do much today". 25 questions keep the day alive.</li><li>Never two empty days in a row.</li><li>Do not double up the next day. Just carry on.</li></ol>'
      + '<h2>What is a guess</h2><p>Question counts for each topic are close estimates, because CoreBTR shows them only for a whole subject. Which Marrow module counts as most asked was matched by name to the important topics list.</p><h2>Previous year papers</h2><p>All 6,118 Marrow PYQ questions are planned, at one minute each because you meet them first in CoreBTR. The oldest papers (NEET PG 2018 to 2021, AIIMS 2017 to 2020) are the very last cards of the third round. The plan has no spare days now. If days are lost, those oldest papers are what gets left, and the Plan page will say so.</p></div>';
    wireBack();
  }
  function vSet() {
    const o = order();
    app.innerHTML = '<div class="page">' + back + '<h1>Settings</h1>'
      + '<label class="set"><span>Study hours a day<br><small>Empty means 9 in December, 10 in January, 11 from February. With less, the full course does not fit before INI-CET</small></span><input id="hrs" type="number" inputmode="decimal" min="1" max="16" step="any" value="' + (S.set.hours || '') + '"></label>'
      + '<label class="set"><span>Video speed</span><input id="spd" type="number" inputmode="decimal" min="1" max="3" step="any" value="' + S.set.speed + '"></label>'
      + '<label class="set"><span>Add a day off</span><input id="off" type="date"></label>'
      + Object.keys(S.set.off).sort().filter(d => d >= today()).map(d => '<div class="set"><span>' + dt(d, { weekday: 'long', day: 'numeric', month: 'long' }) + '</span><button class="link" data-off="' + d + '">Remove</button></div>').join('')
      + '<h2>Exam dates</h2><p>Changing INI-CET here changes the countdown only. Tell Claude if the date moves, so the plan can be refitted.</p>' + EXAMS.map(([k, n, df]) => '<label class="set"><span>' + n + '</span><input type="date" data-ex="' + k + '" value="' + (S.set.exams[k] || df) + '"></label>').join('')
      + '<h2>Backup</h2><p>Everything is saved only on this phone. Copy a backup once a week and send it to yourself.</p><div class="acts"><button class="btn plain" id="cp">Copy backup</button><button class="btn plain" id="rs">Restore</button></div>'
      + '<h2>Subject order</h2>' + o.map((k, i) => '<div class="row ' + COL[k] + '"><span class="dot"></span><span class="grow">' + esc(BLK[k][1]) + '</span><button class="mv" data-up="' + i + '" aria-label="Move ' + esc(BLK[k][1]) + ' up"' + (i ? '' : ' disabled') + '>↑</button><button class="mv" data-dn="' + i + '" aria-label="Move ' + esc(BLK[k][1]) + ' down"' + (i < o.length - 1 ? '' : ' disabled') + '>↓</button></div>').join('') + '</div>';
    wireBack();
    const num = (id, key, lo, hi, dflt) => $('#' + id).onchange = e => { const v = parseFloat(e.target.value); S.set[key] = v >= lo && v <= hi ? v : dflt; rebuild(); dropDraft(); save(); draw(); toast('Saved') };
    num('hrs', 'hours', 1, 16, null); num('spd', 'speed', 1, 3, 1.25);
    $('#off').onchange = e => { if (e.target.value) { S.set.off[e.target.value] = 1; dropDraft(); save(); draw(); toast(P.TESTS[e.target.value] ? 'Day off added. That Sunday\'s test is skipped' : 'Day off added') } };
    app.querySelectorAll('[data-off]').forEach(b => b.onclick = () => { delete S.set.off[b.dataset.off]; dropDraft(); save(); draw() });
    app.querySelectorAll('[data-ex]').forEach(b => b.onchange = () => { S.set.exams[b.dataset.ex] = b.value; save(); toast('Saved') });
    const mv = (i, d) => { const a = o.slice();[a[i], a[i + d]] = [a[i + d], a[i]]; S.set.order = a; rebuild(); dropDraft(); save(); const y = scrollY; draw(); scrollTo(0, y) };
    app.querySelectorAll('[data-up]').forEach(b => b.onclick = () => mv(+b.dataset.up, -1)); app.querySelectorAll('[data-dn]').forEach(b => b.onclick = () => mv(+b.dataset.dn, 1));
    $('#cp').onclick = async () => { const t = JSON.stringify(S); try { await navigator.clipboard.writeText(t); toast('Backup copied. Paste it in a message to yourself.') } catch (e) { sheet('<h2>Copy this text</h2><textarea class="field-in" readonly>' + esc(t) + '</textarea><div class="acts"><button class="btn" id="x">Close</button></div>', () => { $('#x').onclick = closeSheet }) } };
    $('#rs').onclick = () => sheet('<h2>Restore a backup</h2><p>Paste the backup text. It replaces what is on this phone.</p><textarea class="field-in" id="rt" aria-label="Backup text"></textarea><div class="acts"><button class="btn plain" id="x">Cancel</button><button class="btn" id="ok">Restore</button></div>', () => { $('#x').onclick = closeSheet; $('#ok').onclick = () => { try { const n = JSON.parse($('#rt').value); if (!n || n.v !== 1 || !n.done || !n.days || !n.set) throw 0; S = whole(n); rebuild(); rename(); draft = null; save(); closeSheet(); draw(); toast('Backup restored') } catch (e) { toast('That is not a Kadam backup. Paste the whole text.') } } });
  }

  /* ---------- clock and timer ---------- */
  let buzzed = '';
  function tick() {
    const c = $('#clk'); if (c) c.textContent = now().toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
    const t = $('#tm'); if (!t || !S.timer) return;
    const s = Math.round((S.timer.end - now().getTime()) / 1000);
    if (s > 0) t.textContent = (s >= 3600 ? Math.floor(s / 3600) + ':' + String(Math.floor(s / 60) % 60).padStart(2, '0') : Math.floor(s / 60)) + ':' + String(s % 60).padStart(2, '0');
    else { t.textContent = 'Time is up'; if (buzzed !== S.timer.k) { buzzed = S.timer.k; if (navigator.vibrate) navigator.vibrate([200, 100, 200]) } }
  }
  let shown = today();
  setInterval(() => { tick(); if (today() !== shown) { shown = today(); draw() } }, 1000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) tick() });

  function draw(top) {
    ({ today: vToday, subjects: vSubjects, plan: vPlan, more: vMore })[tab]();
    document.querySelectorAll('#tabs button').forEach(b => b.dataset.tab === tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
    if (top) scrollTo(0, 0);
  }
  document.querySelectorAll('#tabs button').forEach(b => b.onclick = () => { tab = b.dataset.tab; sub = null; draw(true) });
  if (S.planV !== 160) { S.planV = 160; dropDraft(); save() }   // times changed in 1.6.0: refit a page that was only drafted
  draw();
  /* A new version arrives in the background. Reload once to use it, unless he is in the middle of typing. */
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    const had = !!navigator.serviceWorker.controller; let once = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!had || once) return; once = true;
      const busy = !$('#sheet').hidden || ($('#own') && $('#own').value) || ($('#q') && $('#q').value);
      if (busy) toast('Kadam was updated. Close it and open it again.'); else location.reload();
    });
    navigator.serviceWorker.register('sw.js').then(r => { document.addEventListener('visibilitychange', () => { if (!document.hidden) r.update().catch(() => { }) }) }).catch(() => { });
  }
})();
