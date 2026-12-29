const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const mongoose = require('mongoose');
const { MongoMemoryReplSet } = require('mongodb-memory-server-core');
const request = require('supertest');
const endpoint = 'https://s3.us-west-004.backblazeb2.com';
const origin = 'https://lab.example.edu';
let db, storage, app, uploads, User, owner, purge, badCopy, failDelete;
const objects = new Map();
const bytes = Buffer.from('abc');
function version(Key, VersionId, data = bytes) {
  return { Key, VersionId, ContentType: 'text/plain', ContentLength: data.length, ETag: 'etag', data };
}
before(async () => {
  db = await MongoMemoryReplSet.create({ binary: { version: '8.2.11' }, replSet: { count: 1 } });
  Object.assign(process.env, {
    NODE_ENV: 'test',
    CLIENT_URL: origin,
    MONGODB_URI: db.getUri('test'),
    SESSION_SECRET: randomBytes(48).toString('hex'),
    STORAGE_PROVIDER: 'b2',
    B2_ENDPOINT: endpoint,
    B2_BUCKET: 'test-vault',
    B2_KEY_ID: randomBytes(8).toString('hex'),
    B2_APPLICATION_KEY: randomBytes(24).toString('hex'),
    TURNSTILE_SECRET_KEY: '',
    VITE_TURNSTILE_SITE_KEY: '',
  });
  await require('../src/config/db')();
  storage = require('../src/services/storage/storageService');
  app = require('../src/app');
  uploads = require('../src/services/uploads');
  User = require('../src/models/User');
  purge = require('../src/services/objects').purge;
  owner = await User.create({ username: 'student', passwordHash: randomBytes(32).toString('hex') });
  storage.client.send = async (cmd) => {
    const { Bucket, Key, VersionId, Prefix, CopySource } = cmd.input;
    assert.equal(Bucket, 'test-vault');
    const latest = objects.get(Key)?.[0];
    switch (cmd.constructor.name) {
      case 'HeadBucketCommand':
        return {};
      case 'HeadObjectCommand':
        if (!latest) throw Error('missing');
        return latest;
      case 'GetObjectCommand':
        return { Body: { transformToByteArray: async () => latest.data } };
      case 'CopyObjectCommand': {
        assert.equal(cmd.input.MetadataDirective, 'REPLACE');
        const source = objects.get(CopySource.slice(Bucket.length + 1))[0];
        objects.set(Key, [version(Key, 'copy', badCopy ? Buffer.from([0, 1, 2]) : source.data)]);
        return {};
      }
      case 'ListObjectVersionsCommand': {
        const matched = [...objects.values()].flat().filter((v) => v.Key.startsWith(Prefix));
        return {
          Versions: matched.filter((v) => !v.marker),
          DeleteMarkers: matched.filter((v) => v.marker),
        };
      }
      case 'DeleteObjectCommand': {
        assert.ok(VersionId);
        if (failDelete === VersionId) throw Error('storage failure');
        const left = objects.get(Key).filter((v) => v.VersionId !== VersionId);
        if (left.length) objects.set(Key, left);
        else objects.delete(Key);
        return {};
      }
      default:
        throw Error('unexpected S3 command');
    }
  };
});
after(async () => {
  await mongoose.disconnect();
  await db?.stop();
});
test('B2 only trusts regional HTTPS endpoints and uses scoped signed PUT and GET URLs', async () => {
  const parse = require('../src/config/storageEndpoint');
  for (const url of [
    'https://s3.us-west-004.backblazeb2.com.bad.invalid',
    endpoint + '/bucket',
    'http://s3.us-west-004.backblazeb2.com',
    '',
  ]) {
    assert.throws(() => parse({ STORAGE_PROVIDER: 'b2', B2_ENDPOINT: url }), /B2_ENDPOINT/);
  }
  const health = await request(app).get('/api/health').expect(200);
  assert.equal(health.body.data.storageProvider, 'b2');
  assert.ok(health.headers['content-security-policy'].includes(endpoint));
  const url = new URL(
    await storage.signUpload({ storageKey: 'users/id/key.txt', size: 3, mimeType: 'text/plain' })
  );
  assert.equal(url.origin, endpoint);
  assert.equal(url.pathname, '/test-vault/users/id/key.txt');
  assert.match(url.searchParams.get('X-Amz-Credential'), /us-west-004\/s3/);
  assert.match(url.searchParams.get('X-Amz-SignedHeaders'), /content-length;content-type/);
  const get = new URL(await storage.getDownloadUrl('users/id/key.txt', 'attachment', 'text/plain'));
  assert.equal(get.searchParams.get('response-content-type'), 'application/octet-stream');
  assert.equal(get.searchParams.get('X-Amz-Expires'), '60');
  assert.equal(get.searchParams.get('response-cache-control'), 'private, no-store');
});
async function start() {
  const { uploadId, url } = await uploads.begin(owner._id, {
    name: 'work.txt',
    size: 3,
    type: 'text/plain',
  });
  const key = new URL(url).pathname.slice('/test-vault/'.length);
  objects.set(key, [version(key, 'current'), version(key, 'previous')]);
  return uploadId;
}
test('B2 rejects changed bytes after copy and rolls back staging versions, destination and quota', async () => {
  const id = await start();
  badCopy = true;
  try {
    await assert.rejects(uploads.complete(owner._id, id), /changed during verification/);
  } finally {
    badCopy = false;
  }
  assert.equal(objects.size, 0);
  assert.equal((await User.findById(owner._id)).storageUsed, 0);
});
test('B2 deletes every version and marker for exactly one key, retaining quota on failure', async () => {
  const { file } = await uploads.complete(owner._id, await start());
  const key = file.storageKey;
  assert.equal(objects.size, 1);
  const neighbor = key + '.txt';
  objects.set(neighbor, [version(neighbor, 'other')]);
  objects.get(key)[0].IsLatest = true;
  objects.get(key).push(version(key, 'old'), { Key: key, VersionId: 'hidden', marker: true });
  failDelete = 'old';
  await assert.rejects(purge(owner._id, { _id: file._id }), /storage failure/);
  assert.equal((await User.findById(owner._id)).storageUsed, 3);
  assert.equal(objects.get(key)[0].VersionId, 'copy');
  failDelete = null;
  await purge(owner._id, { _id: file._id });
  assert.equal((await User.findById(owner._id)).storageUsed, 0);
  assert.deepEqual([...objects.keys()], [neighbor]);
});
