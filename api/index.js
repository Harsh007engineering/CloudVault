const app = require('../server/src/app');
const connect = require('../server/src/config/db');
module.exports = async (req, res) => {
  try {
    await connect();
  } catch {
    if (!req.url.startsWith('/api/health')) {
      res.setHeader('Cache-Control', 'no-store');
      return res.status(503).json({ success: false, message: 'Database unavailable.' });
    }
  }
  if (!req.url.startsWith('/api')) req.url = '/api' + req.url;
  return app(req, res);
};
