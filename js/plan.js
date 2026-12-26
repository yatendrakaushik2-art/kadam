/* The planner. Pure functions: no DOM, no storage, so it can be tested in Node.
   Work is a queue of cards. A day takes cards from the front of the queue until its
   hours are full. Nothing is ever "overdue": an unfinished card is simply next. */
(function (root) {
  const Q_MIN = 1.5;                       // minutes per question, explanation included
  const Q_FIRST = 2;                       // first round: every question is new, so reading and explanation take longer
  const REV_FIRST = 1.5;                   // first revision, minutes per minute of video: about 5 minutes a BTR page, writing included
  const PHASES = [
    { id: 'a', name: 'First round', what: 'Watch once, recall, then that topic\'s questions', start: '2026-12-22' },
    { id: 'b', name: 'Second round', what: 'Second revision, all PYQs, NEET PG papers, the most-asked Marrow modules', start: '2027-02-01' },
    { id: 'f', name: 'Third round', what: 'Third revision, the rest of CoreBTR, all of Marrow, older papers', start: '2027-03-06' },
    { id: 'c', name: 'INI-CET sprint', what: 'Fourth revision, INI-CET papers, wrong Marrow questions again', start: '2027-04-22' }
  ];
  const ORDER = ['ren', 'gi', 'cvs', 'end', 'psy', 'res', 'hem', 'neu', 'rhe', 'der', 'sur', 'pat', 'imm', 'obg', 'ane', 'ped', 'pha', 'psm', 'rad', 'mic', 'oph', 'ent', 'ort', 'fmt', 'phy', 'bio', 'ana'];
  // [name, questions, minutes]
  const G = (n, q, m) => ({ name: n, q, m });
  const TESTS = {
    '2027-01-03': G('CoreBTR Grand Test 14', 180, 210), '2027-01-10': G('CoreBTR Integrated Systems Test 1', 100, 100),
    '2027-01-17': G('CoreBTR Grand Test 15', 180, 210), '2027-01-24': G('CoreBTR Surgery Mini Test', 100, 100),
    '2027-01-31': G('CoreBTR Grand Test 16', 180, 210), '2027-02-07': G('CoreBTR Grand Test 12', 180, 210),
    '2027-02-14': G('CoreBTR Grand Test 9', 180, 210), '2027-02-21': G('CoreBTR Grand Test 17', 180, 210),
    '2027-02-28': G('Marrow Grand Test, newest', 180, 210), '2027-03-07': G('CoreBTR Grand Test 18', 180, 210),
    '2027-03-14': G('Marrow Grand Test, newest', 180, 210), '2027-03-21': G('CoreBTR Grand Test 8', 180, 210),
    '2027-03-28': G('Marrow Grand Test, newest', 180, 210), '2027-04-04': G('CoreBTR Grand Test 7', 180, 210),
    '2027-04-11': G('CoreBTR Grand Test 10, INI-CET pattern', 200, 180), '2027-04-18': G('Marrow Grand Test, newest', 180, 210),
    '2027-04-25': G('CoreBTR Grand Test 11, INI-CET pattern', 200, 180), '2027-05-02': G('CoreBTR INI-CET Mock', 200, 180),
    '2027-05-09': G('Marrow INI-CET pattern test', 200, 180), '2027-05-16': G('An INI-CET mock you have not taken yet', 200, 180)   // the May 2026 paper is already inside the sprint, subject by subject
  };
  // Which plan subject carries each Marrow paper
  const S2B = { Anatomy: 'ana', Physiology: 'phy', Biochemistry: 'bio', Pharmacology: 'pha', Microbiology: 'mic', Pathology: 'pat', PSM: 'psm', FMT: 'fmt', Ophthalmology: 'oph', ENT: 'ent', Anaesthesia: 'ane', Dermatology: 'der', Psychiatry: 'psy', Radiology: 'rad', Medicine: 'cvs', Surgery: 'sur', Orthopaedics: 'ort', Paediatrics: 'ped', OBG: 'obg' };
  const INI = '2027-05-22';
  const EXTRA = { der: [['Textbook review: Neena Khanna', 126]], ane: [['Textbook review: Ajay Yadav', 157]], psm: [['PSM updates', 27], ['Textbook review: Park', 151]], neu: [['Video-based MCQs', 29], ['Stroke 2026 update', 11]], sur: [['Surviving Sepsis 2026 update', 15]], cvs: [['Dyslipidaemia 2026 update', 10]], res: [['Pulmonary embolism 2026 update', 6]], obg: [['PPH WHO 2025 update', 7]], bio: [['Cell trafficking', 11]], pha: [['New drugs and updates', 21]] };

  const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); };
  const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
  const isSun = s => parse(s).getDay() === 0;
  // k is the step's own name in the saved ticks. It never depends on where the step sits in a card,
  // so corrected data can regroup sittings without moving a tick.
  const st = (kind, label, min, q, mod, k) => ({ kind, label, min: Math.max(5, Math.round(min)), q: q || 0, mod, k });
  const name = c => { c.steps.forEach((x, i) => { if (!x.k) x.k = c.id + '#' + i }); return c };
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

  /* Every card of every phase, in order. order = subject order, speed = video speed. */
  function build(D, set) {
    const order = (set.order && set.order.length === D.blocks.length) ? set.order : ORDER, sp = set.speed || 1.25;
    const B = Object.fromEntries(D.blocks.map(b => [b[0], b])), out = { a: [], b: [], f: [], c: [] };
    const card = (ph, id, blk, title, steps) => out[ph].push(name({ id, ph, blk, title, steps }));
    const modStep = m => st('marrow', 'Marrow QBank, ' + m[0] + ', module ' + m[1] + ': ' + m[2], m[3] * Q_MIN, m[3], m[0] + '|' + m[1], 'M:' + m[0] + '|' + m[1]);
    const modsOf = (blk, tier) => D.mods.filter(m => m[4] === blk && m[5] === tier).map(modStep);
    // Cuts one subject's long list of steps into sittings of about two and a half hours.
    const sittings = (ph, k, steps, title, pre) => {
      const cards = []; let cur = [], t = 0;
      steps.forEach(x => { if (cur.length && t + x.min > 200) { cards.push(cur); cur = []; t = 0 } cur.push(x); t += x.min });
      if (cur.length) cards.push(cur);
      cards.forEach((c, i) => card(ph, (pre || ph) + ':' + k + ':' + i, k, title + (cards.length > 1 ? ', sitting ' + (i + 1) + ' of ' + cards.length : ''), c));
    };
    const oldest = {};
    order.forEach(k => {
      const b = B[k];
      b[6].forEach((p, i) => {
        const [t, m, , zv, py] = p;
        card('a', 'a:' + k + ':' + i, k, t, [
          m ? st('watch', 'CoreBTR app: watch this video once, BTR book open', m / sp) : st('watch', 'BTR book: read this topic. It has no video', 45),
          st('recall', 'First revision: go through every BTR page of this topic, then close the book and write it on paper', Math.max(30, Math.ceil((m || 60) * REV_FIRST / 5) * 5)),
          st('mcq', 'CoreBTR, #ZVRecommended Qs: the next ' + zv + ' of its ' + b[4] + ' questions, this topic first', zv * Q_FIRST, zv)]);
      });
      const n = b[6].length, share = (list, i) => list.filter((x, j) => Math.min(n - 1, Math.floor(j * n / list.length)) === i);
      const m1 = modsOf(k, 1), m2 = modsOf(k, 2);
      const second = [], third = [];
      b[6].forEach((p, i) => {
        second.push(st('revise', 'BTR book: revise ' + p[0], clamp((p[1] || 60) * .3, 10, 35), 0, null, 'b:' + k + ':rev:' + i), st('mcq', 'CoreBTR, PYQs (' + b[5] + ' in the subject): the ones not done yet from ' + p[0], p[4] * Q_MIN, p[4], null, 'b:' + k + ':pyq:' + i), ...share(m1, i));
        const rest = Math.max(0, p[2] - p[3] - p[4]);
        third.push(st('revise', 'BTR book and pearls: revise ' + p[0], clamp((p[1] || 60) * .25, 10, 30), 0, null, 'f:' + k + ':rev:' + i), st('mcq', 'CoreBTR topic QBank, ' + b[9].filter(t => t[2] === i).map(t => t[0]).join(' + ') + ': every question still not done', rest * Q_MIN, rest, null, 'f:' + k + ':rest:' + i), ...share(m2, i));
      });
      // Marrow previous year papers. Second round: NEET PG 2022 to 2026. Third round: everything older.
      const PY = Object.entries(D.pyq).filter(([n]) => S2B[n] === k), R = 1;   // a minute each: these are questions he has already met in the CoreBTR PYQs
      const py = (n, y, j, what) => y[j] ? [st('pyq', 'Marrow PYQ, ' + n + ': ' + what, y[j] * R, y[j], null, 'p:' + n + ':' + j)] : [];
      PY.forEach(([n, y]) => { second.push(...py(n, y, 2, 'NEET PG 2022 to 2024'), ...py(n, y, 3, 'NEET PG 2025 and 2026')); third.push(...py(n, y, 7, 'INI-CET 2021 and 2022')) });
      oldest[k] = PY.flatMap(([n, y]) => [...py(n, y, 6, 'NEET PG 2018 to 2021'), ...py(n, y, 5, 'AIIMS 2017 to 2020')]);
      sittings('b', k, second, 'Second revision'); sittings('f', k, third, 'Third revision');
      (EXTRA[k] || []).forEach((x, i) => card('b', 'x:' + k + ':' + i, k, x[0], [st('watch', 'CoreBTR app: watch this short extra video', x[1] / sp)]));
      const tot = b[6].reduce((s, p) => s + (p[1] || 60), 0);
const papers = PY.flatMap(([n, y]) => [st('pyq', 'Marrow PYQ, ' + n + ': INI-CET 2023 and 2024', y[0] * Q_MIN, y[0], null, 'c:' + k + ':ini:' + n + ':0'), st('pyq', 'Marrow PYQ, ' + n + ': INI-CET 2025 and 2026', y[1] * Q_MIN, y[1], null, 'c:' + k + ':ini:' + n + ':1')]);
      // CoreBTR PYQs get their second meeting through the Marrow papers, so only Marrow modules are repeated here
      const seen = D.mods.filter(m => m[4] === k).reduce((x, m) => x + m[3], 0), again = Math.round(.25 * seen), bits = Math.ceil(again / 50), q = Math.round(again / bits);
      sittings('c', k, [st('revise', 'BTR book and pearls: one fast read of the subject', clamp(tot * .25, 20, 150), 0, null, 'c:' + k + ':rev')].concat(papers, Array.from({ length: bits }, (_, i) => st('mcq', 'Marrow QBank: your wrong and guessed questions again, set ' + (i + 1) + ' of ' + bits, q, q, null, 'c:' + k + ':again:' + i))), 'Fourth revision');
    });
    // The remaining Marrow modules close the third round, so that a late week costs the least-asked ones first
    order.forEach(k => { const m = modsOf(k, 3); if (m.length) sittings('f', k, m, 'Rest of Marrow', 'r') });
    // The oldest papers come last of all: if days are lost, these are what a late finish costs
    order.forEach(k => { if (oldest[k].length) sittings('f', k, oldest[k], 'Oldest papers', 'o') });
    return out;
  }

  const left = (c, done) => c.steps.reduce((s, x, i) => s + (done[x.k] ? 0 : x.min), 0);
  const isDone = (c, done) => c.steps.every(x => done[x.k]);

  /* Which queue feeds this date */
  function phaseFor(cards, done, date) {
    if (date >= INI) return null;                            // after INI-CET a new plan is made
    const open = p => cards[p].some(c => !isDone(c, done));
    if (date >= '2027-05-01' && open('c')) return 'c';       // the sprint never waits for left-overs
    for (const p of ['a', 'b', 'f', 'c']) if (open(p)) return p;
    return null;
  }
  function capacity(set, date) {
    // Own hours if typed in Settings. Otherwise it climbs: 6.5, 9, 10, 11. Less than this and the whole course no longer fits before INI-CET.
    if (date >= '2027-05-20' && date < INI) return 4 * 60;   // two easy days before the exam
    if (set.hours) return set.hours * 60;
    return 60 * (date <= '2026-12-22' ? 6.5 : date <= '2026-12-31' ? 9 : date <= '2027-01-31' ? 10 : 11);
  }
  /* The cards suggested for a date */
  /* back = ids left unticked on the last page. In the first round new videos lead (his chosen subject, set.focus, first),
     and about a third of the day goes to topics already watched whose revision or questions are left. */
  /* begun = topics the last page only started: they are finished first among the old work, because their card promised it. */
  function propose(cards, done, set, date, back, begun) {
    if (date === INI) return { ph: null, ids: [], exam: true };
    if (date > INI) return { ph: null, ids: [], after: true };
    if (set.off && set.off[date]) return { ph: null, ids: [], off: true };
    const ph = phaseFor(cards, done, date);
    if (isSun(date)) return { ph, ids: ['t:' + date], sunday: true };
    if (!ph) return { ph, ids: [] };
    const cap = capacity(set, date), todo = cards[ph].filter(c => !isDone(c, done));
    const started = c => c.steps.some(x => done[x.k]) && !(c.ph === 'a' && c.steps.length === 3 && done[c.steps[0].k] && !done[c.steps[1].k]);
    todo.sort((x, y) => started(y) - started(x));         // stable: queue order is kept otherwise
    const pick = [], cut = {}; let t = 0;
    if (ph === 'a') {
      const old = back || [], rank = c => c.blk === set.focus ? 0 : old.includes(c.id) ? 1 : 2, sorted = L => L.slice().sort((x, y) => rank(x) - rank(y));
      const fresh = sorted(todo.filter(c => !done[c.steps[0].k])), rest = sorted(todo.filter(c => done[c.steps[0].k])).sort((x, y) => (begun || []).includes(y.id) - (begun || []).includes(x.id));
      const take = (L, lim) => { for (let i = 0, looked = 0; i < L.length && pick.length < 5 && looked < 12; i++) { if (pick.includes(L[i])) continue; looked++; const m = left(L[i], done); if (!pick.length || t + m <= lim) { pick.push(L[i]); t += m } } };
      // New topics keep the subject's order. One too long for the day is begun, never jumped: its first steps go on the page, the rest follows next study day.
      const takeNew = lim => {
        for (const c of fresh) {
          const at = pick.includes(c); if (at && !cut[c.id]) continue; if (!at && pick.length >= 5) break;
          const upto = n => c.steps.slice(0, n).reduce((s, x) => s + (done[x.k] ? 0 : x.min), 0), had = at ? upto(cut[c.id]) : 0;
          let n = c.steps.length; if (pick.length > (at ? 1 : 0)) while (n && t - had + upto(n) > lim) n--;
          if (!n) break;
          if (!at) pick.push(c); t += upto(n) - had;
          if (n < c.steps.length) { cut[c.id] = n; break } delete cut[c.id];
        }
      };
      takeNew(cap * (rest.length ? .7 : 1.08)); take(rest, cap * 1.08); takeNew(cap * 1.08);
      pick.sort((x, y) => !!done[x.steps[0].k] - !!done[y.steps[0].k]);      // new videos on top of the page
      return { ph, ids: pick.map(c => c.id), cut, min: t };
    }
    for (let i = 0, looked = 0; i < todo.length && pick.length < 4 && looked < 12; i++, looked++) {
      const m = left(todo[i], done);
      if (pick.length && t + m > cap * 1.08) break;   // question rounds keep strict order
      if (!pick.length || t + m <= cap * 1.08) { pick.push(todo[i]); t += m }
    }
    // Room left over in a question round: begin the next topic and stop after the steps that fit
    if (pick.length < 4 && cap - t > 30) {
      const c = todo.find(x => !pick.includes(x)); let n = 0, m = 0;
      if (c) {
        for (; n < c.steps.length; n++) { if (done[c.steps[n].k]) continue; if (t + m + c.steps[n].min > cap * 1.05) break; m += c.steps[n].min }
        if (m) { pick.push(c); cut[c.id] = n; t += m }
      }
    }
    return { ph, ids: pick.map(c => c.id), cut, min: t };
  }
  function testSteps(date) {
    const t = TESTS[date];
    return name(Object.assign({ id: 't:' + date }, t ? { title: t.name, steps: [st('test', t.q + ' questions in one sitting', t.m, t.q), st('recall', 'Go through every wrong and doubtful one', 150), st('revise', 'Read this week\'s mistakes', 20)] }
      : { title: 'Easy Sunday', steps: [st('revise', 'Read this week\'s mistakes', 20)] }));
  }
  /* Walk forward assuming each day is finished. Returns [{date, ids, ph, sunday, off}] and phase end dates. */
  function walk(cards, done0, set, from, days) {
    const done = Object.assign({}, done0), byId = {}, out = [], ends = {}; let begun = [];
    Object.values(cards).flat().forEach(c => byId[c.id] = c);
    for (let i = 0, d = from; i < days; i++, d = addDays(d, 1)) {
      const p = propose(cards, done, set, d, null, begun); if (p.ids[0] && p.ids[0][0] !== 't') begun = Object.keys(p.cut || {}); out.push(Object.assign({ date: d }, p));
      p.ids.forEach(id => { const c = byId[id]; if (c) c.steps.slice(0, (p.cut || {})[id]).forEach((x, j) => done[x.k] = 1) });
      ['a', 'b', 'f', 'c'].forEach(k => { if (!ends[k] && (k === p.ph || i === 0) && cards[k].every(c => isDone(c, done))) ends[k] = d });
    }
    return { days: out, ends };
  }
  /* Ticks saved before 1.4.0 were named by place (card + step number). Rename them once. */
  function migrate(cards, done) { Object.values(cards).flat().forEach(c => c.steps.forEach((x, i) => { const old = c.id + '#' + i; if (old !== x.k && done[old]) { done[x.k] = done[old]; delete done[old] } })); return done }
  const api = { migrate, name, INI, PHASES, ORDER, TESTS, build, propose, walk, left, isDone, phaseFor, capacity, testSteps, iso, parse, addDays, isSun };
  if (typeof module !== 'undefined') module.exports = api; else root.KPlan = api;
})(this);
