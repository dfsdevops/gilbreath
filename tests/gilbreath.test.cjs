const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
const modelSource = html.match(/<script id="gilbreath-model">([\s\S]*?)<\/script>/)[1];
const model = vm.runInNewContext(modelSource + '\nGilbreath;');
let checks = 0;

// Enumerate every possible riffle for small decks, including severely uneven cuts.
function* routes(a, b, prefix = []) {
  if (!a && !b) { yield prefix; return; }
  if (a) yield* routes(a - 1, b, [...prefix, 'A']);
  if (b) yield* routes(a, b - 1, [...prefix, 'B']);
}
function check(k, repeats, cut, route) {
  const cards = model.deck(k, repeats);
  const packets = model.split(cards, cut, true);
  const output = model.interleave(packets, route);
  assert.equal(output.length, cards.length);
  assert.equal(new Set(output.map(c => c.id)).size, cards.length);
  assert.ok(model.groups(output, k).every(g => g.complete && g.valid), `k=${k}, cut=${cut}, route=${route}`);
  for (const from of ['A','B']) {
    assert.equal(output.filter(c => c.from === from).map(c => c.id).join(','), packets[from].map(c => c.id).join(','));
  }
  // The proof depends on every consumed prefix being a contiguous original interval.
  let low = Infinity, high = -Infinity;
  for (let i = 0; i < output.length; i++) {
    low = Math.min(low, output[i].id); high = Math.max(high, output[i].id);
    assert.equal(high - low + 1, i + 1);
  }
  checks++;
}
for (const [k, repeats] of [[2,4],[3,3],[4,2],[5,2],[6,2]]) {
  for (let cut = 1; cut < k * repeats; cut++) {
    for (const route of routes(cut, k * repeats - cut)) check(k, repeats, cut, route);
  }
}

let seed = 271828;
const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 2 ** 32; };
for (let k = 2; k <= 6; k++) {
  for (const repeats of [4,6,8,12]) {
    for (let cut = 1; cut < k * repeats; cut++) {
      for (const strategy of ['random','alternate','clumps','a-first','b-first']) {
        for (const bias of [.05,.5,.95]) check(k, repeats, cut, model.route(cut, k * repeats - cut, strategy, bias, random));
      }
    }
  }
}

// Genuine failure examples: no reversal, and grouping at the wrong offset.
const four = model.deck(4, 2);
const bad = model.interleave(model.split(four, 4, false), ['A','B','A','B','A','B','A','B']);
assert.ok(model.groups(bad, 4).some(g => !g.valid));
const pairDeck = model.deck(2, 4);
const paired = model.interleave(model.split(pairDeck, 4, true), ['A','B','A','B','A','B','A','B']);
assert.ok(model.groups(paired, 2).every(g => g.valid));
assert.ok(model.groups(paired, 2, 1).some(g => g.complete && !g.valid));
assert.equal(model.groups(paired, 2, 1).filter(g => !g.complete).length, 1);

// Conflict highlights inspect only the current partial group and undealt cards.
const conflicts = group => [...group.conflicts].sort((a,b)=>a-b).join(',');
assert.equal(conflicts(model.formingGroup(paired,2,1)),'1,5,7');
assert.equal(conflicts(model.formingGroup(paired,2,3)),'0,6');
assert.equal(model.formingGroup(paired,2,0),null);
assert.equal(model.formingGroup(paired,2,2),null);
assert.equal(model.formingGroup(paired,2,8),null);
assert.equal(model.formingGroup(paired,2,1,1),null);
assert.equal(conflicts(model.formingGroup(paired,2,2,1)),'0,2,6');
assert.equal(model.formingGroup(bad,4,6,1),null); // Ungrouped final remainder.
assert.ok(model.formingGroup(bad,4,1).conflicts.has(4)); // The available B card would repeat A.
for (let k=2;k<=6;k++) {
  const ordered = model.deck(k,4), cut = k+1, packets = model.split(ordered,cut,true);
  const output = model.interleave(packets,model.route(cut,ordered.length-cut,'clumps'));
  for (let cursor=1;cursor<output.length;cursor++) {
    const group = model.formingGroup(output,k,cursor);
    if (!group) continue;
    const used = new Set(output.slice(0,cursor).map(c=>c.id));
    const groupTypes = new Set(output.slice(group.start,cursor).map(c=>c.type));
    for (const card of ordered) assert.equal(group.conflicts.has(card.id),!used.has(card.id)&&groupTypes.has(card.type));
    // This is the key visual insight: conflicting deeper cards cannot be drawn next.
    for (const from of ['A','B']) {
      const next = packets[from].find(c=>!used.has(c.id));
      if (next) assert.equal(group.conflicts.has(next.id),false);
    }
  }
}

// The classic odd-cut special case really does work without reversal.
for (let cut = 1; cut < 8; cut += 2) {
  for (const choices of routes(cut, 8-cut)) {
    const output = model.interleave(model.split(pairDeck, cut, false), choices);
    assert.ok(model.groups(output, 2).every(g => g.valid));
  }
}
assert.throws(() => model.interleave({A:[],B:[]}, ['A']), /exhausted packet/);
console.log(`Passed ${checks.toLocaleString()} complete shuffle checks, exhaustive small decks, original-position invariants, live conflict highlights, and failure cases.`);
