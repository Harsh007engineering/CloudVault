// Shared by Vite's HTML CSP and the API. Only return the selected public origin.
const patterns = {
  r2: /^https:\/\/[a-f\d]{32}(?:\.(?:eu|fedramp))?\.r2\.cloudflarestorage\.com$/,
  b2: /^https:\/\/s3\.([a-z]{2}-[a-z]+-\d{3})\.backblazeb2\.com$/,
};
function storageEndpoint(env) {
  const provider = env.STORAGE_PROVIDER || 'local';
  if (provider === 'local') return { endpoint: '' };
  if (!Object.hasOwn(patterns, provider)) throw Error('Invalid STORAGE_PROVIDER');
  const key = provider.toUpperCase() + '_ENDPOINT';
  const endpoint = env[key];
  const match = patterns[provider].exec(endpoint);
  if (!match) throw Error('Invalid ' + provider.toUpperCase() + ' configuration. Check ' + key);
  return { endpoint, region: match[1] || 'auto' };
}
module.exports = storageEndpoint;
