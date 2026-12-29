const { pipeline } = require('node:stream/promises');
const storage = require('./storage/storageService');
const { extname } = require('node:path');
const { SUPPORTED_TYPES } = require('../utils/fileValidator');
function disposition(name, inline) {
  const ascii = name.replace(/[^\w. -]/g, '_');
  const encoded = encodeURIComponent(name).replace(
    /['()*]/g,
    (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase()
  );
  return (inline ? 'inline' : 'attachment') + '; filename="' + ascii + "\"; filename*=UTF-8''" + encoded;
}
async function download(res, file, inline) {
  const expected = SUPPORTED_TYPES[extname(file.originalName).toLowerCase()]?.[0];
  const media =
    expected === file.mimeType &&
    /^(image\/(png|jpeg)|application\/pdf|video\/mp4|audio\/mpeg)$/.test(expected);
  const plain = inline && !media;
  const type = plain ? 'text/plain; charset=utf-8' : media ? expected : 'application/octet-stream';
  const header = disposition(file.originalName, inline);
  if (storage.getDownloadUrl && !plain) {
    const url = await storage.getDownloadUrl(file.storageKey, header, type);
    return res.status(302).set('Location', url).end();
  }
  const stream = await storage.downloadStream(file.storageKey, plain ? 'bytes=0-1048575' : undefined);
  res.set({
    'Content-Type': type,
    'Content-Disposition': header,
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; sandbox",
  });
  await pipeline(stream, res);
}
module.exports = { download, disposition };
