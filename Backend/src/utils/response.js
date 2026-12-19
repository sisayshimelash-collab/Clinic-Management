// Every success response has the same shape: { success, message, data }.
export function sendSuccess(res, { status = 200, message, data = null }) {
  return res.status(status).json({ success: true, message, data });
}
