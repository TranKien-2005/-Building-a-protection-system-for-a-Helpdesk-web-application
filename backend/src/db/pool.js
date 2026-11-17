import pg from 'pg';
import { config } from '../config/index.js';

// Kết nối của ứng dụng: ở lab chạy bằng vai trò quyền tối thiểu (itdesk_app), không phải superuser.
export const pool = new pg.Pool({ connectionString: config.databaseUrl, max: 10 });

// Kết nối đặc quyền chỉ cho migrate/seed/tạo vai trò. Không có MIGRATE_DATABASE_URL thì dùng chung pool.
export const adminPool =
  config.migrateDatabaseUrl && config.migrateDatabaseUrl !== config.databaseUrl
    ? new pg.Pool({ connectionString: config.migrateDatabaseUrl, max: 2 })
    : pool;

export const closeAll = () => Promise.all([pool.end(), adminPool === pool ? null : adminPool.end()]);

// Mọi truy vấn phải truyền tham số qua mảng params ($1, $2...)
export const query = (text, params = []) => pool.query(text, params);

/** Chạy fn trong một transaction; tự rollback khi có lỗi. */
export async function withTransaction(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}
