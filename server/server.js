#!/usr/bin/env node
// A small server with no dependencies. It does two jobs:
//   1. Serves the tool (index.html, css, js, data, assets).
//   2. Keeps the shared call tally at /api/calls.
//
// Start it with:  npm start      (then open http://localhost:8080)
//
// Settings (environment variables, all optional):
//   PORT            port to listen on (default 8080)
//   COUNTS_FILE     where the tally is saved (default server/data/calls.json)
//   ALLOWED_ORIGIN  if the page is hosted on a different address than this
//                   server, that address (for example https://example.org)
//
// Call tally API
//   GET  /api/calls   -> { counts: { memberId: n }, total: n, today: n, updated: "ISO time" }
//   POST /api/calls   body { "member": "G000558" } -> the same, after adding one
// "today" is calls reported since midnight Eastern time.

import { createServer } from 'node:http';
import { readFile, writeFile, rename, mkdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.PORT) || 8080;
const COUNTS_FILE = process.env.COUNTS_FILE || path.join(ROOT, 'server', 'data', 'calls.json');
const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN || '';

const PUBLIC_DIRS = ['css', 'js', 'data', 'assets'];
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.otf': 'font/otf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
};

// Each visitor address may report at most this many calls in the time window.
const LIMIT = 20;
const WINDOW_MS = 10 * 60 * 1000;
const recent = new Map();

// { counts: { memberId: n }, days: { "2026-12-07": { memberId: n } }, updated }
let tally = { counts: {}, days: {}, updated: null };
let saving = Promise.resolve();

function easternDay(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(date);
}

async function loadCountsFile() {
  try {
    const parsed = JSON.parse(await readFile(COUNTS_FILE, 'utf8'));
    if (parsed && typeof parsed === 'object') {
      tally = { counts: parsed.counts || {}, days: parsed.days || {}, updated: parsed.updated || null };
    }
  } catch (err) {
    if (err.code !== 'ENOENT') console.error(`Could not read ${COUNTS_FILE}: ${err.message}`);
  }
}

function saveCountsFile() {
  // Writes are queued one after another, and each goes to a temporary file
  // first, so a crash can never leave a half-written tally behind.
  saving = saving
    .then(async () => {
      await mkdir(path.dirname(COUNTS_FILE), { recursive: true });
      const tmp = `${COUNTS_FILE}.tmp`;
      await writeFile(tmp, JSON.stringify(tally, null, 2));
      await rename(tmp, COUNTS_FILE);
    })
    .catch((err) => console.error(`Could not save the tally: ${err.message}`));
  return saving;
}

let memberIds = new Set();
let targetsStamp = 0;
async function knownMembers() {
  const file = path.join(ROOT, 'data', 'targets.json');
  try {
    const info = await stat(file);
    if (info.mtimeMs !== targetsStamp) {
      const parsed = JSON.parse(await readFile(file, 'utf8'));
      memberIds = new Set((parsed.targets || []).map((t) => t.id));
      targetsStamp = info.mtimeMs;
    }
  } catch (err) {
    console.error(`Could not read targets.json: ${err.message}`);
  }
  return memberIds;
}

function summary() {
  const total = Object.values(tally.counts).reduce((a, b) => a + b, 0);
  const todayCounts = tally.days[easternDay()] || {};
  const today = Object.values(todayCounts).reduce((a, b) => a + b, 0);
  return { counts: tally.counts, total, today, updated: tally.updated || new Date().toISOString() };
}

function allowed(ip) {
  const now = Date.now();
  const hits = (recent.get(ip) || []).filter((t) => now - t < WINDOW_MS);
  if (hits.length >= LIMIT) {
    recent.set(ip, hits);
    return false;
  }
  hits.push(now);
  recent.set(ip, hits);
  return true;
}
setInterval(() => {
  const now = Date.now();
  for (const [ip, hits] of recent) {
    if (!hits.some((t) => now - t < WINDOW_MS)) recent.delete(ip);
  }
}, WINDOW_MS).unref();

function send(res, status, body, headers = {}) {
  const payload = typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
    ...headers,
  });
  res.end(payload);
}

function readBody(req, limit = 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) {
        reject(new Error('too large'));
        req.destroy();
      } else {
        chunks.push(chunk);
      }
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

async function handleCalls(req, res) {
  const cors = ALLOWED_ORIGIN ? { 'Access-Control-Allow-Origin': ALLOWED_ORIGIN, Vary: 'Origin' } : {};
  const headers = { ...cors, 'Cache-Control': 'no-store' };

  if (req.method === 'OPTIONS') {
    return send(res, 204, '', { ...cors, 'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Allow-Headers': 'Content-Type' });
  }
  if (req.method === 'GET') return send(res, 200, summary(), headers);
  if (req.method !== 'POST') return send(res, 405, { error: 'Use GET or POST.' }, { ...headers, Allow: 'GET, POST' });

  const ip = (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket.remoteAddress || 'unknown';
  if (!allowed(ip)) return send(res, 429, { error: 'Too many reports from this address. Please try again later.' }, headers);

  let data;
  try {
    data = JSON.parse(await readBody(req));
  } catch {
    return send(res, 400, { error: 'Send { "member": "..." }.' }, headers);
  }
  const member = data && typeof data.member === 'string' ? data.member : '';
  if (!(await knownMembers()).has(member)) return send(res, 400, { error: 'Unknown office.' }, headers);

  const day = easternDay();
  tally.counts[member] = (tally.counts[member] || 0) + 1;
  tally.days[day] ||= {};
  tally.days[day][member] = (tally.days[day][member] || 0) + 1;
  tally.updated = new Date().toISOString();
  await saveCountsFile();
  return send(res, 200, summary(), headers);
}

async function handleStatic(req, res, url) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, { error: 'Not allowed.' });
  let pathname;
  try {
    pathname = decodeURIComponent(url.pathname);
  } catch {
    return send(res, 400, { error: 'Bad address.' });
  }
  if (pathname === '/') pathname = '/index.html';
  const relative = path.normalize(pathname).replace(/^[/\\]+/, '');
  const top = relative.split(path.sep)[0];
  const isPublic = relative === 'index.html' || PUBLIC_DIRS.includes(top);
  const file = path.join(ROOT, relative);
  if (!isPublic || !file.startsWith(ROOT + path.sep)) return send(res, 404, { error: 'Not found.' });

  try {
    const body = await readFile(file);
    const type = TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream';
    res.writeHead(200, {
      'Content-Type': type,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': relative.startsWith('assets') ? 'public, max-age=86400' : 'no-cache',
    });
    res.end(req.method === 'HEAD' ? undefined : body);
  } catch {
    send(res, 404, { error: 'Not found.' });
  }
}

await loadCountsFile();

createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const handler = url.pathname === '/api/calls' ? handleCalls : handleStatic;
  handler(req, res, url).catch((err) => {
    console.error(err);
    if (!res.headersSent) send(res, 500, { error: 'Something went wrong.' });
  });
}).listen(PORT, () => {
  console.log(`ASAP Act call tool running at http://localhost:${PORT}`);
  console.log(`The call tally is saved in ${COUNTS_FILE}`);
});
