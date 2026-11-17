import bcrypt from 'bcrypt';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { config } from '../config/index.js';
import { SLA_HOURS } from '../utils/validation.js';
import { adminPool as pool, closeAll } from './pool.js';

// Toàn bộ dữ liệu dưới đây là GIẢ và CỐ ĐỊNH (không dùng số ngẫu nhiên): chạy lại cho kết quả giống nhau.
// Chỉ dùng trong lab.
const DEPARTMENTS = ['IT', 'Nhân sự', 'Kế toán', 'Kinh doanh'];
const CATEGORIES = ['Phần cứng', 'Phần mềm', 'Mạng', 'Tài khoản & quyền truy cập', 'Email', 'Khác'];

// [email, họ tên, vai trò, phòng ban]
const USERS = [
  ['admin@itdesk.local', 'Quản trị viên Lab', 'admin', 'IT'],
  ['agent1@itdesk.local', 'Trần Thị Bình', 'agent', 'IT'],
  ['agent2@itdesk.local', 'Lê Quốc Cường', 'agent', 'IT'],
  ['agent3@itdesk.local', 'Phạm Minh Đức', 'agent', 'IT'],
  ['employee1@itdesk.local', 'Nguyễn Văn An', 'employee', 'Kế toán'],
  ['employee2@itdesk.local', 'Hoàng Thị Em', 'employee', 'Nhân sự'],
  ['employee3@itdesk.local', 'Võ Thanh Giang', 'employee', 'Kinh doanh'],
  ['employee4@itdesk.local', 'Đặng Thu Hà', 'employee', 'Kế toán'],
  ['employee5@itdesk.local', 'Bùi Quang Huy', 'employee', 'IT'],
  ['employee6@itdesk.local', 'Lý Mỹ Linh', 'employee', 'Nhân sự'],
  ['employee7@itdesk.local', 'Ngô Đức Khoa', 'employee', 'Kinh doanh'],
  ['employee8@itdesk.local', 'Phan Thị Lan', 'employee', 'Kế toán'],
  ['employee9@itdesk.local', 'Đỗ Hoài Nam', 'employee', 'Kinh doanh'],
  ['employee10@itdesk.local', 'Trịnh Bảo Ngọc', 'employee', 'Nhân sự'],
];

// Mẫu ticket thường: phần tử thứ k thuộc danh mục k % 6 (xen kẽ nên danh mục phân bố đều).
const TEMPLATES = [
  ['Laptop chạy rất chậm', 'Máy khởi động mất hơn 10 phút, quạt kêu to.'],
  ['Không cài được phần mềm kế toán', 'Trình cài đặt dừng ở 60% rồi báo lỗi quyền ghi.'],
  ['VPN ngắt kết nối liên tục', 'Kết nối VPN rớt sau 5-10 phút khi làm việc từ xa.'],
  ['Xin cấp quyền thư mục dùng chung', 'Cần quyền ghi vào thư mục của phòng để lưu báo cáo tuần.'],
  [
    'Không nhận được email từ đối tác',
    'Email từ miền đối tác không về hộp thư đến, cũng không nằm trong thư rác.',
  ],
  [
    'Đề nghị mượn máy chiếu cho buổi họp',
    'Cần máy chiếu và dây HDMI cho buổi họp khách hàng sáng thứ Sáu.',
  ],
  ['Máy in tầng 2 không in được', 'Máy in báo kẹt giấy dù đã kiểm tra nhiều lần.'],
  ['Lỗi khi xuất báo cáo PDF', 'Phần mềm báo lỗi khi xuất báo cáo tháng sang PDF.'],
  ['Wi-Fi yếu ở phòng họp', 'Tín hiệu chập chờn trong các buổi họp trực tuyến.'],
  ['Quên mật khẩu hệ thống nội bộ', 'Cần đặt lại mật khẩu để hoàn tất công việc cuối tháng.'],
  ['Hộp thư đầy dung lượng', 'Hộp thư báo đầy 100%, không nhận thêm thư mới.'],
  [
    'Cần thêm ổ cắm điện tại vị trí mới',
    'Vừa chuyển chỗ ngồi, chưa có ổ cắm cho màn hình thứ hai.',
  ],
  ['Màn hình bị nhấp nháy', 'Màn hình thứ hai nhấp nháy khi mở bảng tính lớn.'],
  [
    'Phần mềm họp trực tuyến không có tiếng',
    'Vào họp được nhưng không nghe được người khác, đã thử tai nghe khác.',
  ],
  [
    'Không truy cập được website nội bộ',
    'Trang quản lý khách hàng báo "không thể kết nối" từ sáng nay.',
  ],
  ['Tài khoản bị khóa sau khi nhập sai', 'Nhập sai mật khẩu vài lần và bị khóa, cần mở khóa gấp.'],
  ['Lịch họp không đồng bộ lên điện thoại', 'Lịch trên điện thoại chậm hơn máy tính nhiều giờ.'],
  ['Xin thêm dung lượng lưu trữ đám mây', 'Hết dung lượng thư mục cá nhân, cần tăng thêm 20 GB.'],
  ['Bàn phím gõ bị lặp ký tự', 'Một số phím nhập hai lần, ảnh hưởng soạn thảo.'],
  ['Cập nhật Office báo lỗi 0x80070005', 'Bản cập nhật tự động thất bại nhiều lần trong tuần.'],
  ['Mạng dây tầng 3 chập chờn', 'Cổng mạng tại bàn làm việc mất kết nối khoảng mỗi 15 phút.'],
  ['Xin quyền xem báo cáo doanh số', 'Cần quyền chỉ đọc báo cáo doanh số quý để lập kế hoạch.'],
  ['Email bị gắn nhãn thư rác nhầm', 'Thư từ khách hàng thường xuyên bị chuyển vào thư rác.'],
  ['Thay chuột và lót chuột', 'Chuột bị đơ con trỏ, xin đổi cái mới.'],
  ['Pin laptop chai nhanh', 'Pin chỉ dùng được khoảng 40 phút sau khi sạc đầy.'],
  ['Phần mềm thiết kế báo hết bản quyền', 'Mở phần mềm hiện thông báo giấy phép hết hạn.'],
  ['Không kết nối được máy chủ tệp', 'Ổ đĩa mạng Z: không gắn được sau khi khởi động lại.'],
  [
    'Đổi quyền truy cập khi chuyển phòng ban',
    'Vừa điều chuyển sang phòng mới, cần cập nhật nhóm quyền.',
  ],
  ['Chữ ký email hiển thị sai', 'Chữ ký tự động mất hình ảnh logo và sai số điện thoại.'],
  ['Đăng ký học an toàn thông tin', 'Muốn đăng ký lớp tập huấn nhận biết lừa đảo qua email.'],
  ['Ổ cứng báo lỗi SMART', 'Phần mềm kiểm tra cảnh báo ổ cứng sắp hỏng, cần sao lưu và thay.'],
  [
    'Trình duyệt tự đóng khi mở trang báo cáo',
    'Trình duyệt thoát đột ngột mỗi khi mở trang báo cáo lớn.',
  ],
  ['Điện thoại bàn VoIP không có chuông', 'Có cuộc gọi đến nhưng máy bàn không đổ chuông.'],
  [
    'Cấp tài khoản cho nhân viên thử việc',
    'Cần tài khoản và email cho 2 nhân viên bắt đầu thứ Hai tuần sau.',
  ],
  ['Danh sách phân phối email thiếu người', 'Nhóm email phòng chưa có hai thành viên mới.'],
  ['Cần hướng dẫn dùng ổ đĩa chia sẻ', 'Nhân viên mới chưa biết cách tải và chia sẻ tệp an toàn.'],
];

// Ticket bảo mật/nhân sự: mỗi ô [tiêu đề, mô tả, chỉ số nhân viên (1-10), chỉ số agent (0 = chưa giao)]
const CONFIDENTIAL = [
  [
    'Nghi ngờ lộ bảng lương qua email nhầm',
    'Bảng lương tháng trước có thể đã gửi nhầm cho người ngoài phòng. Cần kiểm tra và thu hồi.',
    2,
    1,
  ],
  [
    'Yêu cầu khóa tài khoản nhân viên nghỉ việc',
    'Nhân viên nghỉ việc từ hôm nay, đề nghị khóa mọi quyền truy cập và thu hồi thiết bị.',
    6,
    2,
  ],
  [
    'Báo cáo email lừa đảo mạo danh giám đốc',
    'Nhận email yêu cầu chuyển khoản gấp, nghi mạo danh. Chưa thực hiện, cần điều tra nguồn gốc.',
    4,
    3,
  ],
  [
    'Đề nghị kiểm tra truy cập hồ sơ nhân sự',
    'Phát hiện hồ sơ ứng viên bị mở bởi tài khoản không thuộc phòng Nhân sự.',
    10,
    0,
  ],
  [
    'Mất laptop có dữ liệu khách hàng',
    'Laptop để quên trên taxi, có lưu danh sách khách hàng. Cần khóa từ xa và đánh giá ảnh hưởng.',
    3,
    1,
  ],
  [
    'Khiếu nại về quyền riêng tư dữ liệu cá nhân',
    'Muốn biết ai đã xem hồ sơ cá nhân của mình trong tháng qua.',
    8,
    0,
  ],
];
const CONFIDENTIAL_AT = [3, 13, 23, 33, 43, 53]; // vị trí trong 60 ticket

const STATUSES = ['open', 'in_progress', 'waiting', 'resolved', 'closed'];
const PRIORITIES = ['low', 'medium', 'high', 'urgent'];

const REQ_COMMENTS = [
  'Nhờ bộ phận hỗ trợ xử lý giúp, cảm ơn.',
  'Sự cố vẫn còn, anh/chị kiểm tra lại giúp em nhé.',
  'Em đã thử khởi động lại như hướng dẫn nhưng chưa được.',
  'Sự cố ảnh hưởng đến công việc hôm nay, mong được ưu tiên.',
  'Đã ổn rồi ạ, cảm ơn anh/chị.',
  'Em bổ sung thêm ảnh chụp màn hình ở tệp đính kèm.',
];
const AGENT_COMMENTS = [
  'Đã tiếp nhận, chúng tôi sẽ kiểm tra trong ngày.',
  'Anh/chị vui lòng khởi động lại máy và báo lại kết quả.',
  'Đã áp dụng cấu hình mới, anh/chị thử lại giúp.',
  'Cần thêm thông tin: sự cố xảy ra từ lúc nào và có thông báo lỗi cụ thể không?',
  'Đang chờ nhà cung cấp phản hồi, sẽ cập nhật sớm.',
  'Đã xử lý xong, vui lòng xác nhận để đóng ticket.',
];
const INTERNAL_COMMENTS = [
  'Ghi chú nội bộ: đã kiểm tra sơ bộ, cần theo dõi thêm.',
  'Nội bộ: lỗi trùng với sự cố tuần trước, xem lại bản cập nhật gần nhất.',
  'Nội bộ: đã trao đổi với trưởng nhóm hạ tầng, chờ lịch bảo trì.',
  'Nội bộ: người dùng đã được nhắc về quy định bảo mật.',
];
const PATTERN = ['req', 'agent', 'internal', 'req', 'agent', 'internal'];

// ---- Tệp đính kèm mẫu (sinh bằng mã, không cần tệp ngoài) ----
function crc32(buf) {
  let c = ~0;
  for (const byte of buf) {
    c ^= byte;
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}
function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
/** PNG 160x100: nền chuyển màu và dải thanh, giống ảnh chụp màn hình giả. */
function samplePng([r, g, b]) {
  const w = 160;
  const h = 100;
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) {
    const row = y * (w * 3 + 1);
    for (let x = 0; x < w; x++) {
      const bar = y > 70 && y < 85 && x > 15 && x < 15 + ((x * 7) % 130) + 20;
      const o = row + 1 + x * 3;
      raw[o] = bar ? 255 : Math.min(255, r + y);
      raw[o + 1] = bar ? 255 : Math.min(255, g + (x >> 2));
      raw[o + 2] = bar ? 255 : b;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // 8 bit
  ihdr[9] = 2; // RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', zlib.deflateSync(raw)),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}
/** PDF 1 trang chỉ có chữ ASCII, đủ nhỏ để thử tải xuống. */
function samplePdf(title) {
  const stream = `BT /F1 18 Tf 72 720 Td (${title}) Tj 0 -28 Td /F1 12 Tf (Tai lieu mau cua ITDesk - du lieu gia, chi dung trong lab.) Tj ET`;
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let out = '%PDF-1.4\n';
  const offsets = [];
  objs.forEach((o, i) => {
    offsets.push(out.length);
    out += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets) out += `${String(off).padStart(10, '0')} 00000 n \n`;
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}
const SAMPLE_FILES = [
  // [chỉ số ticket, người tải (email), tên gốc, mime, nội dung]
  [
    0,
    'employee1@itdesk.local',
    'anh-chup-man-hinh.png',
    'image/png',
    () => samplePng([40, 80, 160]),
  ],
  [6, 'employee1@itdesk.local', 'loi-may-in.png', 'image/png', () => samplePng([160, 70, 60])],
  [
    7,
    'employee4@itdesk.local',
    'bao-cao-thang.pdf',
    'application/pdf',
    () => samplePdf('Bao cao thang'),
  ],
  [
    14,
    'employee6@itdesk.local',
    'huong-dan-vpn.pdf',
    'application/pdf',
    () => samplePdf('Huong dan VPN'),
  ],
  [
    20,
    'employee9@itdesk.local',
    'nhat-ky-loi.txt',
    'text/plain',
    () => Buffer.from('2026-11-10 08:15:02 ERROR ket noi that bai (du lieu gia)\n'),
  ],
];

const hoursAgo = (h) => new Date(Date.now() - h * 3600 * 1000);
/** Mốc thời gian sinh ra không được vượt quá hiện tại (ticket mới tạo gần đây). */
const notFuture = (d) => new Date(Math.min(d.getTime(), Date.now() - 60 * 1000));

/** Xóa tệp mẫu của lần seed trước (chỉ tệp có tiền tố seed-). */
function clearSampleFiles() {
  if (!fs.existsSync(config.upload.dir)) return;
  for (const f of fs.readdirSync(config.upload.dir)) {
    if (f.startsWith('seed-')) fs.rmSync(path.join(config.upload.dir, f), { force: true });
  }
}

export async function seed({ reset = false, silent = false } = {}) {
  if (!config.seedPassword) throw new Error('Thiếu SEED_PASSWORD trong cấu hình.');
  const existing = await pool.query('SELECT count(*)::int AS n FROM users');
  if (existing.rows[0].n > 0 && !reset) {
    console.log('Dữ liệu đã tồn tại, bỏ qua (dùng "npm run seed -- --reset" để nạp lại).');
    return false;
  }
  const client = await pool.connect();
  const written = [];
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
    const cat = CATEGORIES.map(() => null);
    for (const [i, name] of CATEGORIES.entries()) {
      cat[i] = (
        await client.query('INSERT INTO categories (name) VALUES ($1) RETURNING id', [name])
      ).rows[0].id;
    }
    const hash = await bcrypt.hash(config.seedPassword, config.bcryptRounds);
    const uid = {};
    const udep = {};
    for (const [i, [email, fullName, role, d]] of USERS.entries()) {
      uid[email] = (
        await client.query(
          `INSERT INTO users (email, full_name, password_hash, role, department_id, created_at)
           VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
          [email, fullName, hash, role, dep[d], hoursAgo(31 * 24 - i)],
        )
      ).rows[0].id;
      udep[email] = d;
    }
    const employees = USERS.filter((u) => u[2] === 'employee').map((u) => u[0]);
    const agents = USERS.filter((u) => u[2] === 'agent').map((u) => u[0]);

    const N = 60;
    const audits = []; // [actor, action, entityType, entityId, ip, metadata, at]
    const ticketIds = [];
    // Danh mục của ticket bảo mật/nhân sự (chỉ số trong CATEGORIES); ticket thường chọn danh mục ít nhất
    // để tổng số ticket mỗi danh mục xấp xỉ bằng nhau.
    const CONFIDENTIAL_CATEGORY = [3, 3, 4, 3, 0, 5];
    const catCount = CATEGORIES.map(() => 0);
    for (const c of CONFIDENTIAL_CATEGORY) catCount[c]++;
    const used = CATEGORIES.map(() => 0);
    const byCategory = CATEGORIES.map((_, c) => TEMPLATES.filter((_t, k) => k % 6 === c));
    const specs = [];
    let normalSeen = 0;
    let finishedSeen = 0;
    let openSeen = 0;
    for (let i = 0; i < N; i++) {
      const confIdx = CONFIDENTIAL_AT.indexOf(i);
      const isConf = confIdx >= 0;
      let title;
      let description;
      let categoryIdx;
      let requester;
      let assignee = null;
      if (isConf) {
        const [t, d, emp, ag] = CONFIDENTIAL[confIdx];
        [title, description] = [t, d];
        categoryIdx = CONFIDENTIAL_CATEGORY[confIdx];
        requester = employees[emp - 1];
        assignee = ag ? agents[ag - 1] : null;
      } else {
        categoryIdx = catCount.indexOf(Math.min(...catCount));
        catCount[categoryIdx]++;
        const pool_ = byCategory[categoryIdx];
        [title, description] = pool_[used[categoryIdx]++ % pool_.length];
        requester = employees[(normalSeen++ * 3 + 1) % employees.length];
      }
      const status = STATUSES[i % 5];
      const priority = PRIORITIES[(i + Math.floor(i / 20)) % 4]; // đủ tổ hợp trạng thái x ưu tiên
      const finished = status === 'resolved' || status === 'closed';
      const sla = SLA_HOURS[priority];
      // Ticket đã xong rải đều trong 30 ngày; ticket đang xử lý mới tạo gần đây, tuổi = 0.1x..1.3x SLA
      // nên chỉ khoảng 1/4 trong số đó đã quá hạn.
      const age = finished
        ? 30 * 24 - finishedSeen++ * 29 - ((i * 7) % 10)
        : sla * (0.1 + ((openSeen++ * 7) % 13) * 0.1);
      if (!isConf) {
        const wantsAssignee = status !== 'open' || i % 4 === 0;
        assignee = wantsAssignee ? agents[i % agents.length] : null;
      }
      specs.push({
        i,
        title,
        description,
        categoryIdx,
        requester,
        assignee,
        status,
        priority,
        finished,
        sla,
        age,
        isConf,
      });
    }
    specs.sort((x, y) => y.age - x.age); // cũ trước, để mã ticket tăng theo thời gian tạo

    for (const spec of specs) {
      const {
        i,
        title,
        description,
        requester,
        assignee,
        status,
        priority,
        finished,
        sla,
        age,
        isConf,
      } = spec;
      const category = cat[spec.categoryIdx];
      const created = hoursAgo(age);
      const slaDue = new Date(created.getTime() + sla * 3600 * 1000);
      // 0.4x..1.3x SLA: khoảng 30% ticket đã xong nhưng trễ hạn
      const took = sla * (0.4 + ((i * 13) % 10) * 0.1);
      const resolvedAt = finished
        ? notFuture(new Date(created.getTime() + took * 3600 * 1000))
        : null;
      const updated = finished
        ? resolvedAt
        : notFuture(new Date(created.getTime() + 2 * 3600 * 1000));
      const { rows } = await client.query(
        `INSERT INTO tickets (title, description, status, priority, category_id, requester_id, assignee_id,
                              department_id, is_confidential, sla_due_at, created_at, updated_at, resolved_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13) RETURNING id, code`,
        [
          title,
          description,
          status,
          priority,
          category,
          uid[requester],
          assignee ? uid[assignee] : null,
          dep[udep[requester]],
          isConf,
          slaDue,
          created,
          updated,
          resolvedAt,
        ],
      );
      const { id: ticketId, code } = rows[0];
      ticketIds.push(ticketId);
      audits.push([requester, 'ticket_created', 'ticket', ticketId, { code }, created]);
      if (assignee) {
        audits.push([
          assignee,
          'ticket_assigned',
          'ticket',
          ticketId,
          { code },
          new Date(created.getTime() + 30 * 60 * 1000),
        ]);
      }
      if (finished) {
        audits.push([
          assignee ?? agents[0],
          'ticket_status_changed',
          'ticket',
          ticketId,
          { code, to: status },
          resolvedAt,
        ]);
      }

      // 0-6 bình luận, phân đều theo (i*5+2) % 7
      const count = (i * 5 + 2) % 7;
      const commentAt = (j) => {
        const t = created.getTime() + (j + 1) * 3 * 3600 * 1000;
        return new Date(Math.min(t, Date.now() - (7 - j) * 60 * 1000));
      };
      for (let j = 0; j < count; j++) {
        let kind = PATTERN[j];
        if (!assignee && kind !== 'req') kind = 'req'; // chưa giao thì chỉ người yêu cầu bình luận
        const author = kind === 'req' ? requester : assignee;
        const pool_ =
          kind === 'req' ? REQ_COMMENTS : kind === 'agent' ? AGENT_COMMENTS : INTERNAL_COMMENTS;
        await client.query(
          `INSERT INTO comments (ticket_id, author_id, body, is_internal, created_at)
           VALUES ($1, $2, $3, $4, $5)`,
          [ticketId, uid[author], pool_[(i + j) % pool_.length], kind === 'internal', commentAt(j)],
        );
      }
      if (isConf) {
        audits.push([
          assignee ?? 'admin@itdesk.local',
          'confidential_ticket_viewed',
          'ticket',
          ticketId,
          { code },
          new Date(created.getTime() + 3600 * 1000),
        ]);
      }
    }

    // Tệp đính kèm mẫu: ghi vào UPLOAD_DIR với tên cố định tiền tố seed-
    fs.mkdirSync(config.upload.dir, { recursive: true });
    clearSampleFiles();
    for (const [n, [ti, uploader, original, mime, make]] of SAMPLE_FILES.entries()) {
      const buf = make();
      const stored = `seed-${n + 1}${path.extname(original)}`;
      const full = path.join(config.upload.dir, stored);
      fs.writeFileSync(full, buf);
      written.push(full);
      await client.query(
        `INSERT INTO attachments (ticket_id, uploader_id, original_name, stored_name, mime_type, size_bytes, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [ticketIds[ti], uid[uploader], original, stored, mime, buf.length, hoursAgo(24 * 20 - n)],
      );
      audits.push([
        uploader,
        'attachment_uploaded',
        'attachment',
        stored,
        { original },
        hoursAgo(24 * 20 - n),
      ]);
    }

    // Sự kiện đăng nhập và quản trị mẫu để trang Audit log có nội dung
    const allEmails = USERS.map((u) => u[0]);
    for (let k = 0; k < 24; k++) {
      audits.push([
        allEmails[(k * 5) % allEmails.length],
        'login_success',
        'user',
        null,
        {},
        hoursAgo(k * 29 + 3),
      ]);
    }
    for (let k = 0; k < 6; k++) {
      audits.push([
        null,
        'login_failed',
        'user',
        null,
        { email: 'employee3@itdesk.local' },
        hoursAgo(50 + k * 0.05),
      ]);
    }
    audits.push([
      'employee3@itdesk.local',
      'account_locked',
      'user',
      null,
      { reason: 'too_many_failed_logins' },
      hoursAgo(49.9),
    ]);
    audits.push([
      'admin@itdesk.local',
      'user_unlocked',
      'user',
      null,
      { target: 'employee3@itdesk.local' },
      hoursAgo(49),
    ]);
    audits.push([
      'admin@itdesk.local',
      'user_created',
      'user',
      null,
      { email: 'employee10@itdesk.local' },
      hoursAgo(31 * 24 - 13),
    ]);
    audits.push([
      'admin@itdesk.local',
      'role_changed',
      'user',
      null,
      { target: 'agent3@itdesk.local', from: 'employee', to: 'agent' },
      hoursAgo(120),
    ]);
    audits.push([
      'admin@itdesk.local',
      'category_created',
      'category',
      null,
      { name: 'Khác' },
      hoursAgo(31 * 24 - 20),
    ]);
    audits.push([
      'employee7@itdesk.local',
      'forbidden_access',
      'ticket',
      null,
      { path: '/api/admin/users' },
      hoursAgo(30),
    ]);
    audits.push([
      'employee9@itdesk.local',
      'attachment_downloaded',
      'attachment',
      '5',
      {},
      hoursAgo(12),
    ]);
    audits.push(['agent2@itdesk.local', 'password_changed', 'user', null, {}, hoursAgo(200)]);

    for (const [actor, action, entityType, entityId, metadata, rawAt] of audits) {
      const at = notFuture(rawAt);
      await client.query(
        `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, ip, user_agent, metadata, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [
          actor ? uid[actor] : null,
          action,
          entityType,
          entityId == null ? null : String(entityId),
          `172.18.0.${(actor ? uid[actor] : 99) + 1}`,
          'Mozilla/5.0 (seed)',
          metadata,
          at,
        ],
      );
    }
    await client.query('COMMIT');
    if (!silent)
      console.log(
        `Đã nạp dữ liệu giả: ${USERS.length} người dùng, ${N} ticket, ${SAMPLE_FILES.length} tệp đính kèm, ${audits.length} bản ghi audit. Mật khẩu mọi tài khoản = SEED_PASSWORD.`,
      );
    return true;
  } catch (err) {
    await client.query('ROLLBACK');
    for (const f of written) fs.rmSync(f, { force: true });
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
    .finally(() => closeAll());
}
