import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { adminPool as pool, closeAll } from './pool.js';
import { ensureRoles } from './roles.js';

const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../migrations');

/** Chạy các file .sql chưa áp dụng, theo thứ tự tên file. */
export async function migrate({ silent = false } = {}) {
  await pool.query(
    'CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT now())',
  );
  const applied = await pool.query('SELECT name FROM schema_migrations');
  const done = new Set(applied.rows.map((r) => r.name));
  const files = (await fs.readdir(dir)).filter((f) => f.endsWith('.sql')).sort();
  for (const file of files) {
    if (done.has(file)) continue;
    const sql = await fs.readFile(path.join(dir, file), 'utf8');
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(sql);
      await client.query('INSERT INTO schema_migrations(name) VALUES ($1)', [file]);
      await client.query('COMMIT');
      if (!silent) console.log(`Đã áp dụng: ${file}`);
    } catch (err) {
      await client.query('ROLLBACK');
      throw new Error(`Migration ${file} lỗi: ${err.message}`);
    } finally {
      client.release();
    }
  }
  // Sau migration: (tạo lại) vai trò quyền tối thiểu và cấp quyền cho các bảng hiện có (idempotent)
  await ensureRoles({ silent });
  if (!silent) console.log('Migration hoàn tất.');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  migrate()
    .catch((e) => {
      console.error(e.message);
      process.exitCode = 1;
    })
    .finally(() => closeAll());
}
