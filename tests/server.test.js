// Checks the call tally server: counting, validation, and serving the page.
// Run with: npm test

import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

async function startServer() {
  const dir = await mkdtemp(path.join(tmpdir(), 'asap-call-'));
  const file = path.join(dir, 'calls.json');
  const port = 20000 + Math.floor(Math.random() * 20000);
  const child = spawn(process.execPath, [path.join(ROOT, 'server', 'server.js')], {
    env: { ...process.env, PORT: String(port), COUNTS_FILE: file },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('server did not start')), 5000);
    child.stdout.on('data', (chunk) => {
      if (String(chunk).includes('running at')) {
        clearTimeout(timer);
        resolve();
      }
    });
    child.on('exit', (code) => reject(new Error(`server exited ${code}`)));
  });
  const base = `http://localhost:${port}`;
  return {
    base,
    file,
    stop: async () => {
      child.kill();
      await rm(dir, { recursive: true, force: true });
    },
  };
}

const post = (base, body, headers = { 'Content-Type': 'text/plain;charset=utf-8' }) =>
  fetch(`${base}/api/calls`, { method: 'POST', headers, body: typeof body === 'string' ? body : JSON.stringify(body) });

test('the tally starts empty, counts reports, and saves them', async () => {
  const s = await startServer();
  try {
    let res = await fetch(`${s.base}/api/calls`);
    assert.equal(res.status, 200);
    let body = await res.json();
    assert.equal(body.total, 0);
    assert.equal(body.today, 0);
    assert.deepEqual(body.counts, {});

    res = await post(s.base, { member: 'G000558' });
    assert.equal(res.status, 200);
    body = await res.json();
    assert.equal(body.counts.G000558, 1);
    assert.equal(body.total, 1);
    assert.equal(body.today, 1);

    await post(s.base, { member: 'S000148' });
    body = await (await post(s.base, { member: 'G000558' })).json();
    assert.equal(body.counts.G000558, 2);
    assert.equal(body.counts.S000148, 1);
    assert.equal(body.total, 3);

    const saved = JSON.parse(await readFile(s.file, 'utf8'));
    assert.equal(saved.counts.G000558, 2);
    assert.equal(Object.values(Object.values(saved.days)[0]).reduce((a, b) => a + b, 0), 3);
  } finally {
    await s.stop();
  }
});

test('the tally refuses unknown offices and bad requests', async () => {
  const s = await startServer();
  try {
    assert.equal((await post(s.base, { member: 'X000000' })).status, 400);
    assert.equal((await post(s.base, { postId: 'G000558' })).status, 400);
    assert.equal((await post(s.base, 'not json')).status, 400);
    assert.equal((await fetch(`${s.base}/api/calls`, { method: 'DELETE' })).status, 405);
    const body = await (await fetch(`${s.base}/api/calls`)).json();
    assert.equal(body.total, 0);
  } finally {
    await s.stop();
  }
});

test('one address can report at most 20 calls in 10 minutes', async () => {
  const s = await startServer();
  try {
    for (let i = 0; i < 20; i++) assert.equal((await post(s.base, { member: 'T000250' })).status, 200);
    assert.equal((await post(s.base, { member: 'T000250' })).status, 429);
  } finally {
    await s.stop();
  }
});

test('the server serves the page and its files, and nothing else', async () => {
  const s = await startServer();
  try {
    const page = await fetch(`${s.base}/`);
    assert.equal(page.status, 200);
    assert.match(await page.text(), /ASAP Act Call Tool/);
    assert.equal((await fetch(`${s.base}/data/targets.json`)).status, 200);
    assert.equal((await fetch(`${s.base}/js/app.js`)).status, 200);
    assert.equal((await fetch(`${s.base}/package.json`)).status, 404);
    assert.equal((await fetch(`${s.base}/server/server.js`)).status, 404);
    assert.equal((await fetch(`${s.base}/..%2fpackage.json`)).status, 404);
  } finally {
    await s.stop();
  }
});
