// Lớp gọi API: gắn Bearer token, chuẩn hóa lỗi theo api-contract, tự báo khi hết phiên (401).
const BASE = (import.meta.env.VITE_API_URL as string | undefined) ?? '/api';
const TOKEN_KEY = 'itdesk-token';

export const tokenStore = {
  get: () => {
    try {
      return sessionStorage.getItem(TOKEN_KEY);
    } catch {
      return null;
    }
  },
  set: (t: string) => {
    try {
      sessionStorage.setItem(TOKEN_KEY, t);
    } catch {
      /* sessionStorage không khả dụng: phiên chỉ sống trong bộ nhớ trang */
    }
  },
  clear: () => {
    try {
      sessionStorage.removeItem(TOKEN_KEY);
    } catch {
      /* bỏ qua */
    }
  },
};

export interface FieldError {
  field: string;
  message: string;
}

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details: FieldError[] = [],
  ) {
    super(message);
  }
}

export const UNAUTHORIZED_EVENT = 'itdesk:unauthorized';

type Params = Record<string, string | number | boolean | undefined | null>;

function buildUrl(path: string, params?: Params) {
  const qs = new URLSearchParams();
  Object.entries(params ?? {}).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
  });
  const s = qs.toString();
  return `${BASE}${path}${s ? `?${s}` : ''}`;
}

async function parseError(res: Response): Promise<ApiError> {
  try {
    const body = await res.json();
    const e = body.error;
    return new ApiError(res.status, e.code, e.message, e.details ?? []);
  } catch {
    return new ApiError(res.status, 'NETWORK_ERROR', 'Có lỗi xảy ra, vui lòng thử lại.');
  }
}

async function send(path: string, init: RequestInit, params?: Params): Promise<Response> {
  const headers = new Headers(init.headers);
  const token = tokenStore.get();
  if (token) headers.set('Authorization', `Bearer ${token}`);
  let res: Response;
  try {
    res = await fetch(buildUrl(path, params), { ...init, headers });
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', 'Không kết nối được máy chủ. Kiểm tra mạng và thử lại.');
  }
  if (!res.ok) {
    const err = await parseError(res);
    // 401 khi đang có token = hết phiên; riêng đăng nhập sai (không có token) thì giữ nguyên lỗi
    if (res.status === 401 && token) {
      tokenStore.clear();
      window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
    }
    throw err;
  }
  return res;
}

const jsonInit = (method: string, body?: unknown): RequestInit => ({
  method,
  headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
  body: body === undefined ? undefined : JSON.stringify(body),
});

export const api = {
  async get<T>(path: string, params?: Params): Promise<T> {
    return (await send(path, { method: 'GET' }, params)).json();
  },
  async post<T>(path: string, body?: unknown): Promise<T> {
    return (await send(path, jsonInit('POST', body))).json();
  },
  async patch<T>(path: string, body: unknown): Promise<T> {
    return (await send(path, jsonInit('PATCH', body))).json();
  },
  async upload<T>(path: string, file: File): Promise<T> {
    const form = new FormData();
    form.append('file', file);
    return (await send(path, { method: 'POST', body: form })).json();
  },
  /** Tải tệp có xác thực: lấy blob rồi kích hoạt lưu về máy. */
  async download(path: string, fileName: string) {
    const blob = await (await send(path, { method: 'GET' })).blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },
};
