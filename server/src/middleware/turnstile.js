const { turnstile, origins } = require('../config/env');
const { problem } = require('./errorHandler');
module.exports = async (req, res, next) => {
  if (!turnstile) return next();
  const response = req.body?.turnstile;
  if (typeof response !== 'string' || !response || response.length > 2048)
    throw problem(403, 'Complete the verification challenge.');
  const result = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    body: new URLSearchParams({ secret: turnstile, response, remoteip: req.ip }),
    signal: AbortSignal.timeout(8000),
  });
  const data = await result.json();
  if (
    !result.ok ||
    !data.success ||
    !origins.some((origin) => new URL(origin).hostname === data.hostname)
  )
    throw problem(403, 'Verification expired. Please try again.');
  next();
};
