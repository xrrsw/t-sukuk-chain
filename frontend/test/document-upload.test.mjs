import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hashDocument, uploadDocument, approvalError } from '../src/document-upload.ts';

const file = new File(['abc'], 'fictional.txt', { type: 'text/plain' });
const cid = 'bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi';
test('hashes file contents using the standard SHA-256 known vector', async () => {
  assert.equal(await hashDocument(file), '0xba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
});
test('uploads exact bytes to signed URL, without authorization, and returns real CID', async () => {
  let calls = 0;
  const mocked = async (url, options) => {
    if (++calls === 1) {
      assert.equal(url, '/api/pinata/upload-url');
      assert.deepEqual(JSON.parse(String(options?.body)), { name: file.name, size: 3, fictional: true });
      return Response.json({ url: 'https://uploads.pinata.cloud/v3/files?signature=test' });
    }
    assert.equal(url, 'https://uploads.pinata.cloud/v3/files?signature=test');
    assert.equal(options?.headers, undefined);
    const form = options?.body;
    assert.equal(form.get('network'), 'public');
    assert.equal(await form.get('file').text(), 'abc');
    return Response.json({ data: { cid } });
  };
  assert.equal(await uploadDocument(file, mocked), cid);
  assert.equal(calls, 2);
});
test('failed signing does not upload', async () => {
  let calls = 0;
  await assert.rejects(uploadDocument(file, async () => { calls++; return new Response('', { status: 503 }); }));
  assert.equal(calls, 1);
});
test('upload rejection, malformed CID and untrusted signed URLs fail', async () => {
  for (const result of [new Response('', { status: 403 }), Response.json({ data: {} }), Response.json({ data: { cid: 'fictional-cid-demo-a' } })]) {
    let calls = 0;
    await assert.rejects(uploadDocument(file, async () => ++calls === 1 ? Response.json({ url: 'https://uploads.pinata.cloud/v3/files?signature=test' }) : result));
  }
  await assert.rejects(uploadDocument(file, async () => Response.json({ url: 'https://evil.example/' })));
});
test('wallet rejection is distinct from blockchain failures', () => {
  assert.match(approvalError({ code: 'ACTION_REJECTED' }), /MetaMask request rejected/);
  assert.match(approvalError({ info: { error: { code: 4001 } } }), /MetaMask request rejected/);
  assert.match(approvalError({ code: 'CALL_EXCEPTION' }), /Blockchain approval failed/);
});
