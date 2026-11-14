import pg from 'pg';
import { config } from '../config/index.js';

export const pool = new pg.Pool({ connectionString: config.databaseUrl, max: 10 });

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
