// Talks to the shared call tally. If the counter cannot be reached, falls back
// to a tally kept in this browser only, so the tool never breaks for an advocate.
//
// The counter answers with { counts: { memberId: n }, total: n, today: n, updated }.
// It receives only the id of the office called: never a ZIP code, name or town.

import { CONFIG } from './config.js';

const LOCAL_COUNTS = 'asapCall.localCounts';
const REPORTED = 'asapCall.reported';

let mode = 'shared'; // becomes 'local' when the shared counter is unreachable

function readJson(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) || fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* Private browsing or storage turned off: carry on without saving. */
  }
}

/** Today's date in Eastern time, "2026-12-07", which is the counter's day. */
export function easternDay(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(date);
}

async function request(options) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), CONFIG.counterTimeout);
  try {
    const res = await fetch(CONFIG.counterUrl, { ...options, signal: controller.signal });
    if (!res.ok) throw new Error(`Counter replied ${res.status}`);
    const body = await res.json();
    if (!body || typeof body.counts !== 'object' || body.counts === null) throw new Error('Counter reply not understood');
    return normalize(body);
  } finally {
    clearTimeout(timer);
  }
}

function normalize(body) {
  const counts = {};
  for (const [id, n] of Object.entries(body.counts)) counts[id] = Number(n) || 0;
  const total = Number(body.total);
  return {
    counts,
    total: Number.isFinite(total) ? total : Object.values(counts).reduce((a, b) => a + b, 0),
    today: Number(body.today) || 0,
    updated: body.updated || new Date().toISOString(),
  };
}

function localTally() {
  const stored = readJson(LOCAL_COUNTS, { counts: {}, days: {} });
  const counts = stored.counts || {};
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  const today = (stored.days || {})[easternDay()] || 0;
  return { counts, total, today, updated: new Date().toISOString() };
}

function addLocal(memberId) {
  const stored = readJson(LOCAL_COUNTS, { counts: {}, days: {} });
  stored.counts ||= {};
  stored.days ||= {};
  stored.counts[memberId] = (stored.counts[memberId] || 0) + 1;
  const day = easternDay();
  stored.days[day] = (stored.days[day] || 0) + 1;
  writeJson(LOCAL_COUNTS, stored);
}

/** 'shared' when numbers come from the shared counter, 'local' when from this browser only. */
export function counterMode() {
  return mode;
}

/** The current tally. */
export async function loadTally() {
  if (!CONFIG.counterUrl) {
    mode = 'local';
    return localTally();
  }
  try {
    const body = await request({ method: 'GET', cache: 'no-store' });
    mode = 'shared';
    return body;
  } catch {
    mode = 'local';
    return localTally();
  }
}

/** Has this browser already reported a call to this office, under CONFIG.reportLimit? */
export function alreadyReported(memberId) {
  if (CONFIG.reportLimit === 'none') return false;
  const when = readJson(REPORTED, {})[memberId];
  if (!when) return false;
  if (CONFIG.reportLimit === 'once') return true;
  return when === easternDay();
}

/**
 * Report one call to an office.
 * Returns { counts, total, today, updated, counted } where counted is false
 * when this browser had already reported that office (see CONFIG.reportLimit).
 */
export async function reportCall(memberId) {
  if (alreadyReported(memberId)) return { ...(await loadTally()), counted: false };

  const reported = readJson(REPORTED, {});
  reported[memberId] = easternDay();
  writeJson(REPORTED, reported);

  if (CONFIG.counterUrl && mode === 'shared') {
    try {
      // Sent as plain text so the browser makes one simple request
      // (Google Apps Script cannot answer the extra permission check JSON triggers).
      const body = await request({
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ member: memberId }),
      });
      return { ...body, counted: true };
    } catch {
      mode = 'local';
    }
  } else {
    mode = 'local';
  }
  addLocal(memberId);
  return { ...localTally(), counted: true };
}
