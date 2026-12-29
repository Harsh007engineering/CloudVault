// A persistent, loopback-only replica set for personal development machines.
const os = require('node:os');
const path = require('node:path');
const fs = require('node:fs');
const { MongoMemoryReplSet } = require('mongodb-memory-server-core');
async function main() {
  const dbPath = path.join(os.homedir(), '.cloudvault-dev', 'mongo-27028');
  fs.mkdirSync(dbPath, { recursive: true, mode: 0o700 });
  const db = await MongoMemoryReplSet.create({
    binary: { version: '8.2.11' },
    instanceOpts: [{ dbPath, port: 27028, ip: '127.0.0.1', portGeneration: false }],
    replSet: { count: 1, name: 'rs0', storageEngine: 'wiredTiger', ip: '127.0.0.1' },
  });
  const stop = async () => db.stop({ doCleanup: false, force: false });
  if (!db.getUri().includes(':27028/')) {
    await stop();
    throw Error();
  }
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
  console.log('Development MongoDB replica set ready on 127.0.0.1:27028. Press Ctrl+C to stop.');
  if (process.argv.includes('--check')) await stop();
}
main().catch(() => {
  console.error('Could not start the local replica set. Check port 27028 and MongoDB binary access.');
  process.exitCode = 1;
});
