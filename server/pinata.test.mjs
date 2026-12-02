import { request as httpRequest } from 'node:http';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createUploadServer } from './pinata.mjs';

const valid = { name: 'Fictional résumé.TXT', size: 100_000, fictional: true };
async function run(t, fetchImpl, env = { PINATA_JWT: 'test-secret', PINATA_GATEWAY: 'example.mypinata.cloud' }) {
  const server = createUploadServer({ env, fetchImpl });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  return (body = valid, origin = 'http://localhost:5173') => new Promise((resolve, reject) => {
    const req = httpRequest({ hostname: '127.0.0.1', port: server.address().port,
      path: '/api/pinata/upload-url', method: 'POST',
      headers: { host: 'localhost:5173', origin, 'content-type': 'application/json' } }, res => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => resolve(new Response(data, { status: res.statusCode })));
    });
    req.on('error', reject);
    req.end(JSON.stringify(body));
  });
}

test('signs with the original filename and upload limits, and keeps the JWT out of the response', async t => {
  const request = await run(t, async (url, options) => {
    assert.equal(url, 'https://uploads.pinata.cloud/v3/files/sign');
    assert.equal(options.headers.Authorization, 'Bearer test-secret');
    const body = JSON.parse(options.body);
    assert.equal(body.expires, 60);
    assert.equal(body.max_file_size, 100_000);
    assert.deepEqual(body.allow_mime_types, ['text/plain']);
    assert.equal(body.filename, valid.name);
    return Response.json({ data: 'https://uploads.pinata.cloud/v3/files?signature=test' });
  });
  const response = await request();
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { url: 'https://uploads.pinata.cloud/v3/files?signature=test' });
});

test('rejects invalid files and external browser origins before contacting Pinata', async t => {
  const request = await run(t, () => { throw new Error('Must not call upstream'); });
  for (const body of [{ ...valid, size: 100001 }, { ...valid, size: 0 }, { ...valid, name: 'x.pdf' }, { ...valid, fictional: false }, null]) {
    assert.equal((await request(body)).status, 400);
  }
  assert.equal((await request(valid, 'https://evil.example')).status, 403);
});

test('missing configuration and upstream errors produce safe errors', async t => {
  const unconfigured = await run(t, () => assert.fail(), {});
  assert.equal((await unconfigured()).status, 503);
  const failing = await run(t, async () => { throw new Error('test-secret'); });
  const response = await failing();
  assert.equal(response.status, 502);
  assert.ok(!(await response.text()).includes('test-secret'));
});

test('rejects an unexpected signing URL and limits repeated requests', async t => {
  const request = await run(t, async () => Response.json({ data: 'https://evil.example/upload' }));
  assert.equal((await request()).status, 502);
  for (let i = 0; i < 9; i++) await request();
  assert.equal((await request()).status, 429);
});
