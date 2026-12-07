// Checks the lookup rules, the script, and the data files.
// Run with: npm test

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  parseDistricts, statesOf, relationTo, callsFor, targetStates, listStates,
  formatPhone, telLink, districtName, stateName, isZip,
} from '../js/lib/lookup.js';
import { buildScript, scriptText, fillLine } from '../js/lib/script.js';
import { CONFIG } from '../js/config.js';
import { dayName, deadlineName, endOfDay, timeLeft, clockText, spokenTime } from '../js/lib/urgency.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const readJson = (p) => JSON.parse(readFileSync(path.join(ROOT, p), 'utf8'));
const { targets } = readJson('data/targets.json');
const zips = Object.assign({}, ...Array.from({ length: 10 }, (_, i) => readJson(`data/zips/${i}.json`)));
const byId = Object.fromEntries(targets.map((t) => [t.id, t]));
const forZip = (zip) => callsFor(parseDistricts(zips[zip]), targets);
const ids = (calls) => calls.map((c) => c.target.id);
const text = (paragraphs) => paragraphs.map((p) => p.map((x) => x.text).join('')).join('\n');

// ------------------------------------------------------------------ data

test('the 11 leaders are on file, once each', () => {
  const expected = ['G000558', 'P000034', 'S001195', 'N000015', 'C000880', 'W000779', 'J000299', 'J000294', 'S000148', 'T000250', 'C001101'];
  assert.deepEqual([...ids(targets.map((t) => ({ target: t })))].sort(), [...expected].sort());
  assert.equal(new Set(targets.map((t) => t.id)).size, targets.length);
});

test('every leader has a D.C. phone number, an office, a role and a call name', () => {
  for (const t of targets) {
    assert.match(t.phone, /^202-22[45]-\d{4}$/, `${t.name} phone`);
    assert.ok(t.office && t.role && t.callName, `${t.name} fields`);
    assert.ok(['house', 'senate'].includes(t.chamber), `${t.name} chamber`);
    if (t.chamber === 'senate') assert.match(t.phone, /^202-224-/, `${t.name} is a Senate number`);
    if (t.chamber === 'house') assert.match(t.phone, /^202-225-/, `${t.name} is a House number`);
  }
});

test('every House leader\'s district exists in the ZIP code data', () => {
  const seats = new Set(Object.values(zips).flatMap((v) => v.split('|')));
  for (const t of targets.filter((x) => x.chamber === 'house')) {
    assert.ok(seats.has(`${t.state}${t.district}`), `${t.name} ${t.state}${t.district}`);
  }
});

test('the target states are the 9 expected', () => {
  assert.equal(listStates(targetStates(targets)),
    'Idaho, Kentucky, Louisiana, Massachusetts, Missouri, New Jersey, New York, Oregon, and South Dakota');
});

test('no Rep. and no em dashes anywhere advocates read', () => {
  const page = readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const app = readFileSync(path.join(ROOT, 'js/app.js'), 'utf8');
  const config = readFileSync(path.join(ROOT, 'js/config.js'), 'utf8');
  for (const [name, body] of [['index.html', page], ['app.js', app], ['config.js', config], ['targets.json', JSON.stringify(targets)]]) {
    assert.ok(!body.includes('\u2014'), `${name} has an em dash`);
    assert.ok(!body.includes('\u2013'), `${name} has an en dash`);
    assert.ok(!/\bRep\./.test(body), `${name} says Rep.`);
  }
});

// --------------------------------------------------------------- lookup

test('a ZIP code wholly in a House leader\'s district makes them the advocate\'s member', () => {
  const calls = forZip('42101'); // Bowling Green, KY-2
  assert.deepEqual(ids(calls), ['G000558']);
  assert.equal(calls[0].relation, 'constituent');
});

test('a ZIP code elsewhere in the state still gets the state\'s leaders', () => {
  const calls = forZip('40202'); // Louisville, KY-3
  assert.deepEqual(ids(calls), ['G000558']);
  assert.equal(calls[0].relation, 'resident');
});

test('a ZIP code split across districts is partly in the leader\'s district', () => {
  const calls = forZip('40004'); // KY2|KY4
  assert.equal(calls[0].relation, 'partial');
});

test('New York gets both leaders, Jeffries above Schumer for every ZIP code', () => {
  const inDistrict = forZip('11224'); // NY-8
  assert.deepEqual(ids(inDistrict), ['J000294', 'S000148']);
  assert.ok(inDistrict.every((c) => c.relation === 'constituent'));

  const manhattan = forZip('10001'); // NY10|NY12
  assert.deepEqual(ids(manhattan), ['J000294', 'S000148']);
  assert.deepEqual(manhattan.map((c) => c.relation), ['resident', 'constituent']);

  const buffalo = forZip('14201'); // western New York
  assert.deepEqual(ids(buffalo), ['J000294', 'S000148']);
});

test('only Jeffries is marked to be listed first', () => {
  assert.deepEqual(targets.filter((t) => t.listFirst).map((t) => t.id), ['J000294']);
});

test('Massachusetts gets Neal and Clark, the advocate\'s own member first', () => {
  const springfield = forZip('01103'); // MA-1
  assert.deepEqual(ids(springfield), ['N000015', 'C001101']);
  assert.deepEqual(springfield.map((c) => c.relation), ['constituent', 'resident']);

  const framingham = forZip('01701'); // MA-5
  assert.deepEqual(ids(framingham), ['C001101', 'N000015']);
});

test('a senator is the member of everyone in the state', () => {
  for (const [zip, id] of [['83702', 'C000880'], ['97201', 'W000779'], ['57104', 'T000250']]) {
    const calls = forZip(zip);
    assert.deepEqual(ids(calls), [id]);
    assert.equal(calls[0].relation, 'constituent');
  }
});

test('a ZIP code outside the 9 states gets no calls', () => {
  assert.deepEqual(forZip('43215'), []); // Columbus, OH
  assert.deepEqual(forZip('20001'), []); // Washington, D.C.
});

test('a ZIP code that crosses a state line gets the leaders of the target state in it', () => {
  const districts = parseDistricts(zips['02861']); // MA4|RI1
  assert.deepEqual(statesOf(districts), ['MA', 'RI']);
  assert.deepEqual(ids(callsFor(districts, targets)).sort(), ['C001101', 'N000015']);
});

test('choosing a state with no district treats House leaders as from your state', () => {
  const calls = callsFor([{ state: 'LA', district: '' }], targets);
  assert.deepEqual(ids(calls), ['J000299']);
  assert.equal(calls[0].relation, 'resident');
});

test('relationTo handles at-large states', () => {
  assert.equal(relationTo(byId.T000250, parseDistricts('SD0')), 'constituent');
});

test('formatting helpers', () => {
  assert.equal(formatPhone('202-225-3501'), '(202) 225-3501');
  assert.equal(telLink('202-225-3501'), 'tel:+12022253501');
  assert.equal(districtName('KY', '2'), "Kentucky's 2nd District");
  assert.equal(districtName('NY', '12'), "New York's 12th District");
  assert.equal(districtName('NY', '21'), "New York's 21st District");
  assert.equal(districtName('SD', '0'), 'South Dakota (at-large)');
  assert.equal(stateName('DC'), 'the District of Columbia');
  assert.ok(isZip('02155'));
  assert.ok(!isZip('0215'));
  assert.ok(!isZip('abcde'));
});

// --------------------------------------------------------------- script

test('the script opens as a constituent only for the advocate\'s own member', () => {
  const own = text(buildScript(byId.G000558, 'constituent', {}, CONFIG));
  assert.match(own, /^Hi, my name is \[Your name\], and I'm a constituent from \[Your town\], Kentucky\./);
  const other = text(buildScript(byId.G000558, 'resident', {}, CONFIG));
  assert.match(other, /^Hi, my name is \[Your name\], and I live in \[Your town\], Kentucky\./);
  const partial = text(buildScript(byId.G000558, 'partial', {}, CONFIG));
  assert.match(partial, /I live in/);
});

test('the script names the leader, the ask and the right bill number', () => {
  const house = text(buildScript(byId.J000299, 'resident', {}, CONFIG));
  assert.match(house, /ask Speaker Johnson to include the bipartisan Alzheimer's Screening and Prevention Act, the ASAP Act, H\.R\. 6130, in the year-end package\./);
  const senate = text(buildScript(byId.S000148, 'constituent', {}, CONFIG));
  assert.match(senate, /ask Leader Schumer to include .* S\. 3267, in the year-end package\./);
  assert.match(senate, /Please include the ASAP Act\. Thank you\.$/);
  assert.match(senate, /authority to cover FDA-cleared Alzheimer's screening/);
  assert.ok(!/FDA-approved/.test(senate), 'the script says FDA-cleared, not FDA-approved');
});

test('what the caller types fills the script, and blanks stay marked', () => {
  const filled = buildScript(byId.C000880, 'constituent', { name: 'Pat', town: 'Boise', story: 'My mom has dementia.' }, CONFIG);
  const flat = filled.flat();
  assert.ok(flat.some((x) => x.kind === 'filled' && x.text === 'Pat'));
  assert.ok(flat.some((x) => x.kind === 'filled' && x.text === 'Boise, Idaho'));
  assert.ok(flat.some((x) => x.kind === 'filled' && x.text === 'My mom has dementia.'));
  assert.ok(!flat.some((x) => x.kind === 'blank'));

  const empty = buildScript(byId.C000880, 'constituent', { name: ' ', town: '' }, CONFIG).flat();
  assert.equal(empty.filter((x) => x.kind === 'blank').length, 3);
});

test('the copied script leaves out an empty story line', () => {
  const copied = scriptText(buildScript(byId.T000250, 'constituent', {}, CONFIG), CONFIG.script.blanks);
  assert.ok(!copied.includes('Optional'));
  assert.ok(copied.includes('[Your name]'));
  const withStory = scriptText(buildScript(byId.T000250, 'constituent', { story: 'It matters.' }, CONFIG), CONFIG.script.blanks);
  assert.ok(withStory.includes('It matters.'));
});

test('fillLine leaves unknown slots as written', () => {
  assert.deepEqual(fillLine('a {x} b', () => null).map((p) => p.text).join(''), 'a {x} b');
});

// ------------------------------------------------------------ countdown

test('the countdown runs to midnight Eastern at the end of December 11', () => {
  assert.equal(CONFIG.countdownTo, '2026-12-11');
  const end = endOfDay(CONFIG.countdownTo);
  assert.equal(end, Date.parse('2026-12-12T00:00:00-05:00'));
  assert.equal(endOfDay('2026-07-04'), Date.parse('2026-07-05T00:00:00-04:00')); // daylight time
  assert.equal(dayName('2026-12-11'), 'December 11');
  assert.equal(deadlineName(CONFIG.countdownTo, CONFIG.countdownName), 'the December 11 funding deadline');
});

test('the clock shows days, hours, minutes and seconds, and stops at the end', () => {
  const end = endOfDay('2026-12-11');
  const at = (iso) => timeLeft(Date.parse(iso), end);

  const monday = at('2026-12-07T16:47:30-05:00');
  assert.deepEqual(monday, { days: 4, hours: 7, minutes: 12, seconds: 30 });
  assert.equal(clockText(monday), '4d 07h 12m 30s');
  assert.equal(spokenTime(monday), '4 days, 7 hours, and 12 minutes');

  const lastDay = at('2026-12-11T09:00:00-05:00');
  assert.equal(clockText(lastDay), '15h 00m 00s');
  assert.equal(spokenTime(lastDay), '15 hours');

  assert.equal(spokenTime(at('2026-12-10T23:00:00-05:00')), '1 day and 1 hour');
  assert.equal(clockText(at('2026-12-11T23:59:58-05:00')), '00h 00m 02s');
  assert.equal(spokenTime(at('2026-12-11T23:59:58-05:00')), 'less than a minute');
  assert.equal(at('2026-12-12T00:00:00-05:00'), null);
  assert.equal(at('2026-12-12T08:00:00-05:00'), null);
});
