const {
  ListObjectVersionsCommand,
  DeleteObjectCommand,
  CopyObjectCommand,
} = require('@aws-sdk/client-s3');
const S3StorageProvider = require('./S3StorageProvider');
class B2StorageProvider extends S3StorageProvider {
  // B2 retains overwritten files. Include hidden versions in reconciliation.
  async versions(prefix, marker) {
    const page = await this.send(ListObjectVersionsCommand, undefined, {
      Prefix: prefix,
      MaxKeys: 250,
      ...marker,
    });
    const rows = [...(page.Versions || []), ...(page.DeleteMarkers || [])];
    if (page.IsTruncated && !page.NextKeyMarker) throw Error('Incomplete B2 version listing');
    return {
      Contents: rows,
      NextContinuationToken: page.IsTruncated
        ? { KeyMarker: page.NextKeyMarker, VersionIdMarker: page.NextVersionIdMarker }
        : undefined,
    };
  }
  list(marker) {
    return this.versions('users/', marker);
  }
  async delete(key) {
    // A bare DeleteObject only hides the newest version. Never delete a prefix neighbour.
    // Re-list after deletion so a failed or incomplete purge never releases file quota.
    for (let attempt = 0; attempt < 8; attempt++) {
      const { Contents } = await this.versions(key);
      const exact = Contents.filter((v) => v.Key === key);
      if (!exact.length) return true;
      if (exact.some((v) => !v.VersionId)) throw Error('B2 returned an unversioned object');
      for (const v of exact.sort((a, b) => Number(!!a.IsLatest) - Number(!!b.IsLatest)))
        await this.send(DeleteObjectCommand, key, { VersionId: v.VersionId });
    }
    throw Error('B2 cleanup incomplete. Retry deletion.');
  }
  async promote(key, dest, _etag, type) {
    // Only the server can write dest. Validate that copy before committing, even on
    // providers that do not implement the conditional copy headers used by R2.
    await this.send(CopyObjectCommand, dest, {
      CopySource: this.bucket + '/' + key,
      MetadataDirective: 'REPLACE',
      ContentType: type,
      CacheControl: 'private, no-store',
    });
  }
  getDownloadUrl(key, disposition, type) {
    // B2 documents content-type and cache overrides. The browser applies the filename.
    return super.getDownloadUrl(
      key,
      undefined,
      disposition.startsWith('attachment') ? 'application/octet-stream' : type
    );
  }
}
module.exports = B2StorageProvider;
