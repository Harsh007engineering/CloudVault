const express = require('express');
const config = require('./config/env');
const { errorHandler, notFoundHandler } = require('./middleware/errorHandler');
const app = express();
if (config.isProduction) app.set('trust proxy', 1);
const sources = ["'self'", ...(config.storageProvider === 'r2' ? [config.r2.endpoint] : [])];
const challenge = config.turnstile ? ['https://challenges.cloudflare.com'] : [];
app.use(
  require('helmet')({
    referrerPolicy: { policy: 'no-referrer' },
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", ...challenge],
        connectSrc: [...sources, ...challenge],
        frameSrc: [...sources, ...challenge, 'blob:'],
        mediaSrc: [...sources, 'blob:'],
        imgSrc: [...sources, 'blob:', 'data:'],
        objectSrc: ["'none'"],
        frameAncestors: ["'none'"],
        upgradeInsecureRequests: config.isProduction ? [] : null,
      },
    },
  })
);
app.use(
  '/api',
  (req, res, next) => {
    res.set({
      'Cache-Control': 'private, no-store, no-cache, must-revalidate',
      Pragma: 'no-cache',
      Expires: '0',
    });
    const origin = req.get('Origin');
    if (
      (origin && !config.origins.includes(origin)) ||
      (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) &&
        (!origin || req.get('X-Requested-With') !== 'CloudVault'))
    )
      return res
        .status(403)
        .json({ success: false, message: 'Untrusted request origin or missing CSRF header.' });
    next();
  },
  require('cors')({
    origin: config.origins,
    credentials: true,
    allowedHeaders: ['Content-Type', 'X-Requested-With'],
  })
);
app.use('/api/health', require('./routes/healthRoutes'));
let session;
function authenticatedSession(req, res, next) {
  if (require('mongoose').connection.readyState !== 1)
    return res.status(503).json({ success: false, message: 'Database unavailable.' });
  session ??= require('./config/session')();
  return session(req, res, next);
}
app.use(
  '/api',
  express.json({
    limit: '64kb',
    type: (req) => !req.path.endsWith('/body') && req.is('application/json'),
  }),
  (req, res, next) => {
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && !req.path.endsWith('/body')) {
      req.body ??= {};
      if (Array.isArray(req.body) || typeof req.body !== 'object')
        return res.status(400).json({ success: false, message: 'Expected a JSON object.' });
    }
    next();
  },
  authenticatedSession,
  require('./routes'),
  notFoundHandler
);
if (config.isProduction && !process.env.VERCEL) {
  const root = require('path').resolve(__dirname, '../../client/dist');
  app.use(express.static(root));
  app.get('/{*path}', (req, res) => res.sendFile(root + '/index.html'));
}
app.use(errorHandler);
module.exports = app;
