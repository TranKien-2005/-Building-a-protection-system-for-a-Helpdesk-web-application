import jwt from 'jsonwebtoken';
import { config } from '../config/index.js';
import { unauthorized } from '../utils/errors.js';

export function signToken(user) {
  const token = jwt.sign({ role: user.role }, config.jwt.secret, {
    algorithm: 'HS256',
    expiresIn: config.jwt.expiresIn,
    subject: String(user.id),
  });
  const { iat, exp } = jwt.decode(token);
  return { token, expiresIn: exp - iat };
}

/** Chỉ chấp nhận HS256 (chặn alg=none và đổi thuật toán). */
export function verifyToken(token) {
  try {
    return jwt.verify(token, config.jwt.secret, { algorithms: ['HS256'] });
  } catch {
    throw unauthorized('Phiên đăng nhập không hợp lệ hoặc đã hết hạn.');
  }
}
