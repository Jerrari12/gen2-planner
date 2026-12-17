/* The cutover forwarding script at the top of index.html (branch cutover-redirect): what the old address carries to the
   merged planner, and the build this browser had open last when the address carries nothing. The script runs only on
   gen2planner.jerrari3d.com, so here its function is taken from the page text and called directly. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const m = /<!-- CUTOVER:[\s\S]*?<script>([\s\S]*?)<\/script>/.exec(html);
assert.ok(m, 'the cutover script is the first script of the page');
const forward = (() => {
  const w = {};
  new Function('window', 'location', 'localStorage', 'btoa', m[1])(w, undefined, undefined, (s) => Buffer.from(s, 'latin1').toString('base64'));
  return w.__gen2CutoverForward;
})();
const loc = (search = '', hash = '') => ({ search, hash });
// a storage stub: the slot, the once-forwarded flag (gen2-cutover-forwarded), and a record of every setItem call
const mem = (v, flag = null) => {
  const s = { set: [], getItem: (k) => (k === 'gen2-last-build' ? v : k === 'gen2-cutover-forwarded' ? flag : null), setItem: (k, val) => { s.set.push([k, val]); } };
  return s;
};
const FLAG = '2026-10-23T10:00:00.000Z';
const b64 = (s) => Buffer.from(unescape(encodeURIComponent(s)), 'latin1').toString('base64');

test('what the address carries goes along: a kit, the site ref, a store listing, a build hash, a labels link', () => {
  assert.equal(forward(loc('?build=185-tabletop-2w2h', ''), mem(null)), 'https://planner.modulith.systems/?ws=build&build=185-tabletop-2w2h');
  assert.equal(forward(loc('?ref=site', '#build=AAA'), mem(null)), 'https://planner.modulith.systems/?ws=build&ref=site#build=AAA');
  assert.equal(forward(loc('', '#labels-add=XYZ'), mem(null)), 'https://planner.modulith.systems/?ws=build#labels-add=XYZ');
  // ?from=<store>: the link printed in a listing's description; the merged planner counts it and seeds the store from it
  assert.equal(forward(loc('?from=makerworld', ''), mem(null)), 'https://planner.modulith.systems/?ws=build&from=makerworld');
  assert.equal(forward(loc('?from=thangs&build=185-tabletop-2w2h&ref=site', ''), mem(null)), 'https://planner.modulith.systems/?ws=build&build=185-tabletop-2w2h&ref=site&from=thangs');
  // ?utm_source=<store>: the Thangs and Cults descriptions' links (2026-12-17); utm_medium and utm_campaign ride along
  assert.equal(forward(loc('?utm_source=thangs', ''), mem(null)), 'https://planner.modulith.systems/?ws=build&utm_source=thangs');
  assert.equal(forward(loc('?utm_source=cults3d&utm_medium=listing&utm_campaign=kit', ''), mem(null)), 'https://planner.modulith.systems/?ws=build&utm_source=cults3d&utm_medium=listing&utm_campaign=kit');
  assert.equal(forward(loc('?utm_source=thangs', ''), mem(null), 'https://thangs.com/designer/Jerrari'), 'https://planner.modulith.systems/?ws=build&utm_source=thangs&ref=thangs.com', 'the referrer still goes as ?ref=');
  // anything else in the query stays behind (the old planner's own switches mean nothing there)
  assert.equal(forward(loc('?dev_viewer=http://localhost:9&theme=dark', ''), mem(null)), 'https://planner.modulith.systems/?ws=build');
});

test('an empty address carries the build this browser had open last, as the share-link form; a labels link stays beside it', () => {
  const rec = JSON.stringify({ mount: 'tabletop', length: 185, placed: [{ id: 1, x: 0, y: 0, w: 1, hh: 2, fill: 'decor' }], buildId: 'abcdefgh1234' });
  assert.equal(forward(loc('', ''), mem(rec)), 'https://planner.modulith.systems/?ws=build#build=' + b64(rec));
  assert.equal(forward(loc('', '#labels-add=XYZ'), mem(rec)), 'https://planner.modulith.systems/?ws=build#build=' + b64(rec) + '&labels-add=XYZ');
  // a store listing in the address is not a build: the slot still goes along
  assert.equal(forward(loc('?from=printables', ''), mem(rec)), 'https://planner.modulith.systems/?ws=build&from=printables#build=' + b64(rec));
  // a kit in the address, or a build in the hash, wins over the slot
  assert.equal(forward(loc('?build=185-tabletop-2w2h', ''), mem(rec)), 'https://planner.modulith.systems/?ws=build&build=185-tabletop-2w2h');
  assert.equal(forward(loc('', '#build=AAA'), mem(rec)), 'https://planner.modulith.systems/?ws=build#build=AAA');
});

test('a slot that is not a record, or no storage at all, forwards plain', () => {
  assert.equal(forward(loc('', ''), mem('not json')), 'https://planner.modulith.systems/?ws=build');
  assert.equal(forward(loc('', ''), mem('"a string"')), 'https://planner.modulith.systems/?ws=build');
  assert.equal(forward(loc('', ''), { getItem: () => { throw new Error('blocked'); } }), 'https://planner.modulith.systems/?ws=build');
});

test('a slot without a build forwards plain: nothing placed, or no mount or length chosen yet', () => {
  /* the first page load writes the slot, so most visitors hold one of these; forwarded, the merged planner shows
     "Can't show this build yet" ("null" mounts aren't supported) instead of its own start (loopback journey, 2026-10-17) */
  const unit = { id: 1, x: 0, y: 0, w: 1, hh: 2, fill: 'decor' };
  for (const rec of [
    { mount: null, length: null, placed: [] },              // a fresh visit: the page's own first snapshot
    { mount: null, length: null, placed: [unit] },          // Surprise me before a mount was picked
    { mount: 'tabletop', length: null, placed: [unit] },
    { mount: 'tabletop', length: 185, placed: [] },         // a cleared build: this planner's own resume skips it too
    { mount: 'tabletop', length: 185 },
  ]) {
    assert.equal(forward(loc('', ''), mem(JSON.stringify(rec))), 'https://planner.modulith.systems/?ws=build', JSON.stringify(rec));
    assert.equal(forward(loc('?from=thangs', '#labels-add=XYZ'), mem(JSON.stringify(rec))), 'https://planner.modulith.systems/?ws=build&from=thangs#labels-add=XYZ', JSON.stringify(rec));
  }
});

const built = JSON.stringify({ mount: 'tabletop', length: 185, placed: [{ id: 1, x: 0, y: 0, w: 1, hh: 2, fill: 'decor' }], buildId: 'abcdefgh1234' });

test('the slot goes ONCE per browser: the first forward carries it and sets the flag, an ISO date', () => {
  /* after the kill date the slot never changes again, while the new planner keeps what it opened in its own Recent list;
     forwarding it on every visit would hand a visitor who edited there the stale copy back, and their next save would
     overwrite the newer one (read from code, 2026-10-23) */
  const first = mem(built);
  assert.equal(forward(loc('', ''), first), 'https://planner.modulith.systems/?ws=build#build=' + b64(built));
  assert.equal(first.set.length, 1);
  assert.equal(first.set[0][0], 'gen2-cutover-forwarded');
  assert.match(first.set[0][1], /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/, 'the flag is an ISO date');
  assert.ok(!Number.isNaN(Date.parse(first.set[0][1])));
});

test('with the flag set, an empty address forwards plain: the slot stays behind, the rest of the address goes, the flag is not written again', () => {
  const again = mem(built, FLAG);
  assert.equal(forward(loc('', ''), again), 'https://planner.modulith.systems/?ws=build');
  assert.equal(forward(loc('?from=thangs', '#labels-add=XYZ'), again), 'https://planner.modulith.systems/?ws=build&from=thangs#labels-add=XYZ');
  assert.deepEqual(again.set, []);
});

test('the flag never touches a build the address names: a build hash or a kit still goes', () => {
  const byHash = mem(built, FLAG), byKit = mem(built, FLAG);
  assert.equal(forward(loc('', '#build=AAA'), byHash), 'https://planner.modulith.systems/?ws=build#build=AAA');
  assert.equal(forward(loc('?build=185-tabletop-2w2h', ''), byKit), 'https://planner.modulith.systems/?ws=build&build=185-tabletop-2w2h');
  assert.deepEqual(byHash.set, []);
  assert.deepEqual(byKit.set, []);
});

test('a storage that cannot take the flag still forwards the slot: setItem throws, or there is no setItem', () => {
  const throwing = { getItem: (k) => (k === 'gen2-last-build' ? built : null), setItem: () => { throw new Error('quota'); } };
  assert.equal(forward(loc('', ''), throwing), 'https://planner.modulith.systems/?ws=build#build=' + b64(built));
  const readOnly = { getItem: (k) => (k === 'gen2-last-build' ? built : null) };
  assert.equal(forward(loc('', ''), readOnly), 'https://planner.modulith.systems/?ws=build#build=' + b64(built));
});

test('where the visitor came from goes along as ?ref=, named as the counter names it: a forward makes this address the referrer', () => {
  const P = 'https://planner.modulith.systems/?ws=build';
  for (const r of ['https://www.google.com/', 'https://google.com/', 'https://www.google.co.uk/', 'https://www.google.com.au/', 'https://www.google.de/search?q=x', 'android-app://com.google.android.googlequicksearchbox/']) {
    assert.equal(forward(loc('', ''), mem(null), r), P + '&ref=Google', r);
  }
  // every other row on the counter is the bare host, so a host goes as it is, and never its path
  assert.equal(forward(loc('', ''), mem(null), 'https://www.printables.com/model/1-x?y=1'), P + '&ref=www.printables.com');
  assert.equal(forward(loc('', ''), mem(null), 'https://thangs.com/'), P + '&ref=thangs.com');
  assert.equal(forward(loc('', ''), mem(null), 'https://www.bing.com/'), P + '&ref=www.bing.com');
  // a Google product that is not the search keeps its own name
  assert.equal(forward(loc('', ''), mem(null), 'https://mail.google.com/'), P + '&ref=mail.google.com');
  // beside what the address carries, and behind the build in the hash
  assert.equal(forward(loc('?from=printables', '#build=AAA'), mem(null), 'https://www.printables.com/'), P + '&from=printables&ref=www.printables.com#build=AAA');
});

test('the address\'s own ?ref= wins, and nothing is added with no outside referrer', () => {
  const P = 'https://planner.modulith.systems/?ws=build';
  assert.equal(forward(loc('?ref=site', ''), mem(null), 'https://www.google.com/'), P + '&ref=site');
  for (const r of [undefined, '', 'not a url', 'https://gen2planner.jerrari3d.com/', 'https://gen2planner.jerrari3d.com/x', 'https://planner.modulith.systems/']) {
    assert.equal(forward(loc('', ''), mem(null), r), P, String(r));
  }
});

test('the page hands its real referrer to the forward', () => {
  assert.ok(m[1].includes('location.replace(forward(location, storage || { getItem: function () { return null; } }, document.referrer));'));
});

test('the page names the merged planner as its canonical address, once, in the head', () => {
  const links = [...html.matchAll(/<link\b[^>]*\brel=["']canonical["'][^>]*>/gi)].map((l) => l[0]);
  assert.equal(links.length, 1, links.join('\n'));
  assert.match(links[0], /\bhref="https:\/\/planner\.modulith\.systems\/"/);
  assert.ok(html.indexOf(links[0]) < html.indexOf('</head>'), 'the canonical link is inside the head');
});

test('a plain forward sets no flag: no slot, a slot that is not a record, a slot without a build', () => {
  for (const v of [null, 'not json', '"a string"', JSON.stringify({ mount: null, length: null, placed: [] }), JSON.stringify({ mount: 'tabletop', length: 185, placed: [] })]) {
    const s = mem(v);
    assert.equal(forward(loc('', ''), s), 'https://planner.modulith.systems/?ws=build', String(v));
    assert.deepEqual(s.set, [], String(v));
  }
});
