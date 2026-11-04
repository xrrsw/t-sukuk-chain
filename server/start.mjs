import { createUploadServer } from './pinata.mjs';
createUploadServer().listen(3001, '127.0.0.1', () => {
  console.log('Local Pinata signing API listening on http://127.0.0.1:3001');
});
