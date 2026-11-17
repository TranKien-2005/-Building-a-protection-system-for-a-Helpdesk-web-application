import { config } from '../config/index.js';
import { adminPool } from './pool.js';

// Quyền tối thiểu của ứng dụng theo CÂU LỆNH THỰC SỰ dùng trong src/ (rà ngày 16/11/2026): ứng dụng không bao giờ
// DELETE; audit_logs chỉ thêm và đọc (không sửa/xóa được log); không đụng tới schema_migrations.
// Bảng mới (migration sau này) mặc định KHÔNG có quyền cho đến khi được thêm vào đây (fail-closed).
export const APP_GRANTS = {
  users: 'SELECT, INSERT, UPDATE',
  departments: 'SELECT, INSERT',
  categories: 'SELECT, INSERT',
  tickets: 'SELECT, INSERT, UPDATE',
  comments: 'SELECT, INSERT',
  attachments: 'SELECT, INSERT',
  audit_logs: 'SELECT, INSERT',
  password_reset_tokens: 'SELECT, INSERT, UPDATE',
};

const ROLE_NAME = /^[a-z_][a-z0-9_]{0,62}$/;

/**
 * Tạo/cập nhật vai trò itdesk_app (DML tối thiểu) và itdesk_backup (chỉ đọc, cho pg_dump) rồi cấp quyền.
 * Idempotent; chạy bằng kết nối đặc quyền (bootstrap) mỗi lần migrate. Thu hồi quyền tạo đối tượng ở schema public
 * và quyền mặc định của PUBLIC. Trả về false nếu không cấu hình mật khẩu vai trò nào.
 */
export async function ensureRoles({ app = config.appDb, backup = config.backupDb, silent = false } = {}) {
  const roles = [
    app && { ...app, kind: 'app', limit: 20 },
    backup && { ...backup, kind: 'backup', limit: 5 },
  ].filter(Boolean);
  if (!roles.length) return false;
  for (const r of roles) if (!ROLE_NAME.test(r.user)) throw new Error(`Tên vai trò DB không hợp lệ: ${r.user}`);

  const c = await adminPool.connect();
  try {
    const id = (n) => c.escapeIdentifier(n);
    const lit = (v) => c.escapeLiteral(v);
    await c.query('BEGIN');
    const { d: db, u: bootstrap } = (await c.query('SELECT current_database() AS d, current_user AS u')).rows[0];
    if (roles.some((r) => r.user === bootstrap))
      throw new Error('Vai trò ứng dụng/sao lưu không được trùng vai trò bootstrap.');

    for (const r of roles) {
      const exists = (await c.query('SELECT 1 FROM pg_roles WHERE rolname = $1', [r.user])).rowCount > 0;
      await c.query(
        `${exists ? 'ALTER' : 'CREATE'} ROLE ${id(r.user)} LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION ` +
          `NOBYPASSRLS CONNECTION LIMIT ${r.limit} PASSWORD ${lit(r.password)}`,
      );
    }

    const names = roles.map((r) => id(r.user)).join(', ');
    await c.query(`REVOKE ALL ON DATABASE ${id(db)} FROM PUBLIC`);
    await c.query(`GRANT CONNECT ON DATABASE ${id(db)} TO ${names}`);
    await c.query('REVOKE ALL ON SCHEMA public FROM PUBLIC');
    await c.query(`GRANT USAGE ON SCHEMA public TO ${names}`);
    await c.query(`REVOKE ALL ON ALL TABLES IN SCHEMA public FROM ${names}`);
    await c.query(`REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM ${names}`);

    const existing = new Set(
      (await c.query("SELECT tablename FROM pg_tables WHERE schemaname = 'public'")).rows.map((r) => r.tablename),
    );
    const unlisted = [...existing].filter((t) => t !== 'schema_migrations' && !(t in APP_GRANTS));
    const appRole = roles.find((r) => r.kind === 'app');
    if (appRole) {
      for (const [table, privs] of Object.entries(APP_GRANTS))
        if (existing.has(table)) await c.query(`GRANT ${privs} ON ${id(table)} TO ${id(appRole.user)}`);
      await c.query(`GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO ${id(appRole.user)}`);
    }
    const backupRole = roles.find((r) => r.kind === 'backup');
    if (backupRole) {
      await c.query(`GRANT SELECT ON ALL TABLES IN SCHEMA public TO ${id(backupRole.user)}`);
      await c.query(`GRANT SELECT ON ALL SEQUENCES IN SCHEMA public TO ${id(backupRole.user)}`);
    }
    await c.query('COMMIT');
    if (!silent) {
      console.log(
        `Vai trò DB đã sẵn sàng: ${roles.map((r) => `${r.user} (${r.kind === 'app' ? 'DML tối thiểu' : 'chỉ đọc'})`).join(', ')}; ` +
          `vai trò bootstrap "${bootstrap}" chỉ dùng cho migrate/seed.`,
      );
      if (unlisted.length)
        console.warn(`Cảnh báo: bảng chưa có quyền cho ứng dụng (thêm vào APP_GRANTS nếu cần): ${unlisted.join(', ')}`);
    }
    return true;
  } catch (err) {
    await c.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    c.release();
  }
}

if (process.argv[1] && process.argv[1].endsWith('roles.js')) {
  ensureRoles()
    .then((ok) => ok || console.log('Không cấu hình APP_DB_PASSWORD/BACKUP_DB_PASSWORD: bỏ qua tạo vai trò.'))
    .catch((e) => {
      console.error(e.message);
      process.exitCode = 1;
    })
    .finally(() => adminPool.end());
}
