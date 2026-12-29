const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { MongoMemoryReplSet } = require('mongodb-memory-server-core');
const mongoose = require('mongoose');
const request = require('supertest');
const { Readable } = require('node:stream');
const { randomBytes } = require('node:crypto');
const origin = 'http://localhost:5173';
const password = randomBytes(12).toString('hex');
const objects = new Map();
let db, app, storage, User, File, a, b, userId, codes, broken;
const agent = () => request.agent(app).set('Origin', origin).set('X-Requested-With', 'CloudVault');
const signup = (client, username) =>
  client.post('/api/auth/signup').send({ username, password, confirmPassword: password }).expect(201);
const init = (name = 'a.txt', size = 3, options = {}) =>
  a.post('/api/files/uploads').send({ name, size, type: '', ...options });
const complete = (key) => a.post('/api/files/uploads/' + key + '/complete');
function put(res, content = 'abc', type = res.body.data.mimeType) {
  const path = new URL(res.body.data.url).pathname.split('/').slice(2).join('/');
  objects.set(path, {
    ContentLength: Buffer.byteLength(content),
    ContentType: type,
    ETag: 'etag',
    content: Buffer.from(content),
  });
  return path;
}
async function upload(name, content = 'abc', opts = {}) {
  const r = await init(name, Buffer.byteLength(content), opts).expect(201);
  put(r, content);
  return (await complete(r.body.data.uploadId).expect(201)).body.data.file;
}
async function used() {
  return (await User.findById(userId)).storageUsed;
}
before(async () => {
  db = await MongoMemoryReplSet.create({ binary: { version: '8.2.11' }, replSet: { count: 1 } });
  Object.assign(process.env, {
    NODE_ENV: 'test',
    CLIENT_URL: origin,
    MONGODB_URI: db.getUri('test'),
    SESSION_SECRET: randomBytes(48).toString('hex'),
    STORAGE_PROVIDER: 'r2',
    R2_ENDPOINT: 'https://' + 'a'.repeat(32) + '.r2.cloudflarestorage.com',
    R2_BUCKET: 'test',
    R2_REGION: 'auto',
    R2_ACCESS_KEY_ID: 'test',
    R2_SECRET_ACCESS_KEY: password,
    TURNSTILE_SECRET_KEY: '',
    VITE_TURNSTILE_SITE_KEY: '',
    DEFAULT_STORAGE_LIMIT: '1048576',
  });
  await require('../src/config/db')();
  app = require('../src/app');
  storage = require('../src/services/storage/storageService');
  User = require('../src/models/User');
  File = require('../src/models/File');
  storage.client.send = async (cmd) => {
    const { Key, CopySource, Range } = cmd.input;
    const obj = objects.get(Key);
    switch (cmd.constructor.name) {
      case 'HeadBucketCommand':
        return {};
      case 'HeadObjectCommand':
        if (!obj) throw Error('missing');
        return obj;
      case 'CopyObjectCommand':
        objects.set(Key, objects.get(CopySource.slice(5)));
        return {};
      case 'GetObjectCommand':
        return {
          Body:
            Range === 'bytes=0-511'
              ? { transformToByteArray: async () => obj.content }
              : Readable.from(obj.content),
        };
      case 'DeleteObjectCommand':
        if (Key === broken) throw Error('failure');
        objects.delete(Key);
        return {};
      default:
        throw Error('unexpected S3 command');
    }
  };
  a = agent();
  b = agent();
  const res = await signup(a, 'admin');
  userId = res.body.data.user._id;
  codes = res.body.data.recoveryCodes;
  await signup(b, 'student');
});
after(async () => {
  await require('../src/config/session').store?.close();
  await mongoose.disconnect();
  await db?.stop();
});
test('health includes Mongo and R2, no-store on API', async () => {
  const res = await request(app).get('/api/health').expect(200);
  assert.equal(res.body.data.storageReady, true);
  assert.match(res.headers['cache-control'], /no-store/);
});
test('first signup and reserved name grant no privileges, five hashed codes', async () => {
  assert.equal(codes.length, 5);
  assert.ok((await User.findById(userId)).recoveryCodes.every((c) => !codes.includes(c.codeHash)));
  await a.get('/api/admin/metrics').expect(403);
  await a
    .post('/api/auth/signup')
    .send({ username: 'admin', password, confirmPassword: password })
    .expect(409);
  await b.post('/api/auth/login').send({ username: 'admin', password: 'bad' }).expect(401);
});
test('CORS and CSRF reject foreign Vercel, missing origin and simple requests', async () => {
  await request(app).get('/api/health').set('Origin', 'https://foreign.vercel.app').expect(403);
  await request(app).post('/api/auth/logout').set('Origin', origin).expect(403);
  await request(app).post('/api/auth/logout').set('X-Requested-With', 'CloudVault').expect(403);
});
test('concurrent quota, signature constraints and idempotent abort', async () => {
  const results = await Promise.all([init('one.txt', 700000), init('two.txt', 700000)]);
  assert.deepEqual(results.map((r) => r.status).sort(), [201, 409]);
  const { url, uploadId } = results.find((r) => r.status === 201).body.data;
  assert.match(new URL(url).searchParams.get('X-Amz-SignedHeaders'), /content-length;content-type/);
  assert.equal(await used(), 700000);
  for (let i = 0; i < 2; i++) await a.delete('/api/files/uploads/' + uploadId).expect(200);
  assert.equal(await used(), 0);
});
test('invalid metadata, magic and missing object release quota', async () => {
  for (const name of ['a.exe', '../a.txt', 'x'.repeat(210) + '.txt']) await init(name).expect(400);
  await init('a.png', 3, { type: 'text/html' }).expect(400);
  for (const [name, content, type] of [
    ['a.txt', 'ab'],
    ['a.txt', 'abc', 'text/html'],
    ['a.png', 'abc'],
    ['missing.txt'],
  ]) {
    const r = await init(name).expect(201);
    if (content) put(r, content, type);
    await complete(r.body.data.uploadId).expect(content ? 422 : 500);
    assert.equal(await used(), 0);
    assert.equal(objects.size, 0);
  }
});
test('HTML previews are inert, attachment is signed, literal search and ownership', async () => {
  const file = await upload('é[.html', '<script>alert(1)</script>');
  const url = '/api/files/' + file._id;
  const preview = await a.get(url + '/download?inline=true').expect(200);
  assert.match(preview.headers['content-type'], /^text\/plain/);
  assert.equal(preview.headers['x-content-type-options'], 'nosniff');
  assert.match(preview.headers['content-disposition'], /filename\*=UTF-8''%C3%A9/);
  const link = await a.get(url + '/download').expect(302);
  assert.match(link.headers.location, /X-Amz-Signature/);
  assert.equal((await a.get('/api/files?search=%5B').expect(200)).body.data.files.length, 1);
  for (const method of ['get', 'patch', 'delete'])
    await b[method](url).send({ newName: 'test.html' }).expect(404);
  await b.get(url + '/download').expect(404);
  await a.patch(url + '/star').expect(200);
  assert.equal((await a.get('/api/files?starred=true')).body.data.files.length, 1);
  await a.patch(url).send({ newName: 'notes' }).expect(200);
  assert.equal((await a.get('/api/files/stats')).body.data.totalFiles, 1);
});
test('storage failure preserves metadata and accounting, retry works', async () => {
  const file = await upload('delete.txt');
  const initial = await used();
  broken = (await File.findById(file._id)).storageKey;
  await a.delete('/api/files/' + file._id + '?permanent=true').expect(500);
  assert.ok(await File.exists({ _id: file._id }));
  assert.equal(await used(), initial);
  broken = null;
  await a.delete('/api/files/' + file._id + '?permanent=true').expect(200);
  assert.equal(await used(), initial - 3);
});
test('one recovery code cannot win concurrent resets twice and invalidates old session', async () => {
  const reset = () =>
    agent()
      .post('/api/auth/reset-password')
      .send({
        username: 'admin',
        recoveryCode: codes[0],
        newPassword: password,
        confirmPassword: password,
      });
  assert.deepEqual((await Promise.all([reset(), reset()])).map((r) => r.status).sort(), [200, 400]);
  await a.get('/api/auth/me').expect(401);
  await a.post('/api/auth/login').send({ username: 'admin', password }).expect(200);
  await a.post('/api/auth/regenerate-recovery-codes').send({ currentPassword: password }).expect(200);
  await a
    .post('/api/auth/verify-recovery-code')
    .send({ username: 'admin', recoveryCode: codes[1] })
    .expect(400);
});
