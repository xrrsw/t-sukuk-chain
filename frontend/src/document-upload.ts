export async function hashDocument(file: File): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
  return '0x' + Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}

export async function uploadDocument(file: File, fetchImpl: typeof fetch = fetch): Promise<string> {
  const signed = await fetchImpl('/api/pinata/upload-url', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: file.name, size: file.size, fictional: true }),
    signal: AbortSignal.timeout(20_000),
  });
  if (!signed.ok) throw new Error('Upload service unavailable. Check that the API is running and configured.');
  const { url } = await signed.json() as { url: string };
  const target = new URL(url);
  if (target.origin !== 'https://uploads.pinata.cloud' || target.username || target.password) {
    throw new Error('Invalid upload URL received.');
  }
  const form = new FormData();
  // Some browsers give .txt files an empty MIME type. Preserve bytes, normalize the MIME type.
  form.append('file', new Blob([file], { type: 'text/plain' }), 'fictional-document.txt');
  form.append('network', 'public');
  const uploaded = await fetchImpl(target.href, {
    method: 'POST', body: form, signal: AbortSignal.timeout(60_000),
  });
  if (!uploaded.ok) throw new Error('Pinata upload failed or the upload URL expired. Please retry.');
  const result = await uploaded.json() as { data?: { cid?: unknown } };
  const cid = result?.data?.cid;
  if (typeof cid !== 'string' || cid.length > 128 || !/^(Qm[1-9A-HJ-NP-Za-km-z]{44}|b[a-z2-7]{20,})$/.test(cid)) {
    throw new Error('Pinata did not return a valid CID.');
  }
  return cid;
}

export function approvalError(error: unknown): string {
  const e = error as { code?: unknown; info?: { error?: { code?: unknown } } } | null;
  if (e?.code === 'ACTION_REJECTED' || e?.code === 4001 || e?.info?.error?.code === 4001) {
    return 'MetaMask request rejected. Investor approval was not completed. The uploaded file remains on IPFS.';
  }
  return 'Blockchain approval failed or confirmation could not be obtained. Check the transaction and wallet network before retrying. The uploaded file remains on IPFS.';
}
