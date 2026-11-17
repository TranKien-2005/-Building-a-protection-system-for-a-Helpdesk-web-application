import jwt from 'jsonwebtoken';
import { config } from '../config/index.js';
import { unauthorized } from '../utils/errors.js';

const ISSUER = 'itdesk-api';
const AUDIENCE = 'itdesk-web';

export function signToken(user) {
  // tv = phiên bản token của người dùng (JWT-01): đổi/đặt lại mật khẩu tăng phiên bản và vô hiệu token cũ
  const token = jwt.sign({ role: user.role, tv: user.tokenVersion ?? 0 }, config.jwt.secret, {
    algorithm: 'HS256',
    issuer: ISSUER,
    audience: AUDIENCE,
    expiresIn: config.jwt.expiresIn,
    subject: String(user.id),
  });
  const { iat, exp } = jwt.decode(token);
  return { token, expiresIn: exp - iat };
}

/** Chỉ chấp nhận HS256 (chặn alg=none và đổi thuật toán). */
export function verifyToken(token) {
  try {
    return jwt.verify(token, config.jwt.secret, { algorithms: ['HS256'], issuer: ISSUER, audience: AUDIENCE });
  } catch {
    throw unauthorized('Phiên đăng nhập không hợp lệ hoặc đã hết hạn.');
  }
}
