const { sendError } = require('../utils/response');
function problem(status, message) {
  return Object.assign(new Error(message), { status, exposeToClient: true });
}
function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);
  if (err.exposeToClient) return sendError(res, err.message, err.status);
  if (err.code === 11000) return sendError(res, 'This name is already in use.', 409);
  if (err.status === 413) return sendError(res, 'Request is too large.', 413);
  if (['ValidationError', 'CastError', 'SyntaxError'].includes(err.name))
    return sendError(res, 'Invalid request.', 400);
  return sendError(res, 'The service could not complete this request. Please retry.', 500);
}
module.exports = {
  problem,
  errorHandler,
  notFoundHandler: (req, res) => sendError(res, 'API route not found.', 404),
};
