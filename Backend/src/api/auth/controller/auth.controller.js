import { asyncHandler } from '../../../utils/async-handler.js';
import { sendSuccess } from '../../../utils/response.js';
import { loginService } from '../service/auth.service.js';

export const loginController = asyncHandler(async (req, res) => {
  const { username, password } = req.body;
  const data = await loginService({ username, password });
  sendSuccess(res, { message: 'Logged in.', data });
});
