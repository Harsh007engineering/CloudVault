const fs = require('node:fs');
const path = require('node:path');
const { pipeline } = require('node:stream/promises');
class Local {
  constructor(dir) {
    this.dir = path.resolve(dir);
    fs.mkdirSync(this.dir, { recursive: true });
  }
  resolve(key) {
    if (!/^users\/[a-f\d]{24}\/[a-f\d-]+\.[a-z0-9]+$/i.test(key)) throw Error('Invalid storage path');
    return path.join(this.dir, key);
  }
  async ready() {
    await fs.promises.access(this.dir, fs.constants.W_OK);
    return true;
  }
  async put(key, body) {
    const file = this.resolve(key);
    await fs.promises.mkdir(path.dirname(file), { recursive: true });
    await pipeline(body, fs.createWriteStream(file, { flags: 'wx' }));
  }
  async head(key, type) {
    return { ContentLength: (await fs.promises.stat(this.resolve(key))).size, ContentType: type };
  }
  async sample(key) {
    const fd = await fs.promises.open(this.resolve(key));
    try {
      const b = Buffer.alloc(512);
      return b.subarray(0, (await fd.read(b)).bytesRead);
    } finally {
      await fd.close();
    }
  }
  async promote(key, dest) {
    await fs.promises.rename(this.resolve(key), this.resolve(dest));
  }
  async delete(key) {
    await fs.promises.rm(this.resolve(key), { force: true });
    return true;
  }
  async downloadStream(key, range) {
    const p = this.resolve(key);
    await fs.promises.access(p);
    return fs.createReadStream(p, range ? { start: 0, end: 1048575 } : {});
  }
}
module.exports = Local;
