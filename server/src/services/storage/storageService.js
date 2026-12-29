const config = require('../../config/env');
const { r2, storageProvider, isProduction } = config;
if (storageProvider === 'r2') {
  if (
    !/^https:\/\/[a-f\d]{32}(?:\.(?:eu|fedramp))?\.r2\.cloudflarestorage\.com$/i.test(r2.endpoint) ||
    !/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(r2.bucket || '') ||
    !r2.accessKeyId?.trim() ||
    !r2.secretAccessKey?.trim() ||
    r2.region !== 'auto'
  )
    throw Error(
      'Invalid R2 configuration. Check R2_ENDPOINT, R2_BUCKET, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY and R2_REGION=auto.'
    );
  const R2 = require('./R2StorageProvider');
  module.exports = new R2(r2);
} else {
  if (isProduction || storageProvider !== 'local')
    throw Error('Production requires STORAGE_PROVIDER=r2. Local disk is development only.');
  const Local = require('./LocalStorageProvider');
  module.exports = new Local(config.localStoragePath);
}
