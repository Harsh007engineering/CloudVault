const config = require('../../config/env');
const { cloud, storageProvider, isProduction } = config;
if (storageProvider === 'r2' || storageProvider === 'b2') {
  const prefix = storageProvider.toUpperCase();
  const bucketName =
    storageProvider === 'b2' ? /^[a-z0-9][a-z0-9-]{4,48}[a-z0-9]$/ : /^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/;
  if (
    !bucketName.test(cloud.bucket || '') ||
    !cloud.accessKeyId?.trim() ||
    !cloud.secretAccessKey?.trim() ||
    (storageProvider === 'r2' && cloud.region !== 'auto')
  )
    throw Error('Invalid ' + prefix + ' configuration. Check bucket, region and scoped credentials.');
  const Provider =
    storageProvider === 'b2' ? require('./B2StorageProvider') : require('./R2StorageProvider');
  module.exports = new Provider(cloud);
} else {
  if (isProduction || storageProvider !== 'local')
    throw Error('Production requires STORAGE_PROVIDER=r2 or b2. Local disk is development only.');
  const Local = require('./LocalStorageProvider');
  module.exports = new Local(config.localStoragePath);
}
