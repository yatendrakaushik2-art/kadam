// node tests/plan.test.js
const fs = require('fs'), path = require('path'), assert = require('assert'), P = require('../js/plan.js');
global.window = {}; eval(fs.readFileSync(path.join(__dirname, '../js/data.js'), 'utf8')); const D = window.KADAM_DATA;
const set = {}, cards = P.build(D, set), done = {};
D.blocks.forEach(b => { if (b[2]) b[6].forEach((p, i) => { if (p[1]) done['a:' + b[0] + ':' + i + '#0'] = 1 }) });
const all = Object.values(cards).flat(), ids = all.map(c => c.id);
assert.equal(new Set(ids).size, ids.length, 'ids are unique');
assert.equal(cards.a.length, 126, 'videos (orientation joined to part 1) + labour from the book');
assert.equal(D.blocks.reduce((s, b) => s + b[3], 0), 9707); assert.equal(D.mods.reduce((s, m) => s + m[3], 0), 16181);
const w = P.walk(cards, done, set, '2026-12-22', 260), seen = {};
w.days.forEach(d => { assert(d.ids.length <= 4); d.ids.forEach(i => { if (i[0] !== 't') { assert(!seen[i], i + ' twice'); if (!(d.cut || {})[i]) seen[i] = 1 } }) });
const T = {}; all.forEach(c => c.steps.forEach(s => T[c.ph] = (T[c.ph] || 0) + s.q));
console.log('ends', w.ends, 'questions per phase', T);
const load = w.days.filter(d => d.min).map(d => d.min); console.log('max day h', Math.max(...load) / 60, 'avg h', load.reduce((a, b) => a + b, 0) / load.length / 60);
const B = Object.fromEntries(all.map(c => [c.id, c]));
w.days.slice(0, 14).forEach(d => console.log(d.date, (d.min / 60 || 0).toFixed(1), d.ids.map(i => (B[i] ? B[i].blk + ' ' + B[i].title : i)).join(' | ')));
// missed days only slide the queue
const late = P.walk(cards, done, set, '2026-12-25', 260); assert(late.ends.a >= w.ends.a); console.log('start 3 days late ->', late.ends.a);
const mq = all.flatMap(c => c.steps).filter(x => x.kind === 'marrow').reduce((s, x) => s + x.q, 0); assert.equal(mq, 16181, 'every Marrow module is planned'); console.log('Marrow before INI-CET', mq);
assert(w.ends.a <= '2027-01-31' && w.ends.c < P.INI, 'everything ends before INI-CET');
const cq = all.filter(c => /^[abf]$/.test(c.ph)).flatMap(c => c.steps).filter(x => x.kind === 'mcq').reduce((s, x) => s + x.q, 0); assert(Math.abs(cq - 9707) < 30, 'the whole CoreBTR QBank is planned: ' + cq);
assert.equal(new Set(all.flatMap(c => c.steps).map(s => s.mod).filter(Boolean)).size, 835, 'each Marrow module has exactly one step');
console.log('ok');
