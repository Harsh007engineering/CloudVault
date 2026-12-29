const path = require('node:path');
const { randomBytes } = require('node:crypto');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });
const e = process.env;
const isProduction = e.NODE_ENV === 'production' || !!e.VERCEL;
const sessionSecret = e.SESSION_SECRET || (!isProduction && randomBytes(48).toString('hex'));
if (
  !sessionSecret ||
  sessionSecret.length < 32 ||
  new Set(sessionSecret).size < 12 ||
  /replace|change.me|example|fallback/i.test(sessionSecret)
)
  throw Error('Set SESSION_SECRET to a strong random value (48 bytes recommended)');
if (isProduction && (!e.MONGODB_URI || !e.CLIENT_URL))
  throw Error('MONGODB_URI and CLIENT_URL are required in production');
const origins = (e.CLIENT_URL || 'http://localhost:5173').split(',').map((s) => {
  const url = new URL(s.trim());
  if (
    url.origin !== s.trim().replace(/\/$/, '') ||
    !(isProduction ? ['https:'] : ['http:', 'https:']).includes(url.protocol)
  )
    throw Error('CLIENT_URL must contain exact trusted origins');
  return url.origin;
});
function limit(key, fallback) {
  const value = Number(e[key] || fallback);
  if (!Number.isSafeInteger(value) || value <= 0) throw Error('Invalid ' + key);
  return value;
}
const storageProvider = e.STORAGE_PROVIDER || 'local';
const endpoint = require('./storageEndpoint')(e);
const siteKey = e.VITE_TURNSTILE_SITE_KEY;
if (!!siteKey !== !!e.TURNSTILE_SECRET_KEY) throw Error('Configure both Turnstile keys or neither');
module.exports = {
  isProduction,
  env: e.NODE_ENV || 'development',
  origins,
  sessionSecret,
  port: limit('PORT', 5000),
  mongodbUri: e.MONGODB_URI || 'mongodb://127.0.0.1:27017/cloudvault?replicaSet=rs0',
  sessionMaxAge: limit('SESSION_MAX_AGE', 1800000),
  defaultStorageLimit: limit('DEFAULT_STORAGE_LIMIT', 524288000),
  maxFileSize: limit('MAX_FILE_SIZE', 26214400),
  storageProvider,
  localStoragePath: path.resolve(e.LOCAL_STORAGE_PATH || path.join(__dirname, '../../../uploads')),
  cloud:
    storageProvider === 'b2'
      ? {
          ...endpoint,
          bucket: e.B2_BUCKET,
          accessKeyId: e.B2_KEY_ID,
          secretAccessKey: e.B2_APPLICATION_KEY,
        }
      : {
          ...endpoint,
          bucket: e.R2_BUCKET,
          region: e.R2_REGION || 'auto',
          accessKeyId: e.R2_ACCESS_KEY_ID,
          secretAccessKey: e.R2_SECRET_ACCESS_KEY,
        },
  turnstile: e.TURNSTILE_SECRET_KEY,
};
