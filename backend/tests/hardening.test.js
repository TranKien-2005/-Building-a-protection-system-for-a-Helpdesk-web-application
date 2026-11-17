import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { afterAll, beforeAll, describe, expect, it, jest } from '@jest/globals';
import jwt from 'jsonwebtoken';
import pg from 'pg';
import request from 'supertest';
import { config } from '../src/config/index.js';
import { ensureRoles } from '../src/db/roles.js';
import { logger } from '../src/utils/logger.js';
import { PASSWORD, app, call, closeDb, loginAs, newTicket, query, resetDb } from './helpers.js';

jest.setTimeout(30000); // DB test chậm khi nhiều yêu cầu bcrypt/audit liên tiếp

// Kiểm thử các bản vá GĐ3b: cấu hình an toàn, header API, upload, giới hạn tần suất/khóa, token đặt lại, quyền DB.
const upload = (token, id, buf, filename, contentType) =>
  request(app)
    .post(`/api/tickets/${id}/attachments`)
    .set('Authorization', `Bearer ${token}`)
    .attach('file', buf, { filename, contentType });

/** audit() ở nhánh fileFilter không được await; chờ tối đa ~1 giây cho dòng audit xuất hiện. */
async function lastAudit(action) {
  for (let i = 0; i < 20; i++) {
    const { rows } = await query(
      'SELECT metadata FROM audit_logs WHERE action = $1 ORDER BY id DESC LIMIT 1',
      [action],
    );
    if (rows[0]) return rows[0].metadata;
    await new Promise((r) => setTimeout(r, 50));
  }
  return null;
}

let nv1, ticket;

beforeAll(async () => {
  await resetDb();
  nv1 = await loginAs('employee1@itdesk.local');
  ticket = (await newTicket(nv1)).body.data;
});
afterAll(async () => {
  try {
    fs.rmSync(config.upload.dir, { recursive: true, force: true });
  } catch {
    /* Windows có thể còn giữ tệp tạm; thư mục test sẽ được dọn lần chạy sau */
  }
  await closeDb();
});

describe('Chốt chặn cấu hình ở production (CFG-01)', () => {
  const STRONG = 'k7Qp2xVn9RtLw4Zs8YdHf3JbMc6UaEg1Xo5';
  const run = (env) =>
    spawnSync(process.execPath, ['--input-type=module', '-e', "await import('./src/config/index.js')"], {
      cwd: process.cwd(),
      env: { PATH: process.env.PATH, ENV_FILE: 'khong-ton-tai.env', DATABASE_URL: 'postgres://x:y@localhost/z', ...env },
      encoding: 'utf8',
    });

  it('production + secret mẫu/yếu → từ chối khởi động', () => {
    const r = run({ NODE_ENV: 'production', JWT_SECRET: 'lab-baseline-secret-0123456789abcdef' });
    expect(r.status).not.toBe(0);
    expect(r.stderr).toMatch(/JWT_SECRET yếu/);
  });
  it('production + VERBOSE_ERRORS=true hoặc CORS * → từ chối khởi động', () => {
    expect(run({ NODE_ENV: 'production', JWT_SECRET: STRONG, VERBOSE_ERRORS: 'true' }).status).not.toBe(0);
    expect(run({ NODE_ENV: 'production', JWT_SECRET: STRONG, CORS_ORIGINS: '*' }).status).not.toBe(0);
  });
  it('production + cấu hình tốt → khởi động được; development (baseline) không bị chặn', () => {
    expect(run({ NODE_ENV: 'production', JWT_SECRET: STRONG }).status).toBe(0);
    expect(
      run({ NODE_ENV: 'development', JWT_SECRET: 'lab-baseline-secret-0123456789abcdef', CORS_ORIGINS: '*', VERBOSE_ERRORS: 'true' }).status,
    ).toBe(0);
  });
});

describe('Lỗi và header API (CFG-01, HDR-01)', () => {
  it('thân lỗi có requestId khớp header X-Request-ID, giữ nguyên các trường cũ', async () => {
    const res = await call('get', '/tickets/khong-phai-uuid', nv1);
    expect(res.status).toBe(400);
    expect(res.body.error).toEqual(
      expect.objectContaining({ code: 'VALIDATION_ERROR', message: expect.any(String), details: expect.any(Array) }),
    );
    expect(res.body.error.requestId).toBe(res.headers['x-request-id']);
  });
  it('lỗi 4xx của body-parser (charset không hỗ trợ) trả 415, không phải 500', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .set('Content-Type', 'application/json; charset=iso-8859-1')
      .send('{}');
    expect(res.status).toBe(415);
    expect(res.body.error.code).toBe('UNSUPPORTED_MEDIA_TYPE');
  });
  it('API có Cache-Control: no-store và Permissions-Policy', async () => {
    const res = await call('get', '/health');
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.headers['permissions-policy']).toMatch(/camera=\(\)/);
  });
});

describe('Upload (UP-01)', () => {
  it('tệp .txt chứa thẻ mã thực thi bị từ chối (415) và ghi sự kiện upload_rejected', async () => {
    // Nội dung lành tính: trình diệt virus của Windows có thể khóa tệp chứa chuỗi webshell thật, làm test không ổn định
    for (const body of ['<?php /* ITDESK TEST PAYLOAD */ ?>', '<?php echo 1; ?>', 'xin chào\n<script>var a = 1;</script>', '#!/bin/sh\necho ok', '<% x = 1 %>']) {
      const res = await upload(nv1, ticket.id, Buffer.from(body), 'ghichu.txt', 'text/plain');
      expect(res.status).toBe(415);
    }
    const meta = await lastAudit('upload_rejected');
    expect(meta).toEqual(expect.objectContaining({ reason: 'executable_content', mime: 'text/plain' }));
  });
  it('tệp văn bản bình thường (có tiếng Việt, ký tự < > &) vẫn được nhận', async () => {
    const ok = await upload(nv1, ticket.id, Buffer.from('Nhật ký lỗi: 5 > 3 & 2 < 4\nmáy in hết mực\n'), 'nhat-ky.txt', 'text/plain');
    expect(ok.status).toBe(201);
  });
  it('sai đuôi/loại và vượt dung lượng đều ghi upload_rejected kèm lý do', async () => {
    expect((await upload(nv1, ticket.id, Buffer.from('MZ'), 'virus.exe', 'application/octet-stream')).status).toBe(415);
    expect(await lastAudit('upload_rejected')).toEqual(expect.objectContaining({ reason: 'type_or_extension' }));
    const big = await upload(nv1, ticket.id, Buffer.alloc(config.upload.maxBytes + 10, 0x61), 'lon.txt', 'text/plain');
    expect(big.status).toBe(413);
    await new Promise((r) => setTimeout(r, 100));
    const { rows } = await query("SELECT count(*)::int AS n FROM audit_logs WHERE action = 'upload_rejected' AND metadata->>'reason' = 'too_large'");
    expect(rows[0].n).toBeGreaterThan(0);
  });
});

describe('Đổi mật khẩu và quên mật khẩu (RL-01, LOG-01)', () => {
  it('nhập sai mật khẩu hiện tại nhiều lần thì khóa tài khoản (423), cùng bộ đếm với đăng nhập', async () => {
    const t = await loginAs('employee9@itdesk.local');
    const attempt = () =>
      call('post', '/auth/change-password', t, { currentPassword: 'Sai-mat-khau-1', newPassword: 'Mat-khau-moi-2026X' });
    const codes = [];
    for (let i = 0; i < config.login.maxAttempts; i++) codes.push((await attempt()).status);
    expect(codes.slice(0, -1).every((c) => c === 401)).toBe(true);
    expect(codes.at(-1)).toBe(423);
    const login = await call('post', '/auth/login', null, { email: 'employee9@itdesk.local', password: PASSWORD });
    expect(login.status).toBe(423);
    const ev = await query("SELECT metadata FROM audit_logs WHERE action = 'login_failed' AND metadata->>'reason' = 'bad_current_password'");
    expect(ev.rows.length).toBe(config.login.maxAttempts);
  });

  it('đổi mật khẩu đúng thì đặt lại bộ đếm sai', async () => {
    const t = await loginAs('employee8@itdesk.local');
    await call('post', '/auth/change-password', t, { currentPassword: 'Sai-mat-khau-1', newPassword: 'Mat-khau-moi-2026X' });
    expect((await call('post', '/auth/change-password', t, { currentPassword: PASSWORD, newPassword: 'Mat-khau-moi-2026X' })).status).toBe(200);
    const { rows } = await query("SELECT failed_login_count FROM users WHERE email = 'employee8@itdesk.local'");
    expect(rows[0].failed_login_count).toBe(0);
  });

  it('quên mật khẩu: giới hạn theo email, chỉ token mới nhất còn hiệu lực, luôn cùng thông báo', async () => {
    const msgs = new Set();
    for (let i = 0; i < config.forgotPerEmailMax + 1; i++) {
      const res = await call('post', '/auth/forgot-password', null, { email: 'employee7@itdesk.local' });
      expect(res.status).toBe(200);
      msgs.add(res.body.data.message);
    }
    expect(msgs.size).toBe(1);
    const { rows } = await query(
      `SELECT count(*)::int AS total, count(*) FILTER (WHERE used_at IS NULL)::int AS active
       FROM password_reset_tokens t JOIN users u ON u.id = t.user_id WHERE u.email = 'employee7@itdesk.local'`,
    );
    expect(rows[0].total).toBe(config.forgotPerEmailMax); // lần thứ 4 bị giới hạn, không tạo token
    expect(rows[0].active).toBe(1);
  });

  it('token đặt lại KHÔNG bị ghi vào log khi MAIL_MOCK_LOG_LINK=false; ghi khi bật', async () => {
    const spy = jest.spyOn(logger, 'info').mockImplementation(() => {});
    try {
      config.mailMockLogLink = false;
      await call('post', '/auth/forgot-password', null, { email: 'employee6@itdesk.local' });
      const off = spy.mock.calls.map((c) => JSON.stringify(c[0] ?? {})).filter((s) => s.includes('mail_mock'));
      expect(off.length).toBe(1);
      expect(off[0]).not.toMatch(/reset_link|token=/);

      spy.mockClear();
      config.mailMockLogLink = true;
      await call('post', '/auth/forgot-password', null, { email: 'employee5@itdesk.local' });
      const on = spy.mock.calls.map((c) => JSON.stringify(c[0] ?? {})).filter((s) => s.includes('mail_mock'));
      expect(on[0]).toMatch(/reset_link.*token=[0-9a-f]{64}/);
    } finally {
      config.mailMockLogLink = false;
      spy.mockRestore();
    }
  });
});

describe('Hồi quy SQL injection (rà mã GĐ3b)', () => {
  it('chuỗi SQLi mẫu ở q/sort/order không gây lỗi 500 và không lộ thêm dữ liệu', async () => {
    const normal = await call('get', '/tickets?pageSize=100', nv1);
    for (const q of ["' OR 1=1--", "' UNION SELECT NULL,NULL,NULL--", '1; DROP TABLE users--']) {
      const res = await call('get', `/tickets?q=${encodeURIComponent(q)}`, nv1);
      expect(res.status).toBe(200);
      expect(res.body.data.length).toBe(0); // chuỗi lạ được coi là từ khóa, không khớp ticket nào
      expect(res.body.meta.total).toBeLessThanOrEqual(normal.body.meta.total);
    }
    for (const bad of ["createdAt;DROP TABLE users", 'created_at desc, (select 1)']) {
      expect((await call('get', `/tickets?sort=${encodeURIComponent(bad)}`, nv1)).status).toBe(400);
    }
    expect((await call('get', '/tickets?order=asc;select', nv1)).status).toBe(400);
    expect((await query("SELECT count(*)::int AS n FROM users")).rows[0].n).toBeGreaterThan(0);
  });
});

describe('Tương thích băm mật khẩu khi nâng bcrypt (LIB-01)', () => {
  // Băm do bcrypt 5.1.1 (trước khi nâng cấp lên 6.x) tạo ra cho mật khẩu giả của lab: phải còn đăng nhập được.
  const OLD_HASH = '$2b$10$UOyiHEBeOERc3byk480zveKVTvrxQg7YNpcBiOs4h/5MLB4VtNimO';

  it('đăng nhập bằng băm cũ (bcrypt 5.1.1) thành công, mật khẩu sai bị từ chối', async () => {
    await query("UPDATE users SET password_hash = $1 WHERE email = 'employee4@itdesk.local'", [OLD_HASH]);
    const ok = await call('post', '/auth/login', null, { email: 'employee4@itdesk.local', password: 'Lab#Itdesk2026' });
    expect(ok.status).toBe(200);
    const bad = await call('post', '/auth/login', null, { email: 'employee4@itdesk.local', password: 'Lab#Itdesk2027' });
    expect(bad.status).toBe(401);
  });
});

describe('PostgreSQL quyền tối thiểu (DB-01)', () => {
  const APP = { user: 'itdesk_app_t', password: 'app_t_pw_2026' };
  const BAK = { user: 'itdesk_backup_t', password: 'bak_t_pw_2026' };
  const connect = async ({ user, password }) => {
    const u = new URL(config.databaseUrl);
    u.username = user;
    u.password = password;
    const c = new pg.Client({ connectionString: u.toString() });
    await c.connect();
    return c;
  };
  /** Chạy câu lệnh và trả về mã lỗi SQLSTATE ('ok' nếu thành công). */
  const code = (c, sql, params) => c.query(sql, params).then(() => 'ok', (e) => e.code);
  let app, bak;

  beforeAll(async () => {
    expect(await ensureRoles({ app: APP, backup: BAK, silent: true })).toBe(true);
    await ensureRoles({ app: APP, backup: BAK, silent: true }); // idempotent: chạy lần hai không lỗi
    app = await connect(APP);
    bak = await connect(BAK);
  });
  afterAll(async () => {
    await app?.end();
    await bak?.end();
    for (const r of [APP, BAK]) {
      await query(`DROP OWNED BY ${r.user}`).catch(() => {});
      await query(`DROP ROLE IF EXISTS ${r.user}`).catch(() => {});
    }
  });

  it('vai trò ứng dụng và sao lưu không phải superuser và không có quyền tạo DB/role', async () => {
    for (const c of [app, bak]) {
      const { rows } = await c.query('SELECT rolsuper, rolcreatedb, rolcreaterole, rolreplication, rolbypassrls FROM pg_roles WHERE rolname = current_user');
      expect(Object.values(rows[0])).toEqual([false, false, false, false, false]);
    }
  });

  it('ứng dụng làm được các thao tác nghiệp vụ cần thiết', async () => {
    expect(await code(app, 'SELECT count(*) FROM tickets')).toBe('ok');
    expect(await code(app, "INSERT INTO audit_logs (action) VALUES ('db_role_test')")).toBe('ok');
    expect(await code(app, 'UPDATE users SET locked_until = NULL WHERE false')).toBe('ok');
    expect(await code(app, "SELECT nextval('ticket_code_seq')")).toBe('ok');
  });

  it('ứng dụng KHÔNG sửa/xóa được audit_logs, không DELETE, không DDL, không đọc schema_migrations', async () => {
    const denied = '42501'; // insufficient_privilege
    expect(await code(app, "UPDATE audit_logs SET action = 'x'")).toBe(denied);
    expect(await code(app, 'DELETE FROM audit_logs')).toBe(denied);
    expect(await code(app, 'TRUNCATE audit_logs')).toBe(denied);
    expect(await code(app, 'DELETE FROM users')).toBe(denied);
    expect(await code(app, 'DELETE FROM tickets')).toBe(denied);
    expect(await code(app, 'CREATE TABLE ke_tan_cong (i int)')).toBe(denied);
    expect(await code(app, 'DROP TABLE users')).toBe(denied);
    expect(await code(app, 'ALTER TABLE users ADD COLUMN x int')).toBe(denied);
    expect(await code(app, 'SELECT * FROM schema_migrations')).toBe(denied);
    expect(await code(app, "CREATE ROLE ke_tan_cong LOGIN")).toBe(denied);
  });

  it('vai trò sao lưu chỉ đọc (đủ cho pg_dump), không ghi được', async () => {
    expect(await code(bak, 'SELECT count(*) FROM users')).toBe('ok');
    expect(await code(bak, 'SELECT count(*) FROM audit_logs')).toBe('ok');
    expect(await code(bak, 'SELECT last_value FROM ticket_code_seq')).toBe('ok');
    expect(await code(bak, "INSERT INTO audit_logs (action) VALUES ('x')")).toBe('42501');
    expect(await code(bak, 'UPDATE users SET is_active = true')).toBe('42501');
    expect(await code(bak, 'DELETE FROM tickets')).toBe('42501');
  });
});

describe('Vô hiệu token khi đổi/đặt lại mật khẩu (JWT-01)', () => {
  it('đổi mật khẩu: token cũ nhận 401, đăng nhập lại bằng mật khẩu mới dùng được; có sự kiện token_revoked', async () => {
    const old = await loginAs('employee3@itdesk.local');
    expect((await call('get', '/auth/me', old)).status).toBe(200);
    const NEW = 'Mat-khau-moi-2026Y';
    expect((await call('post', '/auth/change-password', old, { currentPassword: PASSWORD, newPassword: NEW })).status).toBe(200);
    expect((await call('get', '/auth/me', old)).status).toBe(401); // token cũ bị vô hiệu
    const again = await call('post', '/auth/login', null, { email: 'employee3@itdesk.local', password: NEW });
    expect(again.status).toBe(200);
    expect((await call('get', '/auth/me', again.body.data.token)).status).toBe(200);
    const ev = await query("SELECT metadata FROM audit_logs WHERE action = 'token_revoked' ORDER BY id DESC LIMIT 1");
    expect(ev.rows[0].metadata).toEqual(expect.objectContaining({ reason: 'password_changed' }));
  });

  it('đặt lại mật khẩu: token cũ nhận 401', async () => {
    const old = await loginAs('employee2@itdesk.local');
    const { rows } = await query("SELECT id FROM users WHERE email = 'employee2@itdesk.local'");
    const crypto = await import('node:crypto');
    const raw = 'a'.repeat(40);
    await query(
      "INSERT INTO password_reset_tokens (user_id, token_hash, expires_at) VALUES ($1, $2, now() + interval '10 minutes')",
      [rows[0].id, crypto.createHash('sha256').update(raw).digest('hex')],
    );
    expect((await call('post', '/auth/reset-password', null, { token: raw, newPassword: 'Mat-khau-moi-2026Z' })).status).toBe(200);
    expect((await call('get', '/auth/me', old)).status).toBe(401);
  });

  it('token thiếu iss/aud, sai phiên bản tv, hoặc alg=none đều bị từ chối; /auth/me không lộ tokenVersion', async () => {
    const { rows } = await query("SELECT id FROM users WHERE email = 'employee1@itdesk.local'");
    const sub = String(rows[0].id);
    const sign = (claims, opts = {}) => jwt.sign(claims, config.jwt.secret, { algorithm: 'HS256', subject: sub, expiresIn: '5m', ...opts });
    const good = { issuer: 'itdesk-api', audience: 'itdesk-web' };
    expect((await call('get', '/auth/me', sign({ role: 'employee', tv: 0 }, good))).status).toBe(200);
    expect((await call('get', '/auth/me', sign({ role: 'employee', tv: 0 }))).status).toBe(401); // thiếu iss/aud
    expect((await call('get', '/auth/me', sign({ role: 'employee', tv: 7 }, good))).status).toBe(401); // sai tv
    const none = jwt.sign({ role: 'admin', tv: 0 }, '', { algorithm: 'none', subject: sub, ...good });
    expect((await call('get', '/auth/me', none)).status).toBe(401);
    const me = await call('get', '/auth/me', sign({ role: 'employee', tv: 0 }, good));
    expect(JSON.stringify(me.body)).not.toMatch(/tokenVersion|token_version/);
  });
});
