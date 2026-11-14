import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import { call, closeDb, loginAs, newTicket, query, resetDb } from './helpers.js';

let nv1, nv2, agent1, agent2, agent3, admin;
const idOf = async (email) =>
  (await query('SELECT id FROM users WHERE email = $1', [email])).rows[0].id;
const slaHours = (t) => Math.round((new Date(t.dueAt) - new Date(t.createdAt)) / 3.6e6);

beforeAll(async () => {
  await resetDb();
  [nv1, nv2, agent1, agent2, agent3, admin] = await Promise.all(
    ['employee1', 'employee2', 'agent1', 'agent2', 'agent3', 'admin'].map((n) =>
      loginAs(`${n}@itdesk.local`),
    ),
  );
});
afterAll(closeDb);

describe('Tạo và đọc ticket', () => {
  it('mã tăng dần, status open, SLA theo ưu tiên', async () => {
    const a = await newTicket(nv1, { priority: 'urgent' });
    const b = await newTicket(nv1, { priority: 'low' });
    expect(a.status).toBe(201);
    expect(a.body.data).toMatchObject({ status: 'open', priority: 'urgent', assignee: null });
    expect(a.body.data.code).toMatch(/^TCK-\d{4}$/);
    expect(Number(b.body.data.code.slice(4))).toBeGreaterThan(Number(a.body.data.code.slice(4)));
    expect(slaHours(a.body.data)).toBe(4);
    expect(slaHours(b.body.data)).toBe(72);
  });

  it('không cho client đặt requester/status/department qua body', async () => {
    const res = await newTicket(nv1, { requesterId: 1, status: 'closed', departmentId: 3 });
    expect(res.status).toBe(201);
    expect(res.body.data.status).toBe('open');
    expect(res.body.data.requester.fullName).toBe('Nguyễn Văn An');
  });

  it('dữ liệu sai trả 400', async () => {
    expect((await newTicket(nv1, { title: 'abc' })).status).toBe(400);
    expect((await newTicket(nv1, { priority: 'critical' })).status).toBe(400);
    expect((await newTicket(nv1, { categoryId: 9999 })).body.error.code).toBe('INVALID_CATEGORY');
  });

  it('id sai định dạng trả 400, không tồn tại trả 404', async () => {
    expect((await call('get', '/tickets/123', nv1)).status).toBe(400);
    expect((await call('get', '/tickets/00000000-0000-4000-8000-000000000000', nv1)).status).toBe(
      404,
    );
  });
});

describe('Phân quyền xem ticket', () => {
  it('nhân viên chỉ thấy ticket của mình; ticket người khác trả 404', async () => {
    const t = (await newTicket(nv1)).body.data;
    expect((await call('get', `/tickets/${t.id}`, nv1)).status).toBe(200);
    expect((await call('get', `/tickets/${t.id}`, nv2)).status).toBe(404);
    const list = await call('get', '/tickets?pageSize=100', nv2);
    expect(list.body.data.every((x) => x.requester.fullName === 'Hoàng Thị Em')).toBe(true);
  });

  it('agent thấy ticket chưa giao dù khác phòng ban; sau khi giao cho agent khác phòng thì không', async () => {
    const t = (await newTicket(nv2)).body.data; // phòng Nhân sự, chưa giao
    expect((await call('get', `/tickets/${t.id}`, agent1)).status).toBe(200);
    await call('patch', `/tickets/${t.id}`, agent1, {
      assigneeId: await idOf('agent1@itdesk.local'),
    });
    // seed xếp cả 3 agent vào IT; chuyển agent3 sang Kế toán để kiểm tra phạm vi theo phòng ban
    await query(
      "UPDATE users SET department_id = (SELECT id FROM departments WHERE name = 'Kế toán') WHERE email = 'agent3@itdesk.local'",
    );
    expect((await call('get', `/tickets/${t.id}`, agent3)).status).toBe(404);
  });

  it('ticket mật: chỉ người tạo, kỹ thuật viên được giao và admin', async () => {
    const t = (await newTicket(nv1, { isConfidential: true })).body.data;
    expect((await call('get', `/tickets/${t.id}`, nv1)).status).toBe(200);
    expect((await call('get', `/tickets/${t.id}`, admin)).status).toBe(200);
    expect((await call('get', `/tickets/${t.id}`, agent1)).status).toBe(404);
    expect((await call('get', `/tickets/${t.id}/comments`, agent1)).status).toBe(404);
    const inList = (await call('get', '/tickets?pageSize=100', agent1)).body.data.some(
      (x) => x.id === t.id,
    );
    expect(inList).toBe(false);

    await call('patch', `/tickets/${t.id}`, admin, {
      assigneeId: await idOf('agent1@itdesk.local'),
    });
    expect((await call('get', `/tickets/${t.id}`, agent1)).status).toBe(200);
    expect((await call('get', `/tickets/${t.id}`, agent2)).status).toBe(404);

    const logs = await query(
      "SELECT count(*)::int AS n FROM audit_logs WHERE action = 'confidential_ticket_viewed' AND entity_id = $1",
      [t.id],
    );
    expect(logs.rows[0].n).toBeGreaterThanOrEqual(3);
  });

  it('dashboard chỉ tính trong phạm vi người gọi', async () => {
    const mine = (await call('get', '/tickets?pageSize=1', nv2)).body.meta.total;
    const dash = await call('get', '/dashboard/summary', nv2);
    expect(dash.status).toBe(200);
    expect(dash.body.data.total).toBe(mine);
    expect(dash.body.data.last14Days).toHaveLength(14);
    expect(Object.keys(dash.body.data.byStatus)).toEqual([
      'open',
      'in_progress',
      'waiting',
      'resolved',
      'closed',
    ]);
    const all = (await call('get', '/dashboard/summary', admin)).body.data.total;
    expect(all).toBeGreaterThan(dash.body.data.total);
  });
});

describe('Cập nhật ticket', () => {
  it('nhân viên không được đổi ưu tiên hay người xử lý (403, có audit)', async () => {
    const t = (await newTicket(nv1)).body.data;
    expect((await call('patch', `/tickets/${t.id}`, nv1, { priority: 'urgent' })).status).toBe(403);
    expect((await call('patch', `/tickets/${t.id}`, nv1, { assigneeId: 1 })).status).toBe(403);
    await new Promise((r) => setTimeout(r, 100)); // audit 403 ghi bất đồng bộ
    const n = await query(
      "SELECT count(*)::int AS n FROM audit_logs WHERE action = 'forbidden_access'",
    );
    expect(n.rows[0].n).toBeGreaterThan(0);
  });

  it('agent nhận việc nhưng không giao cho người khác; admin giao được cho agent/admin', async () => {
    const t = (await newTicket(nv1)).body.data;
    const other = await idOf('agent2@itdesk.local');
    expect((await call('patch', `/tickets/${t.id}`, agent1, { assigneeId: other })).status).toBe(
      403,
    );
    const take = await call('patch', `/tickets/${t.id}`, agent1, {
      assigneeId: await idOf('agent1@itdesk.local'),
    });
    expect(take.status).toBe(200);
    expect(take.body.data.assignee.fullName).toBe('Trần Thị Bình');
    expect((await call('patch', `/tickets/${t.id}`, admin, { assigneeId: other })).status).toBe(
      200,
    );
    const bad = await call('patch', `/tickets/${t.id}`, admin, {
      assigneeId: await idOf('employee1@itdesk.local'),
    });
    expect(bad.body.error.code).toBe('INVALID_ASSIGNEE');
  });

  it('chuyển trạng thái hợp lệ ghi resolved_at; chuyển sai trả 409', async () => {
    const t = (await newTicket(nv1)).body.data;
    const patch = (token, body) => call('patch', `/tickets/${t.id}`, token, body);
    expect((await patch(agent1, { status: 'resolved' })).status).toBe(409);
    expect((await patch(agent1, { status: 'in_progress' })).status).toBe(200);
    expect((await patch(agent1, { status: 'waiting' })).status).toBe(200);
    expect((await patch(agent1, { status: 'resolved' })).body.data.resolvedAt).toBeTruthy();
    const reopen = await patch(nv1, { status: 'in_progress' });
    expect(reopen.status).toBe(200);
    expect(reopen.body.data.resolvedAt).toBeNull();
    await patch(agent1, { status: 'resolved' });
    expect((await patch(nv1, { status: 'closed' })).status).toBe(200);
    expect((await patch(admin, { priority: 'low' })).status).toBe(409); // đã đóng
    const log = await query(
      "SELECT count(*)::int AS n FROM audit_logs WHERE action = 'ticket_status_changed' AND entity_id = $1",
      [t.id],
    );
    expect(log.rows[0].n).toBe(6);
  });

  it('đổi ưu tiên tính lại SLA; body rỗng trả 400', async () => {
    const t = (await newTicket(nv1, { priority: 'low' })).body.data;
    const res = await call('patch', `/tickets/${t.id}`, agent1, { priority: 'urgent' });
    expect(slaHours(res.body.data)).toBe(4);
    expect((await call('patch', `/tickets/${t.id}`, agent1, {})).status).toBe(400);
  });
});

describe('Tìm kiếm, lọc, sắp xếp', () => {
  it('lọc theo trạng thái, ưu tiên, q và phân trang; danh sách không trả description', async () => {
    await newTicket(nv1, { title: 'Sự cố độc nhất xyzzy', priority: 'high' });
    const res = await call('get', '/tickets?q=xyzzy&priority=high&status=open', admin);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.meta).toMatchObject({ page: 1, pageSize: 20, total: 1 });
    expect(res.body.data[0]).not.toHaveProperty('description');
  });

  it('sort=priority xếp theo mức độ, không theo bảng chữ cái', async () => {
    const res = await call('get', '/tickets?sort=priority&order=desc&pageSize=100', admin);
    const rank = { low: 0, medium: 1, high: 2, urgent: 3 };
    const ranks = res.body.data.map((t) => rank[t.priority]);
    expect(ranks).toEqual([...ranks].sort((a, b) => b - a));
  });

  it('giá trị ngoài danh sách trắng trả 400', async () => {
    expect((await call('get', '/tickets?sort=password', admin)).status).toBe(400);
    expect((await call('get', '/tickets?order=asc;DROP', admin)).status).toBe(400);
    expect((await call('get', '/tickets?pageSize=1000', admin)).status).toBe(400);
  });

  it('chuỗi giống SQL injection trong q chỉ là văn bản tìm kiếm', async () => {
    const res = await call(
      'get',
      `/tickets?q=${encodeURIComponent("'; DROP TABLE tickets; --")}`,
      admin,
    );
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(0);
    expect((await query('SELECT count(*)::int AS n FROM tickets')).rows[0].n).toBeGreaterThan(0);
  });

  it('mine=true và assigneeId=none', async () => {
    const mine = await call('get', '/tickets?mine=true&pageSize=100', nv1);
    expect(mine.body.data.length).toBeGreaterThan(0);
    const none = await call('get', '/tickets?assigneeId=none&pageSize=100', admin);
    expect(none.body.data.every((t) => t.assignee === null)).toBe(true);
  });
});

describe('Bình luận', () => {
  it('bình luận nội bộ: nhân viên không tạo, không thấy, không đếm', async () => {
    const t = (await newTicket(nv1)).body.data;
    expect(
      (await call('post', `/tickets/${t.id}/comments`, nv1, { body: 'Em đã thử khởi động lại.' }))
        .status,
    ).toBe(201);
    expect(
      (await call('post', `/tickets/${t.id}/comments`, nv1, { body: 'x', isInternal: true }))
        .status,
    ).toBe(403);
    const internal = await call('post', `/tickets/${t.id}/comments`, agent1, {
      body: 'Cần thay trục kéo giấy.',
      isInternal: true,
    });
    expect(internal.status).toBe(201);
    expect(internal.body.data.author.role).toBe('agent');

    const asEmployee = await call('get', `/tickets/${t.id}/comments`, nv1);
    expect(asEmployee.body.data).toHaveLength(1);
    expect(asEmployee.body.data.some((c) => c.isInternal)).toBe(false);
    const asAgent = await call('get', `/tickets/${t.id}/comments`, agent1);
    expect(asAgent.body.data).toHaveLength(2);
    expect(asAgent.body.meta.total).toBe(2);
    expect((await call('get', `/tickets/${t.id}`, nv1)).body.data.commentCount).toBe(1);
  });

  it('người ngoài phạm vi 404; body rỗng 400; ticket đóng 409', async () => {
    const t = (await newTicket(nv1)).body.data;
    expect(
      (await call('post', `/tickets/${t.id}/comments`, nv2, { body: 'xin chào' })).status,
    ).toBe(404);
    expect((await call('post', `/tickets/${t.id}/comments`, nv1, { body: '' })).status).toBe(400);
    await call('patch', `/tickets/${t.id}`, nv1, { status: 'closed' });
    expect((await call('post', `/tickets/${t.id}/comments`, nv1, { body: 'thêm' })).status).toBe(
      409,
    );
  });
});
