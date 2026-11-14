import fs from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import request from 'supertest';
import { config } from '../src/config/index.js';
import { app, call, closeDb, loginAs, newTicket, query, resetDb } from './helpers.js';

const PNG = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.alloc(64)]);
let nv1, nv2, agent1, ticket;

const upload = (token, id, buf, filename, contentType) =>
  request(app)
    .post(`/api/tickets/${id}/attachments`)
    .set('Authorization', `Bearer ${token}`)
    .attach('file', buf, { filename, contentType });

const binary = (res, cb) => {
  const chunks = [];
  res.on('data', (c) => chunks.push(c));
  res.on('end', () => cb(null, Buffer.concat(chunks)));
};

beforeAll(async () => {
  await resetDb();
  [nv1, nv2, agent1] = await Promise.all(
    ['employee1', 'employee2', 'agent1'].map((n) => loginAs(`${n}@itdesk.local`)),
  );
  ticket = (await newTicket(nv1)).body.data;
});
afterAll(async () => {
  fs.rmSync(config.upload.dir, { recursive: true, force: true });
  await closeDb();
});

describe('Tệp đính kèm', () => {
  let att;

  it('tải lên hợp lệ; lưu bằng tên ngẫu nhiên', async () => {
    const res = await upload(nv1, ticket.id, PNG, 'anh-loi.png', 'image/png');
    expect(res.status).toBe(201);
    att = res.body.data;
    expect(att).toMatchObject({ fileName: 'anh-loi.png', mimeType: 'image/png' });
    const { rows } = await query('SELECT stored_name FROM attachments WHERE id = $1', [att.id]);
    expect(rows[0].stored_name).not.toContain('anh-loi');
    expect(fs.existsSync(`${config.upload.dir}/${rows[0].stored_name}`)).toBe(true);
  });

  it('chủ ticket và agent tải về được; nội dung nguyên vẹn, có nosniff', async () => {
    const res = await call('get', `/attachments/${att.id}/download`, nv1).buffer().parse(binary);
    expect(res.status).toBe(200);
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['content-disposition']).toMatch(/attachment/);
    expect(Buffer.compare(res.body, PNG)).toBe(0);
    expect((await call('get', `/attachments/${att.id}/download`, agent1)).status).toBe(200);
  });

  it('người ngoài phạm vi không tải xuống (404) hay tải lên (404); chưa đăng nhập 401', async () => {
    expect((await call('get', `/attachments/${att.id}/download`, nv2)).status).toBe(404);
    expect((await upload(nv2, ticket.id, PNG, 'x.png', 'image/png')).status).toBe(404);
    expect((await call('get', `/attachments/${att.id}/download`)).status).toBe(401);
  });

  it('từ chối loại tệp không cho phép, nội dung giả mạo, quá dung lượng, thiếu tệp', async () => {
    const exe = await upload(
      nv1,
      ticket.id,
      Buffer.from('MZ...'),
      'virus.exe',
      'application/octet-stream',
    );
    expect(exe.status).toBe(415);
    const html = await upload(
      nv1,
      ticket.id,
      Buffer.from('<script>alert(1)</script>'),
      'a.html',
      'text/html',
    );
    expect(html.status).toBe(415);
    const fake = await upload(
      nv1,
      ticket.id,
      Buffer.from('<?php echo 1; ?>'),
      'shell.png',
      'image/png',
    );
    expect(fake.status).toBe(415);
    const big = await upload(
      nv1,
      ticket.id,
      Buffer.alloc(config.upload.maxBytes + 10, 0x61),
      'lon.txt',
      'text/plain',
    );
    expect(big.status).toBe(413);
    expect((await call('post', `/tickets/${ticket.id}/attachments`, nv1)).status).toBe(400);

    const { rows } = await query(
      'SELECT count(*)::int AS n FROM attachments WHERE ticket_id = $1',
      [ticket.id],
    );
    expect(rows[0].n).toBe(1); // không có tệp bị từ chối nào được lưu
    expect(fs.readdirSync(config.upload.dir).filter((f) => !f.startsWith('seed-'))).toHaveLength(1); // và không để lại rác trên đĩa
  });

  it('ghi audit khi tải lên và tải về', async () => {
    const { rows } = await query("SELECT action FROM audit_logs WHERE action LIKE 'attachment_%'");
    expect(rows.map((r) => r.action)).toEqual(
      expect.arrayContaining(['attachment_uploaded', 'attachment_downloaded']),
    );
  });
});
