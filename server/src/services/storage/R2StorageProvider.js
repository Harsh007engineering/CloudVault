const { CopyObjectCommand, DeleteObjectCommand } = require('@aws-sdk/client-s3');
const S3StorageProvider = require('./S3StorageProvider');
class R2StorageProvider extends S3StorageProvider {
  // The PUT capability remains usable for five minutes. Never serve its mutable key.
  promote(key, dest, etag, type) {
    return this.send(CopyObjectCommand, dest, {
      CopySource: this.bucket + '/' + key,
      CopySourceIfMatch: etag,
      MetadataDirective: 'REPLACE',
      ContentType: type,
      CacheControl: 'private, no-store',
    });
  }
  async delete(key) {
    await this.send(DeleteObjectCommand, key);
    return true;
  }
}
module.exports = R2StorageProvider;
