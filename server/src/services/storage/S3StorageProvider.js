const {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
} = require('@aws-sdk/client-s3');
const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');
class S3StorageProvider {
  constructor({ endpoint, bucket, region, accessKeyId, secretAccessKey }) {
    this.bucket = bucket;
    this.client = new S3Client({
      endpoint,
      region,
      forcePathStyle: true,
      requestChecksumCalculation: 'WHEN_REQUIRED',
      credentials: { accessKeyId, secretAccessKey },
    });
  }
  send(Command, Key, options = {}) {
    return this.client.send(new Command({ Bucket: this.bucket, Key, ...options }), {
      abortSignal: AbortSignal.timeout(15000),
    });
  }
  async ready() {
    if (!this.check || Date.now() > this.until) {
      this.until = Date.now() + 15000;
      this.check = this.send(HeadBucketCommand).then(
        () => true,
        () => false
      );
    }
    return this.check;
  }
  signUpload({ storageKey: Key, size: ContentLength, mimeType: ContentType }) {
    return getSignedUrl(
      this.client,
      new PutObjectCommand({ Bucket: this.bucket, Key, ContentLength, ContentType }),
      { expiresIn: 300, signableHeaders: new Set(['content-type', 'content-length']) }
    );
  }
  head(key) {
    return this.send(HeadObjectCommand, key);
  }
  async sample(key, etag) {
    const { Body } = await this.send(GetObjectCommand, key, { Range: 'bytes=0-511', IfMatch: etag });
    return Buffer.from(await Body.transformToByteArray());
  }
  async downloadStream(key, range) {
    return (await this.send(GetObjectCommand, key, { Range: range })).Body;
  }
  getDownloadUrl(key, disposition, type) {
    return getSignedUrl(
      this.client,
      new GetObjectCommand({
        Bucket: this.bucket,
        Key: key,
        ResponseContentDisposition: disposition,
        ResponseContentType: type,
        ResponseCacheControl: 'private, no-store',
      }),
      { expiresIn: 60 }
    );
  }
  list(token) {
    return this.send(ListObjectsV2Command, undefined, {
      Prefix: 'users/',
      ContinuationToken: token,
      MaxKeys: 250,
    });
  }
}
module.exports = S3StorageProvider;
