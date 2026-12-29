// Uses a fresh throwaway owner. Never accepts a pre-existing account or key.
const { randomBytes } = require('node:crypto');
const mongoose = require('mongoose');
const config = require('../src/config/env');
const assert = require('node:assert/strict');
let step = 'configuration';
async function smoke() {
  if (config.storageProvider !== 'r2' || !process.env.MONGODB_URI) throw Error();
  const storage = require('../src/services/storage/storageService');
  const uploads = require('../src/services/uploads');
  const { purge } = require('../src/services/objects');
  const { disposition } = require('../src/services/download');
  const User = require('../src/models/User');
  const File = require('../src/models/File');
  const origin = config.origins[0];
  step = 'MongoDB and HeadBucket';
  await require('../src/config/db')();
  assert(await storage.ready());
  const user = await User.create({
    username: 'smoke_' + randomBytes(8).toString('hex'),
    passwordHash: await require('../src/utils/hash').hashPassword(randomBytes(32).toString('hex')),
  });
  const uid = user._id;
  let pending;
  try {
    step = 'reserve';
    const bytes = Buffer.alloc(5 * 1024 * 1024, 32);
    bytes.write('CloudVault transfer verification\n');
    pending = await uploads.begin(uid, { name: 'check.txt', type: 'text/plain', size: bytes.length });
    step = 'CORS preflight';
    const options = await fetch(pending.url, {
      method: 'OPTIONS',
      headers: {
        Origin: origin,
        'Access-Control-Request-Method': 'PUT',
        'Access-Control-Request-Headers': 'content-type',
      },
    });
    assert.equal(options.headers.get('access-control-allow-origin'), origin);
    step = 'presigned 5 MiB PUT';
    const put = await fetch(pending.url, {
      method: 'PUT',
      headers: { Origin: origin, 'Content-Type': pending.mimeType },
      body: bytes,
    });
    assert(put.ok);
    assert.equal(put.headers.get('access-control-allow-origin'), origin);
    step = 'HeadObject, validation and commit';
    const { file, storageUsed } = await uploads.complete(uid, pending.uploadId);
    pending = null;
    assert.equal(storageUsed, bytes.length);
    step = 'presigned GET and inline text sample';
    const signed = await storage.getDownloadUrl(
      file.storageKey,
      disposition(file.originalName, false),
      'application/octet-stream'
    );
    const download = await fetch(signed, { headers: { Origin: origin } });
    assert(download.ok);
    assert.equal(download.headers.get('access-control-allow-origin'), origin);
    assert.match(download.headers.get('content-disposition'), /attachment/);
    assert.match(download.headers.get('cache-control'), /no-store/);
    assert(Buffer.from(await download.arrayBuffer()).equals(bytes));
    assert((await storage.sample(file.storageKey)).equals(bytes.subarray(0, 512)));
    step = 'delete and quota';
    await purge(uid, { _id: file._id });
    assert.equal((await User.findById(uid)).storageUsed, 0);
  } finally {
    if (pending) await uploads.abort(uid, pending.uploadId);
    for (const f of await File.find({ userId: uid })) await purge(uid, { _id: f._id });
    await user.deleteOne();
  }
  step = 'deployed readiness';
  const target = process.argv[2];
  if (!target || !config.origins.includes(target)) throw Error();
  const health = await fetch(target + '/api/health');
  const { data } = await health.json();
  assert(
    health.ok &&
      data.database === 'connected' &&
      data.storageProvider === 'r2' &&
      data.storageReady === true
  );
  console.log(
    'PASS: CORS, PUT, HEAD, commit, GET, preview sample, deletion, quota and deployed readiness'
  );
}
smoke()
  .catch(() => {
    console.error('Smoke test blocked or failed during ' + step + '. Check configuration and retry.');
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
