// Page behavior for the ASAP Act call tool.

import { CONFIG } from './config.js';
import {
  isZip, parseDistricts, statesOf, callsFor, targetStates, listStates,
  stateName, stateTitle, formatPhone, telLink, districtName, STATE_NAMES,
} from './lib/lookup.js';
import { buildScript, scriptText } from './lib/script.js';
import { deadlineName, endOfDay, timeLeft, clockText, spokenTime, pad } from './lib/urgency.js';
import { loadTally, reportCall, alreadyReported, counterMode, easternDay } from './counter.js';

const ZIP_KEY = 'asapCall.zip';
const $ = (id) => document.getElementById(id);

const els = {
  logo: $('aim-logo'),
  heroStates: $('hero-states'),
  alertDays: $('alert-days'),
  alertCta: $('alert-cta'),
  alertClock: $('alert-clock'),
  alertWhat: $('alert-what'),
  alertSpoken: $('alert-spoken'),
  statDays: $('stat-days'),
  statDaysLabel: $('stat-days-label'),
  clock: $('clock'),
  clockDays: $('clock-days'),
  clockHours: $('clock-hours'),
  clockMinutes: $('clock-minutes'),
  clockSeconds: $('clock-seconds'),
  form: $('zip-form'),
  zip: $('lookup-zip'),
  status: $('zip-status'),
  fallback: $('zip-fallback'),
  statePick: $('state-pick'),
  calls: $('calls'),
  callsTitle: $('calls-title'),
  callsSub: $('calls-sub'),
  cards: $('cards'),
  elsewhere: $('elsewhere'),
  elsewhereTitle: $('elsewhere-title'),
  elsewhereText: $('elsewhere-text'),
  elsewhereLink: $('elsewhere-link'),
  switchboard: $('switchboard-link'),
  board: $('scoreboard'),
  boardClose: $('scoreboard-close'),
  scoreTotal: $('score-total'),
  scoreToday: $('score-today'),
  scoreMode: $('score-mode'),
  scoreRows: $('score-rows'),
  scoreUpdated: $('score-updated'),
  scoreRefresh: $('score-refresh'),
  toast: $('toast'),
};

const state = {
  targets: [],
  calls: [], // [{ target, relation }]
  shards: new Map(),
  lookupId: 0,
};

// ------------------------------------------------------------------ helpers

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === undefined || value === null || value === false) continue;
    if (key === 'class') node.className = value;
    else if (key === 'text') node.textContent = value;
    else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else node.setAttribute(key, value === true ? '' : value);
  }
  for (const child of children.flat()) {
    if (child === null || child === undefined || child === false) continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}

function icon(path, size = 22) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('width', size);
  svg.setAttribute('height', size);
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2.2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  p.setAttribute('d', path);
  svg.append(p);
  return svg;
}
const ICON_PHONE = 'M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z';
const ICON_CHECK = 'M20 6 9 17l-5-5';
const ICON_COPY = 'M9 9h11v11H9zM5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1';

let toastTimer;
function toast(message) {
  els.toast.textContent = message;
  els.toast.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => els.toast.classList.remove('is-visible'), 3200);
}

function remember(key, value) {
  try {
    if (value) localStorage.setItem(key, value);
    else localStorage.removeItem(key);
  } catch {
    /* Storage turned off: nothing to remember. */
  }
}
function recall(key) {
  try {
    return localStorage.getItem(key) || '';
  } catch {
    return '';
  }
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = el('textarea', { class: 'visually-hidden', 'aria-hidden': 'true' });
    area.value = text;
    document.body.append(area);
    area.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    area.remove();
    return ok;
  }
}

function joinNames(names) {
  if (names.length <= 1) return names.join('');
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  return `${names.slice(0, -1).join(', ')}, and ${names[names.length - 1]}`;
}

// --------------------------------------------------------------- ZIP lookup

async function shard(digit) {
  if (!state.shards.has(digit)) {
    state.shards.set(
      digit,
      fetch(`data/zips/${digit}.json`).then((res) => {
        if (!res.ok) throw new Error(`ZIP data ${res.status}`);
        return res.json();
      }),
    );
  }
  try {
    return await state.shards.get(digit);
  } catch (err) {
    state.shards.delete(digit);
    throw err;
  }
}

function setStatus(message, kind = '') {
  els.status.textContent = message;
  els.status.className = `zip__status${kind ? ` is-${kind}` : ''}`;
}

async function lookup(zip, { scroll = false } = {}) {
  const id = ++state.lookupId;
  let value;
  try {
    value = (await shard(zip[0]))[zip];
  } catch {
    if (id !== state.lookupId) return;
    setStatus("We couldn't load the ZIP code list. Check your connection, or choose your state below.", 'error');
    els.fallback.hidden = false;
    return;
  }
  if (id !== state.lookupId) return;

  if (!value) {
    setStatus("We couldn't find that ZIP code. Check the 5 digits, or choose your state below.", 'error');
    els.fallback.hidden = false;
    els.zip.setAttribute('aria-invalid', 'true');
    return;
  }
  els.zip.removeAttribute('aria-invalid');
  remember(ZIP_KEY, zip);
  showFor(parseDistricts(value), { scroll });
}

function showFor(districts, { scroll = false } = {}) {
  const states = statesOf(districts);
  state.calls = callsFor(districts, state.targets);

  if (state.calls.length) {
    const callStates = [...new Set(state.calls.map((c) => c.target.state))];
    setStatus(`Found it: ${listStates(callStates)}.`, 'ok');
    els.fallback.hidden = true;
    renderCalls(districts);
    els.calls.hidden = false;
    els.elsewhere.hidden = true;
    els.alertCta.href = '#calls';
    if (scroll) {
      els.calls.scrollIntoView({ block: 'start' });
      els.calls.focus({ preventScroll: true });
    }
  } else {
    setStatus(`Found it: ${listStates(states)}.`, 'ok');
    renderElsewhere(states);
    els.calls.hidden = true;
    els.elsewhere.hidden = false;
    els.alertCta.href = '#elsewhere';
    if (scroll) {
      els.elsewhere.scrollIntoView({ block: 'start' });
      els.elsewhere.focus({ preventScroll: true });
    }
  }
}

// ---------------------------------------------------------------- the calls

const BADGES = {
  constituent: { text: 'Your Member of Congress', cls: 'alz-badge alz-badge--teal' },
  partial: { text: 'Your ZIP code is partly in this district', cls: 'alz-badge alz-badge--neutral' },
  resident: { text: 'Leader from your state', cls: 'alz-badge alz-badge--purple' },
};

function renderCalls(districts) {
  const names = state.calls.map((c) => c.target.callName);
  const crossState = statesOf(districts).length > 1;
  els.callsTitle.textContent = state.calls.length === 1 ? `Call ${names[0]} Now` : `Make Your ${state.calls.length} Calls Now`;
  els.callsSub.textContent =
    (state.calls.length === 1
      ? `Congress is deciding the year-end package right now. Ask ${names[0]} to include the ASAP Act. The call takes about 2 minutes.`
      : `Congress is deciding the year-end package right now. Ask ${joinNames(names)} to include the ASAP Act. Each call takes about 2 minutes.`) +
    (crossState ? ' Your ZIP code crosses a state line, so call the leaders from the state you live in.' : '');

  els.cards.replaceChildren(...state.calls.map(({ target, relation }) => renderCard(target, relation)));
}

function renderCard(target, relation) {
  const badge = BADGES[relation];
  const where = target.chamber === 'senate'
    ? `U.S. Senate, ${stateName(target.state)}`
    : `U.S. House, ${districtName(target.state, target.district)}`;
  const phone = formatPhone(target.phone);

  const card = el('article', { class: 'alz-card call-card', 'data-member': target.id, 'aria-labelledby': `name-${target.id}` },
    el('p', { class: 'call-card__flag' }, el('span', { class: 'call-card__flag-dot', 'aria-hidden': 'true' }), 'Urgent: call today'),
    el('div', { class: 'call-card__badges' }, el('span', { class: badge.cls, text: badge.text })),
    el('h3', { class: 'call-card__name', id: `name-${target.id}`, text: target.name }),
    el('p', { class: 'call-card__role', text: target.role }),
    el('p', { class: 'call-card__where', text: where }),
    el('a', {
      class: 'alz-btn alz-btn--donate alz-btn--lg alz-btn--block call-card__phone',
      href: telLink(target.phone),
      'aria-label': `Call ${target.callName}'s office at ${phone}`,
    }, icon(ICON_PHONE), el('span', { text: phone })),
    el('p', { class: 'call-card__office', text: `Washington, D.C. office: ${target.office}` }),
    el('section', { class: 'script', 'aria-label': `Your script for ${target.callName}` },
      el('p', { class: 'script__label', text: 'Your Script' }),
      el('div', { class: 'script__body', 'data-script': target.id }),
    ),
    el('button', {
      type: 'button',
      class: 'alz-btn alz-btn--ghost alz-btn--sm script__copy',
      onclick: async () => {
        const text = scriptText(buildScript(target, relation, {}, CONFIG), CONFIG.script.blanks);
        toast((await copyText(text)) ? 'Script copied' : 'Select the script and copy it by hand');
      },
    }, icon(ICON_COPY, 18), 'Copy Script'),
    el('div', { class: 'call-card__report', 'data-report': target.id }),
  );
  fillScript(card.querySelector('[data-script]'), target, relation);
  renderReport(card.querySelector('[data-report]'), target);
  return card;
}

function fillScript(container, target, relation) {
  const paragraphs = buildScript(target, relation, {}, CONFIG);
  container.replaceChildren(
    ...paragraphs.map((pieces) =>
      el('p', {}, pieces.map((piece) => {
        if (piece.kind === 'blank') return el('span', { class: 'script__blank', text: piece.text });
        if (piece.kind === 'filled') return el('span', { class: 'script__filled', text: piece.text });
        return piece.text;
      })),
    ),
  );
}

function renderReport(container, target, justCounted = false) {
  const done = alreadyReported(target.id);
  container.closest('.call-card')?.classList.toggle('is-done', done);
  if (done) {
    const message = justCounted
      ? `Thank you! Your call to ${target.callName} is counted.`
      : `Your call to ${target.callName} is counted for today. Thank you!`;
    container.replaceChildren(el('p', { class: 'call-card__done', role: 'status' }, icon(ICON_CHECK), message));
    return;
  }
  const button = el('button', {
    type: 'button',
    class: 'alz-btn alz-btn--secondary alz-btn--lg alz-btn--block',
    'aria-describedby': `report-hint-${target.id}`,
    onclick: async () => {
      button.disabled = true;
      button.textContent = 'Counting your call...';
      const result = await reportCall(target.id);
      if (CONFIG.reportLimit === 'none') {
        toast(`Thank you! Your call to ${target.callName} is counted.`);
        button.disabled = false;
        button.textContent = 'Report My Call';
        return;
      }
      renderReport(container, target, result.counted);
    },
  }, 'Report My Call');
  container.replaceChildren(
    button,
    el('p', { class: 'alz-hint', id: `report-hint-${target.id}`, text: 'Tap after you talk to a staffer or leave a voicemail.' }),
  );
}

// ------------------------------------------------------ outside the states

function renderElsewhere(states) {
  const where = listStates(states);
  els.elsewhereTitle.textContent = 'Time Is Short. You Can Still Call Today.';
  els.elsewhereText.textContent =
    `These calls go to leaders from ${listStates(targetStates(state.targets))}, and your ZIP code is in ${where}. ` +
    'You can still call your own Members of Congress and ask them to include the ASAP Act in the year-end package. It takes about 2 minutes!';
  els.elsewhereLink.href = CONFIG.callAsapUrl;
}

// --------------------------------------------------------------- scoreboard

// The AIM logo opens the scoreboard after CONFIG.scoreboardTaps taps in a row,
// each within CONFIG.scoreboardTapGap of the one before.
let taps = [];
function onLogoTap() {
  const now = Date.now();
  if (taps.length && now - taps[taps.length - 1] > CONFIG.scoreboardTapGap) taps = [];
  taps.push(now);
  if (taps.length >= CONFIG.scoreboardTaps) {
    taps = [];
    openScoreboard();
  }
}

let boardTimer;
async function openScoreboard() {
  if (els.board.open) return;
  els.board.showModal();
  await refreshScoreboard();
  clearInterval(boardTimer);
  boardTimer = setInterval(refreshScoreboard, CONFIG.scoreboardRefresh);
}

function closeScoreboard() {
  clearInterval(boardTimer);
  if (els.board.open) els.board.close();
}

async function refreshScoreboard() {
  els.scoreRefresh.disabled = true;
  const tally = await loadTally();
  els.scoreRefresh.disabled = false;
  const shared = counterMode() === 'shared';

  els.scoreTotal.textContent = tally.total.toLocaleString('en-US');
  els.scoreToday.textContent = tally.today.toLocaleString('en-US');
  els.scoreMode.textContent = shared
    ? 'Live numbers from the shared counter. A call is counted when an advocate taps Report My Call.'
    : "The shared counter isn't connected, so these numbers are from this browser only.";
  els.scoreMode.classList.toggle('is-local', !shared);

  const rows = state.targets
    .map((t, i) => ({ t, n: tally.counts[t.id] || 0, i }))
    .sort((a, b) => b.n - a.n || a.i - b.i);
  const max = Math.max(1, ...rows.map((r) => r.n));
  els.scoreRows.replaceChildren(
    ...rows.map(({ t, n }) =>
      el('li', { class: 'score-row' },
        el('span', { class: 'score-row__who' },
          el('strong', { text: t.callName }),
          el('span', { text: `${t.name}, ${t.state}` }),
        ),
        el('span', { class: 'score-row__n', text: n.toLocaleString('en-US') }),
        el('span', { class: 'score-row__bar', 'aria-hidden': 'true' }, el('span', { style: `width:${(n / max) * 100}%` })),
      ),
    ),
  );

  const time = new Date(tally.updated).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', second: '2-digit' });
  els.scoreUpdated.textContent = `Updated ${time}. Refreshes every ${Math.round(CONFIG.scoreboardRefresh / 1000)} seconds while open.`;
}

// --------------------------------------------------------------------- start

// The clock in the alert bar and the hero ticks every second. Screen readers get
// the time left to the minute instead, so they are not flooded with updates.
let clockTimer;

function startCountdown() {
  if (!CONFIG.countdownTo) return;
  const end = endOfDay(CONFIG.countdownTo);
  const label = `left before ${deadlineName(CONFIG.countdownTo, CONFIG.countdownName)}`;
  els.alertWhat.textContent = ` ${label}.`;
  els.statDaysLabel.textContent = label;
  let spoken = '';

  const tick = () => {
    const t = timeLeft(Date.now(), end);
    if (!t) {
      clearInterval(clockTimer);
      els.alertDays.hidden = true;
      els.statDays.hidden = true;
      return;
    }
    els.alertClock.textContent = clockText(t);
    els.clockDays.textContent = String(t.days);
    els.clockHours.textContent = pad(t.hours);
    els.clockMinutes.textContent = pad(t.minutes);
    els.clockSeconds.textContent = pad(t.seconds);
    const words = spokenTime(t);
    if (words !== spoken) {
      spoken = words;
      els.clock.setAttribute('aria-label', words);
      els.alertSpoken.textContent = `${words} ${label}.`;
    }
    els.alertDays.hidden = false;
    els.statDays.hidden = false;
  };

  tick();
  clockTimer = setInterval(tick, 250);
}

function fillStatePicker() {
  const codes = Object.keys(STATE_NAMES).sort((a, b) => stateName(a).replace(/^the /, '').localeCompare(stateName(b).replace(/^the /, '')));
  els.statePick.replaceChildren(
    el('option', { value: '', text: 'Choose your state' }),
    ...codes.map((code) => el('option', { value: code, text: stateTitle(code) })),
  );
}

function wire() {
  els.zip.addEventListener('input', () => {
    const digits = els.zip.value.replace(/\D/g, '').slice(0, 5);
    if (digits !== els.zip.value) els.zip.value = digits;
    els.zip.removeAttribute('aria-invalid');
    if (isZip(digits)) lookup(digits, { scroll: false });
    else if (els.status.classList.contains('is-error')) setStatus('');
  });

  els.form.addEventListener('submit', (event) => {
    event.preventDefault();
    const digits = els.zip.value.replace(/\D/g, '');
    if (!isZip(digits)) {
      setStatus('Enter all 5 digits of your ZIP code.', 'error');
      els.zip.setAttribute('aria-invalid', 'true');
      els.zip.focus();
      return;
    }
    lookup(digits, { scroll: true });
  });

  els.statePick.addEventListener('change', () => {
    const code = els.statePick.value;
    if (!code) return;
    state.lookupId++;
    showFor([{ state: code, district: '' }], { scroll: true });
  });

  els.logo.addEventListener('click', onLogoTap);
  els.logo.addEventListener('dragstart', (event) => event.preventDefault());
  els.boardClose.addEventListener('click', closeScoreboard);
  els.scoreRefresh.addEventListener('click', refreshScoreboard);
  els.board.addEventListener('close', () => clearInterval(boardTimer));
  els.board.addEventListener('click', (event) => {
    if (event.target === els.board) closeScoreboard(); // a click on the backdrop
  });
}

async function start() {
  startCountdown();
  fillStatePicker();
  wire();
  els.switchboard.textContent = formatPhone(CONFIG.switchboard);
  els.switchboard.href = telLink(CONFIG.switchboard);
  els.elsewhereLink.href = CONFIG.callAsapUrl;

  try {
    const res = await fetch('data/targets.json');
    if (!res.ok) throw new Error(`targets ${res.status}`);
    state.targets = (await res.json()).targets || [];
  } catch {
    setStatus("Something went wrong loading the call list. Please reload the page.", 'error');
    return;
  }

  const states = targetStates(state.targets);
  els.heroStates.replaceChildren(
    'These calls are for folks in ',
    el('strong', { text: listStates(states) }),
    '.',
  );

  // Check the counter once, so a report knows whether to use it.
  loadTally();

  const fromLink = new URLSearchParams(location.search).get('zip') || '';
  const zip = isZip(fromLink) ? fromLink : recall(ZIP_KEY);
  if (isZip(zip)) {
    els.zip.value = zip;
    lookup(zip, { scroll: false });
  }
}

start();
