export function sendSuccess(res, data = {}, message = 'Operation completed', statusCode = 200, meta = undefined) {
  const payload = {
    success: true,
    data,
    message,
  };
  if (meta !== undefined) {
    payload.meta = meta;
  }
  return res.status(statusCode).json(payload);
}

export function parsePagination(query = {}, defaults = { page: 1, limit: 20, maxLimit: 100 }) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || defaults.page);
  const rawLimit = Number.parseInt(query.limit, 10) || defaults.limit;
  const limit = Math.min(Math.max(1, rawLimit), defaults.maxLimit);
  const skip = (page - 1) * limit;
  return { page, limit, skip };
}
