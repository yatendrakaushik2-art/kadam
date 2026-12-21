/* The planner. Pure functions: no DOM, no storage, so it can be tested in Node.
   Work is a queue of cards. A day takes cards from the front of the queue until its
   hours are full. Nothing is ever "overdue": an unfinished card is simply next. */
(function (root) {
  const Q_MIN = 1.5;                       // minutes per question, explanation included
  const PHASES = [
    { id: 'a', name: 'First round', what: 'Watch once, recall, then that topic\'s questions', start: '2026-12-22' },
    { id: 'b', name: 'Second round', what: 'Second revision, all PYQs, the most-asked Marrow modules', start: '2027-02-01' },
    { id: 'f', name: 'Third round', what: 'Third revision, the rest of CoreBTR questions, more Marrow', start: '2027-03-16' },
    { id: 'c', name: 'INI-CET sprint', what: 'Fourth revision, INI-CET papers, wrong questions again', start: '2027-04-17' }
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
    '2027-05-09': G('Marrow INI-CET pattern test', 200, 180), '2027-05-16': G('INI-CET May 2026 paper', 200, 180)
  };
  const INI = '2027-05-22';
  const EXTRA = { der: [['Textbook review: Neena Khanna', 126]], ane: [['Textbook review: Ajay Yadav', 157]], psm: [['PSM updates', 27], ['Textbook review: Park', 151]], neu: [['Video-based MCQs', 29], ['Stroke 2026 update', 11]], sur: [['Surviving Sepsis 2026 update', 15]], cvs: [['Dyslipidaemia 2026 update', 10]], res: [['Pulmonary embolism 2026 update', 6]], obg: [['PPH WHO 2025 update', 7]], bio: [['Cell trafficking', 11]], pha: [['New drugs and updates', 21]] };

  const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); };
  const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
  const isSun = s => parse(s).getDay() === 0;
  const st = (kind, label, min, q) => ({ kind, label, min: Math.max(5, Math.round(min)), q: q || 0 });
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

  /* Every card of every phase, in order. order = subject order, speed = video speed. */
  function build(D, set) {
    const order = (set.order && set.order.length === D.blocks.length) ? set.order : ORDER, sp = set.speed || 1.25;
    const B = Object.fromEntries(D.blocks.map(b => [b[0], b])), out = { a: [], b: [], f: [], c: [] };
    const card = (ph, id, blk, title, steps) => out[ph].push({ id, ph, blk, title, steps });
    const modStep = m => st('marrow', m[2] + ' (Marrow ' + m[0] + ' ' + m[1] + ')', m[3] * Q_MIN, m[3]);
    const modsOf = (blk, tier) => D.mods.filter(m => m[4] === blk && m[5] === tier).map(modStep);
    // Cuts one subject's long list of steps into sittings of about two and a half hours.
    const sittings = (ph, k, steps, title) => {
      const cards = []; let cur = [], t = 0;
      steps.forEach(x => { if (cur.length && t + x.min > 165) { cards.push(cur); cur = []; t = 0 } cur.push(x); t += x.min });
      if (cur.length) cards.push(cur);
      cards.forEach((c, i) => card(ph, ph + ':' + k + ':' + i, k, title + (cards.length > 1 ? ', sitting ' + (i + 1) + ' of ' + cards.length : ''), c));
    };
    order.forEach(k => {
      const b = B[k];
      b[6].forEach((p, i) => {
        const [t, m, , zv, py] = p;
        card('a', 'a:' + k + ':' + i, k, t, [
          m ? st('watch', 'Watch the video once, book open', m / sp) : st('watch', 'No video for this one. Read it in your BTR book', 45),
          st('recall', 'Close everything. Write what you remember', clamp((m || 60) * .25, 10, 30)),
          st('mcq', 'Do its ZV Recommended questions', zv * Q_MIN, zv)]);
      });
      const n = b[6].length, share = (list, i) => list.filter((x, j) => Math.min(n - 1, Math.floor(j * n / list.length)) === i);
      const m1 = modsOf(k, 1), m2 = modsOf(k, 2);
      const second = [], third = [];
      b[6].forEach((p, i) => {
        second.push(st('revise', 'Revise from your BTR book: ' + p[0], clamp((p[1] || 60) * .3, 10, 35)), st('mcq', 'CoreBTR PYQs not done yet: ' + p[0], p[4] * Q_MIN, p[4]), ...share(m1, i));
        const rest = Math.max(0, p[2] - p[3] - p[4]);
        third.push(st('revise', 'Revise from book and pearls: ' + p[0], clamp((p[1] || 60) * .25, 10, 30)), st('mcq', 'Rest of CoreBTR questions: ' + p[0], rest * Q_MIN, rest), ...share(m2, i));
      });
      sittings('b', k, second, 'Second revision'); sittings('f', k, third, 'Third revision');
      (EXTRA[k] || []).forEach((x, i) => card('b', 'x:' + k + ':' + i, k, x[0], [st('watch', 'Watch this short extra on CoreBTR', x[1] / sp)]));
      const tot = b[6].reduce((s, p) => s + (p[1] || 60), 0);
const seen = b[3] + D.mods.filter(m => m[4] === k && m[5] < 3).reduce((x, m) => x + m[3], 0), again = Math.round(.33 * seen), bits = Math.ceil(again / 50), q = Math.round(again / bits);
      sittings('c', k, [st('revise', 'Fast read of the BTR book and pearls', clamp(tot * .25, 20, 150))].concat(Array.from({ length: bits }, (_, i) => st('mcq', 'Wrong and guessed ones again, set ' + (i + 1) + ' of ' + bits, q * 1.1, q))), 'Fourth revision');
    });
    // Marrow modules marked 3 (least asked) are not scheduled: they wait in Subjects for after INI-CET
    // papers: one card per Marrow subject, slotted between the revisions
    const S2B = { Anatomy: 'ana', Physiology: 'phy', Biochemistry: 'bio', Pharmacology: 'pha', Microbiology: 'mic', Pathology: 'pat', PSM: 'psm', FMT: 'fmt', Ophthalmology: 'oph', ENT: 'ent', Anaesthesia: 'ane', Dermatology: 'der', Psychiatry: 'psy', Radiology: 'rad', Medicine: 'cvs', Surgery: 'sur', Orthopaedics: 'ort', Paediatrics: 'ped', OBG: 'obg' };
    Object.entries(D.pyq).forEach(([s, y]) => {
      const put = (ph, id, name, steps) => { const at = out[ph].map(c => c.blk).lastIndexOf(S2B[s]); out[ph].splice(at + 1, 0, { id, ph, blk: S2B[s], title: s + ', ' + name, steps }) };
      put('c', 'ci:' + s, 'INI-CET papers', [st('mcq', 'INI-CET 2023 and 2024 (Marrow PYQ)', y[0] * Q_MIN, y[0]), st('mcq', 'INI-CET 2025 and 2026 (Marrow PYQ)', y[1] * Q_MIN, y[1])]);
    });
    return out;
  }

  const left = (c, done) => c.steps.reduce((s, x, i) => s + (done[c.id + '#' + i] ? 0 : x.min), 0);
  const isDone = (c, done) => c.steps.every((x, i) => done[c.id + '#' + i]);

  /* Which queue feeds this date */
  function phaseFor(cards, done, date) {
    if (date >= INI) return null;                            // after INI-CET a new plan is made
    const open = p => cards[p].some(c => !isDone(c, done));
    if (date >= '2027-05-01' && open('c')) return 'c';       // the sprint never waits for left-overs
    for (const p of ['a', 'b', 'f', 'c']) if (open(p)) return p;
    return null;
  }
  function capacity(set, date) {
    // Own hours if typed in Settings. Otherwise it climbs slowly: 3, 5, 6, 7, 8.
    if (date >= '2027-05-20' && date < INI) return 4 * 60;   // two easy days before the exam
    if (set.hours) return set.hours * 60;
    return 60 * (date <= '2026-12-24' ? 3 : date <= '2026-12-31' ? 5 : date <= '2027-01-31' ? 6 : date <= '2027-02-28' ? 7 : 8);
  }
  /* The cards suggested for a date */
  function propose(cards, done, set, date) {
    if (date === INI) return { ph: null, ids: [], exam: true };
    if (date > INI) return { ph: null, ids: [], after: true };
    if (set.off && set.off[date]) return { ph: null, ids: [], off: true };
    const ph = phaseFor(cards, done, date);
    if (isSun(date)) return { ph, ids: ['t:' + date], sunday: true };
    if (!ph) return { ph, ids: [] };
    const cap = capacity(set, date), todo = cards[ph].filter(c => !isDone(c, done));
    const started = c => c.steps.some((x, i) => done[c.id + '#' + i]) && !(c.ph === 'a' && c.steps.length === 3 && done[c.id + '#0'] && !done[c.id + '#1']);
    todo.sort((x, y) => started(y) - started(x));         // stable: queue order is kept otherwise
    const pick = [], cut = {}; let t = 0;
    for (let i = 0, looked = 0; i < todo.length && pick.length < 4 && looked < 12; i++, looked++) {
      const m = left(todo[i], done);
      if (ph !== 'a' && pick.length && t + m > cap * 1.08) break;   // question rounds keep strict order
      if (!pick.length || t + m <= cap * 1.08) { pick.push(todo[i]); t += m }
    }
    // Room left over in a question round: begin the next topic and stop after the steps that fit
    if (ph !== 'a' && pick.length < 4 && cap - t > 30) {
      const c = todo.find(x => !pick.includes(x)); let n = 0, m = 0;
      if (c) {
        for (; n < c.steps.length; n++) { if (done[c.id + '#' + n]) continue; if (t + m + c.steps[n].min > cap * 1.05) break; m += c.steps[n].min }
        if (m) { pick.push(c); cut[c.id] = n; t += m }
      }
    }
    return { ph, ids: pick.map(c => c.id), cut, min: t };
  }
  function testSteps(date) {
    const t = TESTS[date];
    return t ? { title: t.name, steps: [st('test', t.q + ' questions in one sitting', t.m, t.q), st('recall', 'Go through every wrong and doubtful one', 150), st('revise', 'Read this week\'s mistakes', 20)] }
      : { title: 'Easy Sunday', steps: [st('revise', 'Read this week\'s mistakes', 20)] };
  }
  /* Walk forward assuming each day is finished. Returns [{date, ids, ph, sunday, off}] and phase end dates. */
  function walk(cards, done0, set, from, days) {
    const done = Object.assign({}, done0), byId = {}, out = [], ends = {};
    Object.values(cards).flat().forEach(c => byId[c.id] = c);
    for (let i = 0, d = from; i < days; i++, d = addDays(d, 1)) {
      const p = propose(cards, done, set, d); out.push(Object.assign({ date: d }, p));
      p.ids.forEach(id => { const c = byId[id]; if (c) c.steps.slice(0, (p.cut || {})[id]).forEach((x, j) => done[id + '#' + j] = 1) });
      ['a', 'b', 'f', 'c'].forEach(k => { if (!ends[k] && cards[k].every(c => isDone(c, done))) ends[k] = d });
    }
    return { days: out, ends };
  }
  const api = { INI, PHASES, ORDER, TESTS, build, propose, walk, left, isDone, phaseFor, capacity, testSteps, iso, parse, addDays, isSun };
  if (typeof module !== 'undefined') module.exports = api; else root.KPlan = api;
})(this);
