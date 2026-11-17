import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { config } from '../config/index.js';
import { query } from '../db/pool.js';
import { AppError, badRequest, conflict, notFound } from '../utils/errors.js';
import { audit } from './auditService.js';
import { getTicket } from './ticketService.js';

// Đuôi tệp hợp lệ cho từng MIME; tên lưu trên đĩa luôn là UUID + đuôi chuẩn
const EXT_BY_MIME = {
  'image/png': ['.png'],
  'image/jpeg': ['.jpg', '.jpeg'],
  'application/pdf': ['.pdf'],
  'text/plain': ['.txt', '.log'],
};
const MAGIC = {
  'image/png': (b) => b.subarray(0, 4).toString('hex') === '89504e47',
  'image/jpeg': (b) => b.subarray(0, 3).toString('hex') === 'ffd8ff',
  'application/pdf': (b) => b.subarray(0, 5).toString() === '%PDF-',
  'text/plain': (b) => !b.includes(0), // không chứa byte NUL
};
// Tệp văn bản chứa thẻ mã thực thi (PHP, script, JSP/ASP, shebang) bị từ chối: lớp phòng thủ chiều sâu cho
// trường hợp WAF không thấy được nội dung tệp (ca A-UPL2). Chỉ quét phần đầu tệp (HEAD_BYTES).
const EXECUTABLE_MARKERS = /<\?php|<\?=|<script[\s>]|<%|^#!\s*\//im;
const HEAD_BYTES = 8192;

/** Trả null nếu nội dung hợp lệ, ngược lại trả lý do từ chối. */
function inspectContent(mime, head) {
  if (!MAGIC[mime](head)) return 'content_mismatch';
  if (mime === 'text/plain' && EXECUTABLE_MARKERS.test(head.toString('utf8'))) return 'executable_content';
  return null;
}

fs.mkdirSync(config.upload.dir, { recursive: true });

/** Sự kiện mới `upload_rejected` cho Detect (không đổi các sự kiện cũ). audit() tự nuốt lỗi ghi log. */
export function auditRejected(req, reason, extra = {}) {
  return audit(req, 'upload_rejected', {
    entityType: 'ticket',
    entityId: req.params?.id,
    metadata: { reason, ...extra },
  });
}

export const upload = multer({
  storage: multer.diskStorage({
    destination: config.upload.dir,
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      cb(null, `${crypto.randomUUID()}${EXT_BY_MIME[file.mimetype]?.includes(ext) ? ext : ''}`);
    },
  }),
  limits: { fileSize: config.upload.maxBytes, files: 1 },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const ok =
      config.upload.allowedTypes.includes(file.mimetype) &&
      EXT_BY_MIME[file.mimetype]?.includes(ext);
    if (!ok) auditRejected(req, 'type_or_extension', { mime: file.mimetype, ext });
    cb(ok ? null : new AppError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Loại tệp không được phép.'), ok);
  },
}).single('file');

const toAttachment = (r) => ({
  id: r.id,
  ticketId: r.ticket_id,
  fileName: r.original_name,
  mimeType: r.mime_type,
  size: r.size_bytes,
  uploadedBy: { id: r.uploader_id, fullName: r.uploader_name },
  createdAt: r.created_at,
});

const SELECT = `
  SELECT a.*, u.full_name AS uploader_name
  FROM attachments a JOIN users u ON u.id = a.uploader_id`;

export async function listForTicket(ticketId) {
  const { rows } = await query(`${SELECT} WHERE a.ticket_id = $1 ORDER BY a.id`, [ticketId]);
  return rows.map(toAttachment);
}

const removeFile = (file) => fs.promises.unlink(file.path).catch(() => {});

/** Kiểm tra quyền xem ticket TRƯỚC khi nhận tệp (gắn vào route trước multer). */
export async function assertCanAttach(req, ticketId) {
  const t = await getTicket(req.user, ticketId);
  if (t.status === 'closed') throw conflict('Ticket đã đóng, không thể đính kèm tệp.');
  const { rows } = await query('SELECT count(*)::int AS n FROM attachments WHERE ticket_id = $1', [
    ticketId,
  ]);
  if (rows[0].n >= config.upload.maxPerTicket)
    throw conflict(`Mỗi ticket tối đa ${config.upload.maxPerTicket} tệp đính kèm.`);
}

export async function saveAttachment(req, ticketId) {
  const file = req.file;
  if (!file)
    throw badRequest('Thiếu tệp đính kèm.', 'VALIDATION_ERROR', [
      { field: 'file', message: 'Trường này là bắt buộc.' },
    ]);
  try {
    // Kiểm tra nội dung thật (magic bytes), không tin MIME do client khai báo
    const head = Buffer.alloc(HEAD_BYTES);
    const fd = await fs.promises.open(file.path, 'r');
    const { bytesRead } = await fd.read(head, 0, HEAD_BYTES, 0);
    await fd.close();
    const reason = inspectContent(file.mimetype, head.subarray(0, bytesRead));
    if (reason) {
      await auditRejected(req, reason, { mime: file.mimetype, size: file.size });
      throw new AppError(
        415,
        'UNSUPPORTED_MEDIA_TYPE',
        reason === 'executable_content'
          ? 'Nội dung tệp chứa mã thực thi nên bị từ chối.'
          : 'Nội dung tệp không khớp với loại tệp khai báo.',
      );
    }
    const { rows } = await query(
      `INSERT INTO attachments (ticket_id, uploader_id, original_name, stored_name, mime_type, size_bytes)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
      [
        ticketId,
        req.user.id,
        path.basename(file.originalname).slice(0, 255),
        file.filename,
        file.mimetype,
        file.size,
      ],
    );
    await audit(req, 'attachment_uploaded', {
      entityType: 'ticket',
      entityId: ticketId,
      metadata: { attachmentId: rows[0].id, size: file.size, mime: file.mimetype },
    });
    return toAttachment((await query(`${SELECT} WHERE a.id = $1`, [rows[0].id])).rows[0]);
  } catch (err) {
    await removeFile(file);
    throw err;
  }
}

/** Trả thông tin và đường dẫn tệp; chỉ khi người dùng có quyền xem ticket chứa tệp. */
export async function getDownload(req, id) {
  const { rows } = await query('SELECT * FROM attachments WHERE id = $1', [id]);
  const a = rows[0];
  if (!a) throw notFound('Không tìm thấy tệp.');
  const t = await getTicket(req.user, a.ticket_id); // 404 nếu ngoài phạm vi
  const full = path.join(config.upload.dir, path.basename(a.stored_name));
  if (!fs.existsSync(full)) throw notFound('Không tìm thấy tệp.');
  await audit(req, 'attachment_downloaded', {
    entityType: 'attachment',
    entityId: id,
    metadata: { ticketId: a.ticket_id, confidential: t.is_confidential },
  });
  return { path: full, name: a.original_name, mime: a.mime_type };
}
