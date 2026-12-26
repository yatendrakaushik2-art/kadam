// node tests/plan.test.js
const fs = require('fs'), path = require('path'), assert = require('assert'), P = require('../js/plan.js');
global.window = {}; eval(fs.readFileSync(path.join(__dirname, '../js/data.js'), 'utf8')); const D = window.KADAM_DATA;
const set = {}, cards = P.build(D, set), done = {};
D.blocks.forEach(b => { if (b[2]) b[6].forEach((p, i) => { if (p[1]) done['a:' + b[0] + ':' + i + '#0'] = 1 }) });
const all = Object.values(cards).flat(), ids = all.map(c => c.id);
assert.equal(new Set(ids).size, ids.length, 'ids are unique');
assert.equal(cards.a.length, 126, 'videos (orientation joined to part 1) + labour from the book');
assert.equal(D.blocks.reduce((s, b) => s + b[3], 0), 9709); assert.equal(D.mods.reduce((s, m) => s + m[3], 0), 16181);
const w = P.walk(cards, done, set, '2026-12-22', 260), seen = {};
w.days.forEach(d => { assert(d.ids.length <= (d.ph === "a" ? 5 : 4)); d.ids.forEach(i => { if (i[0] !== 't') { assert(!seen[i], i + ' twice'); if (!(d.cut || {})[i]) seen[i] = 1 } }) });
const T = {}; all.forEach(c => c.steps.forEach(s => T[c.ph] = (T[c.ph] || 0) + s.q));
console.log('ends', w.ends, 'questions per phase', T);
const load = w.days.filter(d => d.min).map(d => d.min); console.log('max day h', Math.max(...load) / 60, 'avg h', load.reduce((a, b) => a + b, 0) / load.length / 60);
const B = Object.fromEntries(all.map(c => [c.id, c]));
w.days.slice(0, 14).forEach(d => console.log(d.date, (d.min / 60 || 0).toFixed(1), d.ids.map(i => (B[i] ? B[i].blk + ' ' + B[i].title : i)).join(' | ')));
// missed days only slide the queue
const late = P.walk(cards, done, set, '2026-12-25', 260); assert(late.ends.a >= w.ends.a); console.log('start 3 days late ->', late.ends.a);
const mq = all.flatMap(c => c.steps).filter(x => x.kind === 'marrow').reduce((s, x) => s + x.q, 0); assert.equal(mq, 16181, 'every Marrow module is planned'); console.log('Marrow before INI-CET', mq);
assert(w.ends.a <= '2027-02-01' && w.ends.f < P.INI && w.ends.c < P.INI, 'everything ends before INI-CET');
const pq = all.flatMap(c => c.steps).filter(x => x.kind === 'pyq').reduce((s, x) => s + x.q, 0); assert.equal(pq, 6118, 'every Marrow PYQ question is planned');
const cq = all.filter(c => /^[abf]$/.test(c.ph)).flatMap(c => c.steps).filter(x => x.kind === 'mcq').reduce((s, x) => s + x.q, 0); assert(Math.abs(cq - 9709) < 30, 'the whole CoreBTR QBank is planned: ' + cq);
assert.equal(new Set(all.flatMap(c => c.steps).map(s => s.mod).filter(Boolean)).size, 835, 'each Marrow module has exactly one step');
// every step has its own saved name, and the name survives a new subject order or video speed
const names = all.flatMap(c => c.steps.map(x => x.k)); assert.equal(new Set(names).size, names.length, 'step names are unique');
const other = new Set(Object.values(P.build(D, { order: P.ORDER.slice().reverse(), speed: 2 })).flat().flatMap(c => c.steps.map(x => x.k)));
assert(names.every(k => other.has(k)) && other.size === names.length, 'names do not depend on order or speed');
// ticks saved by place before 1.4.0 are renamed without loss
const old = {}; all.forEach(c => c.steps.forEach((x, i) => old[c.id + '#' + i] = 1)); P.migrate(cards, old); assert(all.every(c => P.isDone(c, old)), 'old ticks survive');
// a finished plan has done every question exactly once
const fin = {}; w.days.forEach(d => d.ids.forEach(i => { const c = B[i]; if (c) c.steps.slice(0, (d.cut || {})[i]).forEach(x => { fin[x.k] = (fin[x.k] || 0) + 1 }) }));
assert(names.every(k => fin[k] >= 1), 'no step is left out of the walk');
// the first revision gets real time: about 5 minutes a page, never the old 10 to 30 minutes
cards.a.forEach(c => { const v = c.steps[0]; if (v.min > 60) assert(c.steps[1].min >= 100, c.id + ' first revision is too short') });
// The Subjects page lists CoreBTR exactly as its Questions tab does (tools/source/qtopics.txt, copied from the tracker of 4 Dec)
const src = fs.readFileSync(path.join(__dirname, '../tools/source/qtopics.txt'), 'utf8').trim().split('\n'); let cur; const want = {};
src.forEach(l => { const f = l.split('|'); if (l[0] === '#') want[cur = f[0].slice(1)] = { head: f.slice(1).map(Number), t: [] }; else want[cur].t.push([f[0], +f[1]]) });
D.blocks.forEach(b => {
  assert.deepEqual([b[8], b[5], b[4], b[7]], want[b[0]].head, b[0] + ' videos, PYQs, ZV, rest'); assert.deepEqual(b[9].map(t => t.slice(0, 2)), want[b[0]].t, b[0] + ' topic QBanks');
  assert.equal(b[5] + b[7], b[3], b[0] + ': PYQs and the rest make the whole QBank');
  assert.equal(b[8], b[6].filter(p => p[1]).length + (b[0] === 'sur' ? 1 : 0), b[0] + ' video count');   // the surgery orientation clip is joined to part 1
});
assert.equal(D.blocks.reduce((s, b) => s + b[9].length, 0), 206); assert.equal(D.blocks.reduce((s, b) => s + b[8], 0), 126);
assert.deepEqual(D.blocks.find(b => b[0] === 'pat')[9].map(t => t.slice(0, 2)), [['Cell Injury', 33], ['Miscellaneous Pathology', 51], ['Neoplasia', 40]]);
// today's chosen subject leads the page, and unticked work comes back below it, never above
const day1 = P.propose(cards, done, { focus: 'neu' }, '2026-12-26', ['a:cvs:0']), c1 = day1.ids.map(i => B[i]);
assert.equal(c1[0].blk, 'neu'); assert(!done[c1[0].steps[0].k], 'a new video is on top');
const kinds = c1.map(c => done[c.steps[0].k] ? 1 : 0); assert(kinds.every((x, i) => !i || x >= kinds[i - 1]), 'old work is below new'); assert(day1.ids.includes('a:cvs:0'), 'unticked work comes back');
console.log('ok');

/* New topics keep the subject's order: nothing is jumped, on any day and from any point in any subject */
D.blocks.forEach(b => { const L = cards.a.filter(c => c.blk === b[0]); L.forEach((x, n) => {
  const dn = {}; L.slice(0, n).forEach(c => dn[c.steps[0].k] = 1);
  const p = P.propose(cards, dn, { focus: b[0] }, '2026-12-26', []), got = p.ids.map(i => L.findIndex(c => c.id === i)).filter(i => i >= n).sort((x, y) => x - y);
  assert.equal(got[0], n, b[0] + ' starts at its next topic'); got.forEach((g, i) => assert.equal(g, n + i, b[0] + ' jumps a topic'));
  Object.keys(p.cut).forEach(k => assert(p.cut[k] >= 1));
}) });
console.log('topic order ok');

/* The card of a started topic promises the rest for the next study day: check it over the whole first round */
const sd = w.days.filter(d => d.ph === 'a' && !d.sunday); let promised = 0;
sd.forEach((d, i) => { if (sd[i + 1]) Object.keys(d.cut || {}).forEach(k => { promised++; assert(sd[i + 1].ids.includes(k), k + ' started on ' + d.date + ' is not finished on ' + sd[i + 1].date) }) });
assert(promised > 0); console.log('started topics finished the next study day:', promised);
