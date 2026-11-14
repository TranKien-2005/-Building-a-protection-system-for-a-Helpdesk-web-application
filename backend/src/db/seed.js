import bcrypt from 'bcrypt';
import { fileURLToPath } from 'node:url';
import { config } from '../config/index.js';
import { SLA_HOURS } from '../utils/validation.js';
import { pool } from './pool.js';

// Toàn bộ dữ liệu dưới đây là GIẢ, chỉ dùng trong lab.
const DEPARTMENTS = ['IT', 'Kế toán', 'Nhân sự', 'Kinh doanh'];
const CATEGORIES = [
  'Phần mềm',
  'Phần cứng',
  'Mạng và VPN',
  'Tài khoản và quyền',
  'Thiết bị ngoại vi',
  'Email',
];
// [email, họ tên, vai trò, phòng ban]
const USERS = [
  ['admin@itdesk.test', 'Quản trị viên Lab', 'admin', 'IT'],
  ['agent1@itdesk.test', 'Trần Thị Bình', 'agent', 'IT'],
  ['agent2@itdesk.test', 'Lê Quốc Cường', 'agent', 'IT'],
  ['agent3@itdesk.test', 'Phạm Minh Đức', 'agent', 'Kế toán'],
  ['nv1@itdesk.test', 'Nguyễn Văn An', 'employee', 'Kế toán'],
  ['nv2@itdesk.test', 'Hoàng Thị Em', 'employee', 'Nhân sự'],
  ['nv3@itdesk.test', 'Võ Thanh Giang', 'employee', 'Kinh doanh'],
  ['nv4@itdesk.test', 'Đặng Thu Hà', 'employee', 'Kế toán'],
  ['nv5@itdesk.test', 'Bùi Quang Huy', 'employee', 'IT'],
];
const TITLES = [
  [
    'Không in được máy in tầng 2',
    'Máy in báo kẹt giấy dù đã kiểm tra nhiều lần.',
    'Thiết bị ngoại vi',
  ],
  [
    'Quên mật khẩu hệ thống kế toán',
    'Cần đặt lại mật khẩu để quyết toán cuối tháng.',
    'Tài khoản và quyền',
  ],
  ['VPN ngắt kết nối liên tục', 'Kết nối VPN rớt sau 5-10 phút khi làm việc từ xa.', 'Mạng và VPN'],
  ['Cài đặt phần mềm văn phòng', 'Cần cài bộ Office cho máy mới nhận.', 'Phần mềm'],
  ['Laptop chạy rất chậm', 'Máy khởi động mất hơn 10 phút, quạt kêu to.', 'Phần cứng'],
  ['Không nhận được email từ đối tác', 'Email từ miền đối tác không về hộp thư đến.', 'Email'],
  [
    'Xin cấp quyền thư mục dùng chung',
    'Cần quyền ghi vào thư mục phòng Kinh doanh.',
    'Tài khoản và quyền',
  ],
  ['Màn hình bị nhấp nháy', 'Màn hình thứ hai nhấp nháy khi mở bảng tính lớn.', 'Phần cứng'],
  ['Wi-Fi yếu ở phòng họp', 'Tín hiệu chập chờn trong các buổi họp trực tuyến.', 'Mạng và VPN'],
  ['Lỗi khi xuất báo cáo PDF', 'Phần mềm báo lỗi khi xuất báo cáo tháng sang PDF.', 'Phần mềm'],
];
const STATUS_CYCLE = [
  'open',
  'open',
  'in_progress',
  'in_progress',
  'waiting',
  'resolved',
  'closed',
];
const PRIORITY_CYCLE = ['medium', 'low', 'high', 'medium', 'urgent', 'low', 'high'];

export async function seed({ reset = false, silent = false } = {}) {
  if (!config.seedPassword) throw new Error('Thiếu SEED_PASSWORD trong cấu hình.');
  const existing = await pool.query('SELECT count(*)::int AS n FROM users');
  if (existing.rows[0].n > 0 && !reset) {
    console.log('Dữ liệu đã tồn tại, bỏ qua (dùng "npm run seed -- --reset" để nạp lại).');
    return false;
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(
      `TRUNCATE password_reset_tokens, audit_logs, attachments, comments, tickets, users, categories, departments
       RESTART IDENTITY CASCADE`,
    );
    const dep = {};
    for (const name of DEPARTMENTS) {
      dep[name] = (
        await client.query('INSERT INTO departments (name) VALUES ($1) RETURNING id', [name])
      ).rows[0].id;
    }
    const cat = {};
    for (const name of CATEGORIES) {
      cat[name] = (
        await client.query('INSERT INTO categories (name) VALUES ($1) RETURNING id', [name])
      ).rows[0].id;
    }
    const hash = await bcrypt.hash(config.seedPassword, config.bcryptRounds);
    const uid = {};
    for (const [email, fullName, role, d] of USERS) {
      uid[email] = (
        await client.query(
          'INSERT INTO users (email, full_name, password_hash, role, department_id) VALUES ($1, $2, $3, $4, $5) RETURNING id',
          [email, fullName, hash, role, dep[d]],
        )
      ).rows[0].id;
    }

    const employees = USERS.filter((u) => u[2] === 'employee');
    const agents = USERS.filter((u) => u[2] === 'agent');
    for (let i = 0; i < 30; i++) {
      const [title, description, category] = TITLES[i % TITLES.length];
      const [reqEmail, , , reqDept] = employees[i % employees.length];
      const status = STATUS_CYCLE[i % STATUS_CYCLE.length];
      const priority = PRIORITY_CYCLE[i % PRIORITY_CYCLE.length];
      const ageHours = (i * 11) % (14 * 24); // rải đều trong 14 ngày
      // Ticket chưa xử lý thì không có người được giao
      const assignee = status === 'open' && i % 4 ? null : uid[agents[i % agents.length][0]];
      const finished = status === 'resolved' || status === 'closed';
      const { rows } = await client.query(
        `INSERT INTO tickets (title, description, status, priority, category_id, requester_id, assignee_id,
                              department_id, is_confidential, sla_due_at, created_at, updated_at, resolved_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9,
                 now() - make_interval(hours => $10) + make_interval(hours => $11),
                 now() - make_interval(hours => $10), now() - make_interval(hours => $10),
                 CASE WHEN $12 THEN now() - make_interval(hours => $10) + interval '2 hours' END)
         RETURNING id`,
        [
          `${title} (#${i + 1})`,
          description,
          status,
          priority,
          cat[category],
          uid[reqEmail],
          assignee,
          dep[reqDept],
          i % 9 === 4,
          ageHours,
          SLA_HOURS[priority],
          finished,
        ],
      );
      await client.query(
        'INSERT INTO comments (ticket_id, author_id, body, is_internal) VALUES ($1, $2, $3, FALSE)',
        [rows[0].id, uid[reqEmail], 'Nhờ bộ phận hỗ trợ xử lý giúp, cảm ơn.'],
      );
      if (assignee) {
        await client.query(
          'INSERT INTO comments (ticket_id, author_id, body, is_internal) VALUES ($1, $2, $3, TRUE)',
          [rows[0].id, assignee, 'Ghi chú nội bộ: đã kiểm tra sơ bộ, cần theo dõi thêm.'],
        );
      }
    }
    await client.query('COMMIT');
    if (!silent)
      console.log(
        `Đã nạp dữ liệu giả: ${USERS.length} người dùng, 30 ticket. Mật khẩu mọi tài khoản = SEED_PASSWORD.`,
      );
    return true;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  seed({ reset: process.argv.includes('--reset') })
    .catch((e) => {
      console.error(e.message);
      process.exitCode = 1;
    })
    .finally(() => pool.end());
}
