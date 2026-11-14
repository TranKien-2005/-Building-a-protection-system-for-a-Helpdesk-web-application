import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import { call, closeDb, loginAs, resetDb } from './helpers.js';

let admin, nv1, agent1;
beforeAll(async () => {
  await resetDb();
  [admin, nv1, agent1] = await Promise.all(
    ['admin', 'employee1', 'agent1'].map((n) => loginAs(`${n}@itdesk.local`)),
  );
});
afterAll(closeDb);

describe('Quyền truy cập khu vực admin', () => {
  const endpoints = [
    ['get', '/admin/users'],
    ['post', '/admin/users'],
    ['get', '/admin/departments'],
    ['get', '/admin/categories'],
    ['get', '/admin/audit-logs'],
  ];
  it.each(endpoints)(
    '%s %s: employee và agent bị 403, chưa đăng nhập bị 401',
    async (method, path) => {
      expect((await call(method, path, nv1, {})).status).toBe(403);
      expect((await call(method, path, agent1, {})).status).toBe(403);
      expect((await call(method, path, null, {})).status).toBe(401);
    },
  );

  it('/agents: employee 403, agent 200 và không lộ email', async () => {
    expect((await call('get', '/agents', nv1)).status).toBe(403);
    const res = await call('get', '/agents', agent1);
    expect(res.status).toBe(200);
    expect(res.body.data[0]).not.toHaveProperty('email');
  });
});

describe('Quản lý người dùng', () => {
  it('tạo người dùng; trùng email 409; mật khẩu yếu 400; không lộ hash', async () => {
    const body = {
      email: 'moi@itdesk.test',
      fullName: 'Người Mới',
      role: 'employee',
      departmentId: 2,
      password: 'MatKhauManh#2026',
    };
    const ok = await call('post', '/admin/users', admin, body);
    expect(ok.status).toBe(201);
    expect(JSON.stringify(ok.body)).not.toMatch(/password|hash/i);
    expect((await call('post', '/admin/users', admin, body)).status).toBe(409);
    const weak = await call('post', '/admin/users', admin, {
      ...body,
      email: 'khac@itdesk.test',
      password: 'yeu',
    });
    expect(weak.status).toBe(400);
    const dep = await call('post', '/admin/users', admin, {
      ...body,
      email: 'khac@itdesk.test',
      departmentId: 999,
    });
    expect(dep.body.error.code).toBe('INVALID_DEPARTMENT');
    const login = await call('post', '/auth/login', null, {
      email: 'moi@itdesk.test',
      password: body.password,
    });
    expect(login.status).toBe(200);
  });

  it('đổi vai trò được ghi audit; admin không tự hạ quyền; kiểm tra các lỗi', async () => {
    const list = await call('get', '/admin/users?q=employee1@', admin);
    const id = list.body.data[0].id;
    const res = await call('patch', `/admin/users/${id}`, admin, { role: 'agent' });
    expect(res.body.data.role).toBe('agent');
    const logs = await call('get', '/admin/audit-logs?action=role_changed', admin);
    expect(logs.body.data[0]).toMatchObject({
      action: 'role_changed',
      metadata: { from: 'employee', to: 'agent' },
    });
    expect(logs.body.data[0].actor.fullName).toBe('Quản trị viên Lab');

    const me = (await call('get', '/auth/me', admin)).body.data;
    expect((await call('patch', `/admin/users/${me.id}`, admin, { role: 'employee' })).status).toBe(
      409,
    );
    expect((await call('patch', `/admin/users/${me.id}`, admin, { isActive: false })).status).toBe(
      409,
    );
    expect((await call('patch', `/admin/users/${id}`, admin, {})).status).toBe(400);
    expect((await call('patch', '/admin/users/99999', admin, { role: 'agent' })).status).toBe(404);
    expect((await call('post', `/admin/users/${id}/unlock`, admin)).status).toBe(409); // không bị khóa
  });
});

describe('Phòng ban, danh mục, audit log', () => {
  it('tạo và liệt kê; trùng tên 409', async () => {
    expect((await call('post', '/admin/departments', admin, { name: 'Pháp chế' })).status).toBe(
      201,
    );
    expect((await call('post', '/admin/departments', admin, { name: 'Pháp chế' })).status).toBe(
      409,
    );
    const deps = await call('get', '/admin/departments', admin);
    expect(deps.body.data.find((d) => d.name === 'IT').userCount).toBeGreaterThan(0);
    expect((await call('post', '/admin/categories', admin, { name: 'Bảo mật' })).status).toBe(201);
    expect((await call('post', '/admin/categories', admin, { name: 'Bảo mật' })).status).toBe(409);
    expect((await call('get', '/admin/categories', admin)).body.data[0]).toHaveProperty(
      'ticketCount',
    );
    expect(
      (await call('get', '/categories', nv1)).body.data.some((c) => c.name === 'Bảo mật'),
    ).toBe(true);
  });

  it('audit-logs lọc theo thời gian và kiểm tra khoảng thời gian', async () => {
    const future = encodeURIComponent(new Date(Date.now() + 86400000).toISOString());
    expect((await call('get', `/admin/audit-logs?from=${future}`, admin)).body.data).toHaveLength(
      0,
    );
    expect((await call('get', '/admin/audit-logs?from=khong-phai-ngay', admin)).status).toBe(400);
    expect(
      (await call('get', `/admin/audit-logs?from=${future}&to=2020-01-01T00:00:00Z`, admin)).status,
    ).toBe(400);
    expect((await call('get', '/admin/audit-logs', admin)).body.meta.total).toBeGreaterThan(0);
  });
});

describe('Hạ tầng', () => {
  it('health công khai; đường dẫn lạ 404 dạng JSON; JSON hỏng 400', async () => {
    expect((await call('get', '/health')).body.data).toMatchObject({ status: 'ok', db: 'up' });
    const nf = await call('get', '/khong-ton-tai', admin);
    expect(nf.status).toBe(404);
    expect(nf.body.error.code).toBe('NOT_FOUND');
    const bad = await call('post', '/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"email":');
    expect(bad.status).toBe(400);
  });

  it('SECURITY_HEADERS=full: có header bảo mật, không lộ X-Powered-By', async () => {
    const res = await call('get', '/health');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['content-security-policy']).toContain("default-src 'none'");
    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['x-request-id']).toBeTruthy();
  });
});
