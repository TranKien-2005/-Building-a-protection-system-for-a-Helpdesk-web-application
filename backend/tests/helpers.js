import request from 'supertest';
import { createApp } from '../src/app.js';
import { migrate } from '../src/db/migrate.js';
import { pool } from '../src/db/pool.js';
import { seed } from '../src/db/seed.js';

export const PASSWORD = process.env.SEED_PASSWORD;
export const app = createApp();

/** Nạp lại DB test về trạng thái seed ban đầu. */
export async function resetDb() {
  await migrate({ silent: true });
  await seed({ reset: true, silent: true });
}
export const closeDb = () => pool.end();

export async function loginAs(email, password = PASSWORD) {
  const res = await request(app).post('/api/auth/login').send({ email, password });
  if (res.status !== 200) throw new Error(`Đăng nhập ${email} thất bại: ${res.status}`);
  return res.body.data.token;
}

/** Gọi API với token: call('post', '/tickets', token, body) */
export const call = (method, path, token, body) => {
  let req = request(app)[method](`/api${path}`);
  if (token) req = req.set('Authorization', `Bearer ${token}`);
  return body ? req.send(body) : req;
};

export const newTicket = (token, over = {}) =>
  call('post', '/tickets', token, {
    title: 'Máy in không hoạt động',
    description: 'Mô tả sự cố đủ dài để hợp lệ.',
    categoryId: 1,
    ...over,
  });

export const query = (text, params) => pool.query(text, params);
