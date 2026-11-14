import crypto from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import { PASSWORD, call, closeDb, loginAs, query, resetDb } from './helpers.js';

beforeAll(resetDb);
afterAll(closeDb);

const BAD = 'Sai-mat-khau-1';

describe('Đăng nhập', () => {
  it('thành công trả token và thông tin người dùng, không lộ hash', async () => {
    const res = await call('post', '/auth/login', null, {
      email: 'employee1@itdesk.local',
      password: PASSWORD,
    });
    expect(res.status).toBe(200);
    expect(res.body.data.token).toBeTruthy();
    expect(res.body.data.user).toMatchObject({ email: 'employee1@itdesk.local', role: 'employee' });
    expect(JSON.stringify(res.body)).not.toMatch(/password|hash/i);
  });

  it('sai mật khẩu và sai email cho cùng một thông báo', async () => {
    const a = await call('post', '/auth/login', null, {
      email: 'employee2@itdesk.local',
      password: BAD,
    });
    const b = await call('post', '/auth/login', null, {
      email: 'khong.co@itdesk.test',
      password: BAD,
    });
    expect(a.status).toBe(401);
    expect(b.status).toBe(401);
    expect(a.body.error.message).toBe(b.body.error.message);
  });

  it('body sai trả 400 VALIDATION_ERROR kèm details', async () => {
    const res = await call('post', '/auth/login', null, { email: 'khong-phai-email' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details.length).toBeGreaterThan(0);
  });

  it('khóa tài khoản sau N lần sai, admin mở khóa được', async () => {
    for (let i = 0; i < 3; i++) {
      await call('post', '/auth/login', null, { email: 'employee3@itdesk.local', password: BAD });
    }
    const locked = await call('post', '/auth/login', null, {
      email: 'employee3@itdesk.local',
      password: PASSWORD,
    });
    expect(locked.status).toBe(423);
    expect(locked.body.error.code).toBe('ACCOUNT_LOCKED');

    const admin = await loginAs('admin@itdesk.local');
    const { rows } = await query("SELECT id FROM users WHERE email = 'employee3@itdesk.local'");
    const unlock = await call('post', `/admin/users/${rows[0].id}/unlock`, admin);
    expect(unlock.status).toBe(200);
    expect(unlock.body.data.isLocked).toBe(false);
    const again = await call('post', '/auth/login', null, {
      email: 'employee3@itdesk.local',
      password: PASSWORD,
    });
    expect(again.status).toBe(200);

    const logs = await query(
      "SELECT action FROM audit_logs WHERE action IN ('account_locked', 'login_failed')",
    );
    expect(logs.rows.map((r) => r.action)).toContain('account_locked');
  });
});

describe('Xác thực và phiên', () => {
  it('thiếu hoặc sai token trả 401', async () => {
    expect((await call('get', '/auth/me')).status).toBe(401);
    expect((await call('get', '/auth/me', 'khong.phai.jwt')).status).toBe(401);
  });

  it('/auth/me trả đúng người dùng', async () => {
    const res = await call('get', '/auth/me', await loginAs('agent1@itdesk.local'));
    expect(res.body.data).toMatchObject({ email: 'agent1@itdesk.local', role: 'agent' });
  });

  it('tài khoản bị vô hiệu hóa thì token cũ không dùng được nữa', async () => {
    const token = await loginAs('employee5@itdesk.local');
    await query("UPDATE users SET is_active = FALSE WHERE email = 'employee5@itdesk.local'");
    expect((await call('get', '/auth/me', token)).status).toBe(401);
  });
});

describe('Đổi và đặt lại mật khẩu', () => {
  const NEW = 'MatKhauMoi#2026';

  it('đổi mật khẩu cần mật khẩu cũ đúng và đạt chính sách', async () => {
    const token = await loginAs('employee4@itdesk.local');
    const wrongOld = await call('post', '/auth/change-password', token, {
      currentPassword: 'sai',
      newPassword: NEW,
    });
    expect(wrongOld.status).toBe(401);
    const weak = await call('post', '/auth/change-password', token, {
      currentPassword: PASSWORD,
      newPassword: 'yeu',
    });
    expect(weak.status).toBe(400);
    const ok = await call('post', '/auth/change-password', token, {
      currentPassword: PASSWORD,
      newPassword: NEW,
    });
    expect(ok.status).toBe(200);
    const oldLogin = await call('post', '/auth/login', null, {
      email: 'employee4@itdesk.local',
      password: PASSWORD,
    });
    expect(oldLogin.status).toBe(401);
    const newLogin = await call('post', '/auth/login', null, {
      email: 'employee4@itdesk.local',
      password: NEW,
    });
    expect(newLogin.status).toBe(200);
  });

  it('forgot-password luôn trả 200 dù email có tồn tại hay không', async () => {
    const a = await call('post', '/auth/forgot-password', null, {
      email: 'employee1@itdesk.local',
    });
    const b = await call('post', '/auth/forgot-password', null, { email: 'khong.co@itdesk.test' });
    expect(a.status).toBe(200);
    expect(b.body).toEqual(a.body);
    const { rows } = await query('SELECT count(*)::int AS n FROM password_reset_tokens');
    expect(rows[0].n).toBe(1); // chỉ email tồn tại mới có token
  });

  it('reset-password dùng được một lần; token hết hạn bị từ chối', async () => {
    const mk = async (minutes) => {
      const token = crypto.randomBytes(32).toString('hex');
      const hash = crypto.createHash('sha256').update(token).digest('hex');
      await query(
        `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at)
         SELECT id, $1, now() + make_interval(mins => $2) FROM users WHERE email = 'employee2@itdesk.local'`,
        [hash, minutes],
      );
      return token;
    };
    const body = { token: await mk(30), newPassword: 'DatLaiMatKhau#99' };
    expect((await call('post', '/auth/reset-password', null, body)).status).toBe(200);
    const again = await call('post', '/auth/reset-password', null, body);
    expect(again.status).toBe(400);
    expect(again.body.error.code).toBe('INVALID_TOKEN');
    const expired = await call('post', '/auth/reset-password', null, {
      token: await mk(-5),
      newPassword: 'DatLaiMatKhau#99',
    });
    expect(expired.body.error.code).toBe('INVALID_TOKEN');
    const login = await call('post', '/auth/login', null, {
      email: 'employee2@itdesk.local',
      password: 'DatLaiMatKhau#99',
    });
    expect(login.status).toBe(200);
  });
});
