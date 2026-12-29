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
test('Vercel clean URL rewrites target the API function and SPA without extensions', async () => {
  const { cleanUrls, rewrites } = require('../../vercel.json');
  assert.equal(cleanUrls, true);
  const destination = (url) =>
    rewrites.find(({ source }) => new RegExp('^' + source + '$').test(url))?.destination;
  for (const path of ['/api/health', '/api/auth/me', '/api/maintenance', '/api/files/uploads'])
    assert.equal(destination(path), '/api');
  for (const path of ['/login', '/dashboard', '/shared']) assert.equal(destination(path), '/');
  const entry = require('../../api/index');
  await request(entry).get('/api/health').expect('Content-Type', /json/).expect(200);
  await request(entry).get('/api/auth/me').expect('Content-Type', /json/).expect(401);
  await request(entry).get('/api/maintenance').expect(401);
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
    agent().post('/api/auth/reset-password').send({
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

test('folder nesting, ownership, cycle detection, move, merge and collision handling', async () => {
  const add = async (name, parentId) =>
    (await a.post('/api/folders').send({ name, parentId }).expect(201)).body.data._id;
  const x = await add('Semester');
  const y = await add('Physics', x);
  await b
    .patch('/api/folders/' + x)
    .send({ name: 'Test' })
    .expect(404);
  await a
    .patch('/api/folders/' + x)
    .send({ parentId: y })
    .expect(409);
  await a
    .patch('/api/folders/' + y)
    .send({ name: 'Lab' })
    .expect(200);
  const file = await upload('nested.txt', 'abcdef', { folderId: y });
  await init('nested.txt', 3, { folderId: y }).expect(409);
  const duplicate = await upload('nested.txt', 'xyz', { folderId: y, mode: 'keep' });
  assert.notEqual(file.originalName, duplicate.originalName);
  const original = await used();
  await upload('nested.txt', 'foo', { folderId: y, mode: 'replace' });
  assert.equal(await used(), original - 3);
  await a
    .patch('/api/files/' + duplicate._id)
    .send({ folderId: x })
    .expect(200);
  await a.delete('/api/folders/' + y).expect(409);
  await a.delete('/api/folders/' + y + '?merge=true').expect(200);
  assert.equal((await a.get('/api/files?folder=' + x)).body.data.files.length, 2);
});
test('share passwords, counters, ownership, immediate revocation and expiry', async () => {
  const f = await upload('handout.txt');
  const make = async () =>
    (await a.post('/api/shares').send({ fileId: f._id, hours: 1, password }).expect(201)).body.data
      .token;
  const open = (token, action = 'view', pass = password) =>
    agent().post('/api/shares/open').send({ token, password: pass, action });
  const token = await make();
  await open(token, 'view', 'bad').expect(404);
  await open(token).expect(200);
  await open(token, 'download').expect(200);
  const [link] = (await a.get('/api/shares?fileId=' + f._id)).body.data;
  assert.equal(link.views, 1);
  assert.equal(link.downloads, 1);
  await b.delete('/api/shares/' + link._id).expect(404);
  await a.delete('/api/shares/' + link._id).expect(200);
  await open(token).expect(404);
  const second = await make();
  await require('../src/models/Share').updateMany({ fileId: f._id }, { expires: new Date(0) });
  await open(second).expect(404);
});
test('trash preserves usage, revokes links, restores, then auto-purges after retention', async () => {
  const before = await used();
  const f = await upload('trash.txt');
  const path = '/api/files/' + f._id;
  const link = await a.post('/api/shares').send({ fileId: f._id, hours: 24 }).expect(201);
  await a.delete(path).expect(200);
  assert.equal(await used(), before + 3);
  await a.get(path + '/download').expect(404);
  await agent()
    .post('/api/shares/open')
    .send({ token: link.body.data.token, action: 'view' })
    .expect(404);
  await b.post(path + '/restore').expect(404);
  await a.post(path + '/restore').expect(200);
  await a
    .post('/api/files/batch-delete')
    .send({ fileIds: [f._id] })
    .expect(200);
  await File.updateOne({ _id: f._id }, { deletedAt: new Date(0) });
  await require('../src/services/trash').maintain();
  assert.equal(await used(), before);
});
test('batch deletion never releases failed objects, including false return values', async () => {
  const f = await upload('batch1.txt'),
    g = await upload('batch2.txt');
  const before = await used();
  const remove = storage.delete;
  storage.delete = async (key) => (key === g.storageKey ? false : remove.call(storage, key));
  try {
    await a
      .post('/api/files/batch-delete?permanent=true')
      .send({ fileIds: [f._id, g._id] })
      .expect(502);
  } finally {
    storage.delete = remove;
  }
  assert.equal(await used(), before - 3);
  assert.ok(await File.exists({ _id: g._id }));
});
test('active sessions can revoke other devices, logout invalidates current cookie', async () => {
  const other = agent();
  await other.post('/api/auth/login').send({ username: 'admin', password }).expect(200);
  const list = await a.get('/api/account/sessions').expect(200);
  assert.equal(list.body.data.length, 2);
  await a.delete('/api/account/sessions').expect(200);
  await other.get('/api/auth/me').expect(401);
  await a.get('/api/auth/me').expect(200);
  await other.post('/api/auth/logout').expect(200);
});
test('admin pagination, status, quota bounds, temporary password and forced change', async () => {
  await User.updateOne({ _id: userId }, { role: 'admin' });
  const list = (await a.get('/api/admin/users?limit=1&search=student').expect(200)).body.data;
  const base = '/api/admin/users/' + list.users[0]._id;
  assert.equal(list.total, 1);
  await a
    .patch(base + '/quota')
    .send({ storageLimitBytes: 2097152 })
    .expect(200);
  await a
    .patch(base + '/status')
    .send({ status: 'disabled' })
    .expect(200);
  await b.post('/api/auth/login').send({ username: 'student', password }).expect(403);
  await a
    .patch(base + '/status')
    .send({ status: 'active' })
    .expect(200);
  const temp = (await a.post(base + '/recovery').expect(200)).body.data.temporaryPassword;
  await b.post('/api/auth/login').send({ username: 'student', password: temp }).expect(200);
  await b.get('/api/files').expect(403);
  await b
    .post('/api/auth/change-password')
    .send({ newPassword: password, confirmPassword: password })
    .expect(200);
  await b.get('/api/files').expect(200);
  await a.get('/api/admin/events').expect(200);
});
test('a reservation that expires is swept with its object and releases quota once', async () => {
  const before = await used();
  const r = await init('abandoned.txt').expect(201);
  const key = put(r);
  const uploadId = r.body.data.uploadId;
  await b.post('/api/files/uploads/' + uploadId + '/complete').expect(409);
  await require('../src/models/Upload').updateOne({ _id: uploadId }, { expires: new Date(0) });
  await require('../src/services/uploads').expire();
  assert.equal(await used(), before);
  assert.equal(objects.has(key), false);
  await complete(uploadId).expect(409);
  await agent().get('/api/maintenance').expect(401);
});
test('failed promotion preserves the original and releases reserved bytes', async () => {
  const first = await upload('keep.txt');
  const before = await used();
  const r = await init('keep.txt', 3, { mode: 'replace' }).expect(201);
  const key = put(r);
  const promote = storage.promote;
  storage.promote = async () => {
    throw Error('internal service error');
  };
  try {
    const res = await complete(r.body.data.uploadId).expect(500);
    assert.doesNotMatch(JSON.stringify(res.body), /internal service error|stack/i);
  } finally {
    storage.promote = promote;
  }
  assert.equal(objects.has(key), false);
  assert.equal(await used(), before);
  assert.ok(await File.exists({ _id: first._id }));
});
test('production rejects weak secrets, local disk, incomplete R2 and untrusted endpoints', () => {
  const { spawnSync } = require('node:child_process');
  for (const [override, reason] of [
    [{ SESSION_SECRET: 'short' }, 'SESSION_SECRET'],
    [{ VERCEL: '1', NODE_ENV: 'development', STORAGE_PROVIDER: 'local' }, 'STORAGE_PROVIDER'],
    [
      {
        STORAGE_PROVIDER: 'b2',
        B2_ENDPOINT: 'https://s3.us-west-004.backblazeb2.com',
        B2_BUCKET: 'test-bucket',
        B2_APPLICATION_KEY: '',
      },
      'Invalid B2 configuration',
    ],
    [{ STORAGE_PROVIDER: 'b2', B2_ENDPOINT: 'https://untrusted.invalid' }, 'Invalid B2 configuration'],
    [{ R2_SECRET_ACCESS_KEY: '' }, 'Invalid R2 configuration'],
    [{ R2_ENDPOINT: 'https://untrusted.invalid' }, 'Invalid R2 configuration'],
  ]) {
    const run = spawnSync(process.execPath, ['-e', "require('./src/services/storage/storageService')"], {
      cwd: require('node:path').resolve(__dirname, '..'),
      encoding: 'utf8',
      env: { ...process.env, NODE_ENV: 'production', CLIENT_URL: 'https://example.edu', ...override },
    });
    assert.notEqual(run.status, 0);
    assert.ok(run.stderr.includes(reason));
  }
});
test('recovery rate limit ignores the old client bypass header', async () => {
  await mongoose.model('Counter').deleteMany({});
  for (let i = 0; i < 13; i++)
    await agent()
      .post('/api/auth/forgot-password')
      .set('X-Test-Suite', 'cloudvault-test')
      .send({ username: 'nobody' })
      .expect(i === 12 ? 429 : 200);
});
test('quota reconciliation includes outstanding reservations, account export and erasure', async () => {
  const r = await init('pending.txt').expect(201);
  const expected = await used();
  await User.updateOne({ _id: userId }, { $inc: { storageUsed: 5 } });
  storage.list = async () => ({ Contents: [] });
  await a.post('/api/admin/reconcile').send({ repair: true }).expect(200);
  assert.equal(await used(), expected);
  await a.delete('/api/files/uploads/' + r.body.data.uploadId).expect(200);
  await a.get('/api/account/export').expect(200);
  await a.delete('/api/account').send({ password: 'wrong' }).expect(403);
  await a.delete('/api/account').send({ password }).expect(200);
  assert.equal(await File.countDocuments({ userId }), 0);
  assert.equal(await User.countDocuments({ _id: userId }), 0);
  await a.get('/api/auth/me').expect(401);
});
test('unavailable database and storage report non-200 readiness', async () => {
  storage.ready = async () => false;
  await request(app).get('/api/health').expect(503);
  storage.ready = async () => true;
  await mongoose.disconnect();
  await request(app).get('/api/health').expect(503);
});
