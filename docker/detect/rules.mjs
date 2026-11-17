// GĐ4 - DETECT: chuẩn hóa sự kiện từ log và bộ quy tắc cảnh báo R1-R7 (DE.CM-1, DE.CM-7, DE.AE-2, DE.AE-5).
// Không phụ thuộc thư viện ngoài, không đọc/ghi mạng: chỉ nhận sự kiện và trả về cảnh báo (kiểm thử được bằng `node --test`).
//
// Nguồn log:
//   - app  : /var/log/itdesk/app.log của container api (JSON, trường `event`). Mọi sự kiện audit ghi ở đây và ở bảng audit_logs;
//            riêng `rate_limited` theo IP (có `path`) CHỈ có ở log JSON.
//   - waf  : /var/log/modsecurity/audit/audit.json của container waf (mỗi dòng một giao dịch ModSecurity).

export const SEVERITY = { CRITICAL: 'NGHIÊM TRỌNG', HIGH: 'CAO', MEDIUM: 'TRUNG BÌNH' };

const int = (v, d) => {
  const n = Number.parseInt(v ?? '', 10);
  return Number.isNaN(n) ? d : n;
};

/** Ngưỡng mặc định; ghi đè bằng biến môi trường DETECT_* (xem docs/detect/README.md). */
export function loadConfig(env = process.env) {
  return {
    r1: { count: int(env.DETECT_R1_COUNT, 5), windowSec: int(env.DETECT_R1_WINDOW, 60) },
    r2: { count: int(env.DETECT_R2_COUNT, 5), windowSec: int(env.DETECT_R2_WINDOW, 300) },
    r4: { count: int(env.DETECT_R4_COUNT, 5), windowSec: int(env.DETECT_R4_WINDOW, 300) },
    r6: {
      badCurrentCount: int(env.DETECT_R6_BADPW_COUNT, 3),
      badCurrentWindowSec: int(env.DETECT_R6_BADPW_WINDOW, 300),
      rateLimitCount: int(env.DETECT_R6_RL_COUNT, 3),
      rateLimitWindowSec: int(env.DETECT_R6_RL_WINDOW, 60),
    },
    r7: { extCount: int(env.DETECT_R7_EXT_COUNT, 3), extWindowSec: int(env.DETECT_R7_EXT_WINDOW, 300) },
    lockSourceWindowSec: int(env.DETECT_LOCK_SOURCE_WINDOW, 600),
    cooldownSec: int(env.DETECT_COOLDOWN, 120),
  };
}

export const RULES = {
  R1: { name: 'WAF chặn nhiều yêu cầu từ cùng một IP', nist: ['DE.CM-1', 'DE.AE-2'] },
  R2: { name: 'Dò mật khẩu đăng nhập', nist: ['DE.CM-1', 'DE.AE-2'] },
  R3: { name: 'Tài khoản bị khóa', nist: ['DE.AE-2', 'DE.AE-5'] },
  R4: { name: 'Nhiều lần bị từ chối quyền (403)', nist: ['DE.CM-7'] },
  R5: { name: 'Đổi vai trò người dùng', nist: ['DE.CM-7', 'DE.AE-5'] },
  R6: { name: 'Lạm dụng đổi/quên mật khẩu hoặc vượt giới hạn tần suất', nist: ['DE.AE-2'] },
  R7: { name: 'Tải lên tệp bị từ chối', nist: ['DE.CM-7', 'DE.AE-2'] },
};

// ---------------------------------------------------------------- chuẩn hóa sự kiện

const APP_EVENTS = new Set([
  'login_failed', 'account_locked', 'forbidden_access', 'role_changed', 'upload_rejected',
  'rate_limited', 'login_success', 'token_revoked', 'confidential_ticket_viewed', 'password_changed',
]);

/** Một dòng log JSON của ứng dụng -> sự kiện chuẩn hóa, hoặc null nếu không quan tâm. */
export function parseAppLine(line) {
  let o;
  try { o = JSON.parse(line); } catch { return null; }
  if (!o || !APP_EVENTS.has(o.event)) return null;
  return {
    src: 'app',
    type: o.event,
    time: Date.parse(o.time) || Date.now(),
    ip: o.ip ?? null,
    userId: o.user_id ?? o.entity_id ?? null,
    email: typeof o.email === 'string' ? o.email : null,
    reason: o.reason ?? null,
    scope: o.scope ?? null,
    path: o.path ?? null,
    from: o.from ?? null,
    to: o.to ?? null,
    targetId: o.entity_id ?? null,
    method: o.method ?? null,
  };
}

const NOISE_RULES = /^(949|959|980)/; // luật tổng hợp/ra quyết định của CRS, không phải luật phát hiện

/** Một dòng audit JSON của ModSecurity -> sự kiện `waf_block` nếu yêu cầu bị chặn. Không bao giờ sao chép header (có Authorization). */
export function parseWafLine(line) {
  let o;
  try { o = JSON.parse(line); } catch { return null; }
  const tx = o?.transaction;
  if (!tx || tx.is_interrupted !== true) return null;
  const ts = Date.parse(`${tx.time_stamp} UTC`);
  const ids = [...new Set((tx.messages ?? []).map((m) => String(m?.details?.ruleId ?? '')).filter((id) => id && !NOISE_RULES.test(id)))];
  return {
    src: 'waf',
    type: 'waf_block',
    time: Number.isNaN(ts) ? Date.now() : ts,
    ip: tx.client_ip ?? null,
    status: tx.response?.http_code ?? null,
    method: tx.request?.method ?? null,
    uri: String(tx.request?.uri ?? '').replace(/[^\x20-\x7e]/g, '?').slice(0, 80),
    ruleIds: ids,
  };
}

// ---------------------------------------------------------------- bộ phát hiện

export class Detector {
  constructor(cfg = loadConfig()) {
    this.cfg = cfg;
    this.win = new Map(); // khóa -> mảng mốc thời gian (ms)
    this.cool = new Map(); // khóa -> thời điểm được phép cảnh báo lại
    this.lastFail = new Map(); // userId -> { reason, time } (nguồn của account_locked)
  }

  /** Thêm mốc vào cửa sổ trượt và trả về số mốc còn trong cửa sổ. */
  hit(key, time, windowSec) {
    const from = time - windowSec * 1000;
    const arr = (this.win.get(key) ?? []).filter((t) => t > from);
    arr.push(time);
    this.win.set(key, arr);
    return arr.length;
  }

  reset(key) { this.win.delete(key); }

  /** true nếu khóa đang trong thời gian im lặng; nếu không thì đặt thời gian im lặng mới. */
  cooling(key, time, sec = this.cfg.cooldownSec) {
    if ((this.cool.get(key) ?? 0) > time) return true;
    this.cool.set(key, time + sec * 1000);
    return false;
  }

  alert(rule, severity, ev, detail) {
    return { rule, name: RULES[rule].name, severity, nist: RULES[rule].nist, time: ev.time, ip: ev.ip ?? null, ...detail };
  }

  /** Nhận một sự kiện chuẩn hóa, trả về danh sách cảnh báo (có thể rỗng). */
  ingest(ev) {
    const out = [];
    const c = this.cfg;

    if (ev.type === 'waf_block' && ev.ip) {
      const n = this.hit(`r1:${ev.ip}`, ev.time, c.r1.windowSec);
      if (n >= c.r1.count && !this.cooling(`r1:${ev.ip}`, ev.time)) {
        this.reset(`r1:${ev.ip}`);
        out.push(this.alert('R1', SEVERITY.HIGH, ev, {
          count: n, windowSec: c.r1.windowSec,
          text: `${n} yêu cầu bị WAF chặn trong ${c.r1.windowSec} giây. Luật đã khớp: ${ev.ruleIds.join(', ') || 'không rõ'}. Yêu cầu gần nhất: ${ev.method} ${ev.uri}`,
        }));
      }
    }

    if (ev.type === 'login_failed') {
      if (ev.userId != null) this.lastFail.set(String(ev.userId), { reason: ev.reason, time: ev.time });
      if (ev.reason === 'bad_current_password') {
        const key = `r6b:${ev.userId ?? ev.ip}`;
        const n = this.hit(key, ev.time, c.r6.badCurrentWindowSec);
        if (n >= c.r6.badCurrentCount && !this.cooling(key, ev.time)) {
          this.reset(key);
          out.push(this.alert('R6', SEVERITY.MEDIUM, ev, {
            user: ev.userId, count: n, windowSec: c.r6.badCurrentWindowSec,
            text: `Đổi mật khẩu sai nhiều lần: ${n} lần nhập sai mật khẩu hiện tại trong ${c.r6.badCurrentWindowSec} giây (tài khoản #${ev.userId}).`,
          }));
        }
      } else if (ev.ip) {
        // R2 chỉ đếm đăng nhập sai thật; bad_current_password (đổi mật khẩu) đã tách ở R6
        const key = `r2:${ev.ip}`;
        const n = this.hit(key, ev.time, c.r2.windowSec);
        if (n >= c.r2.count && !this.cooling(key, ev.time)) {
          this.reset(key);
          out.push(this.alert('R2', SEVERITY.HIGH, ev, {
            count: n, windowSec: c.r2.windowSec,
            text: `${n} lần đăng nhập sai trong ${c.r2.windowSec} giây${ev.email ? ` (email gần nhất: ${ev.email})` : ''}, lý do gần nhất: ${ev.reason}.`,
          }));
        }
      }
    }

    if (ev.type === 'account_locked') {
      const f = this.lastFail.get(String(ev.userId));
      const fresh = f && ev.time - f.time <= c.lockSourceWindowSec * 1000;
      const source = !fresh ? 'không xác định' : f.reason === 'bad_current_password' ? 'ĐỔI MẬT KHẨU sai nhiều lần' : 'ĐĂNG NHẬP sai nhiều lần';
      if (!this.cooling(`r3:${ev.userId}`, ev.time, 30)) {
        out.push(this.alert('R3', SEVERITY.HIGH, ev, { user: ev.userId, text: `Tài khoản #${ev.userId} bị khóa tạm thời. Nguồn: ${source}.`, source }));
      }
    }

    if (ev.type === 'forbidden_access') {
      const who = ev.userId ?? ev.ip;
      const key = `r4:${who}`;
      const n = this.hit(key, ev.time, c.r4.windowSec);
      if (n >= c.r4.count && !this.cooling(key, ev.time)) {
        this.reset(key);
        out.push(this.alert('R4', SEVERITY.MEDIUM, ev, {
          user: ev.userId, count: n, windowSec: c.r4.windowSec,
          text: `${n} lần bị từ chối quyền (403) trong ${c.r4.windowSec} giây (người dùng #${ev.userId ?? '?'}), gần nhất: ${ev.method ?? ''} ${String(ev.targetId ?? '').slice(0, 60)}`,
        }));
      }
    }

    if (ev.type === 'role_changed') {
      const toAdmin = ev.to === 'admin';
      out.push(this.alert('R5', toAdmin ? SEVERITY.CRITICAL : SEVERITY.HIGH, ev, {
        user: ev.userId, text: `Vai trò của người dùng #${ev.targetId} đổi từ ${ev.from} sang ${ev.to}, do người dùng #${ev.userId} thực hiện.${toAdmin ? ' Nâng quyền lên quản trị!' : ''}`,
      }));
    }

    if (ev.type === 'rate_limited') {
      if (ev.scope === 'forgot_password_email') {
        // dạng ghi vào audit_logs: quên mật khẩu vượt ngưỡng theo email
        if (!this.cooling(`r6c:${ev.targetId}`, ev.time, c.cooldownSec)) {
          out.push(this.alert('R6', SEVERITY.MEDIUM, ev, {
            text: `Quên mật khẩu vượt giới hạn theo email (tài khoản #${ev.targetId}): có thể là làm ngập hộp thư hoặc dò tài khoản.`,
          }));
        }
      } else if (ev.ip) {
        // dạng chỉ có ở log JSON: giới hạn theo IP (có `path`)
        const key = `r6a:${ev.ip}`;
        const n = this.hit(key, ev.time, c.r6.rateLimitWindowSec);
        if (n >= c.r6.rateLimitCount && !this.cooling(key, ev.time)) {
          this.reset(key);
          out.push(this.alert('R6', SEVERITY.MEDIUM, ev, {
            count: n, windowSec: c.r6.rateLimitWindowSec,
            text: `${n} yêu cầu bị giới hạn tần suất (429) trong ${c.r6.rateLimitWindowSec} giây, đường dẫn gần nhất: ${ev.path}.`,
          }));
        }
      }
    }

    if (ev.type === 'upload_rejected') {
      if (ev.reason === 'executable_content' || ev.reason === 'content_mismatch') {
        if (!this.cooling(`r7:${ev.ip}:${ev.reason}`, ev.time, 30)) {
          out.push(this.alert('R7', SEVERITY.HIGH, ev, {
            user: ev.userId,
            text: `Tệp tải lên bị từ chối: ${ev.reason === 'executable_content' ? 'chứa mã thực thi' : 'nội dung không khớp loại tệp khai báo'} (người dùng #${ev.userId ?? '?'}).`,
          }));
        }
      } else if (ev.reason === 'type_or_extension') {
        const key = `r7e:${ev.ip}`;
        const n = this.hit(key, ev.time, c.r7.extWindowSec);
        if (n >= c.r7.extCount && !this.cooling(key, ev.time)) {
          this.reset(key);
          out.push(this.alert('R7', SEVERITY.MEDIUM, ev, {
            count: n, windowSec: c.r7.extWindowSec,
            text: `${n} lần tải lên sai loại/đuôi tệp trong ${c.r7.extWindowSec} giây.`,
          }));
        }
      }
      // too_large: chỉ ghi log, không cảnh báo
    }

    return out;
  }
}

// ---------------------------------------------------------------- định dạng thông báo

const ICON = { [SEVERITY.CRITICAL]: '🟣', [SEVERITY.HIGH]: '🔴', [SEVERITY.MEDIUM]: '🟠' };
const vn = (ms) => new Date(ms).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour12: false });

/** Nội dung gửi Telegram (văn bản thường). Không chứa token, header hay mật khẩu. */
export function formatAlert(a) {
  return [
    `${ICON[a.severity] ?? '⚠️'} [${a.severity}] ${a.rule} - ${a.name}`,
    a.text,
    `IP: ${a.ip ?? 'không rõ'}`,
    `Thời điểm sự kiện: ${vn(a.time)} (giờ VN)`,
    `NIST CSF 1.1: ${a.nist.join(', ')}`,
    'Hệ thống: ITDesk (lab)',
  ].join('\n');
}

/** Một dòng gọn cho console. */
export function formatConsole(a) {
  return `[${a.severity}] ${a.rule} ${a.name} | IP ${a.ip ?? '-'} | ${a.text}`;
}
