import { TriangleAlert } from 'lucide-react';
import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';

/** Bắt lỗi render không lường trước để người dùng thấy thông báo thay vì trang trắng. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Lỗi giao diện:', error, info.componentStack);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" className="flex min-h-screen flex-col items-center justify-center gap-4 px-6 text-center">
        <TriangleAlert className="h-10 w-10 text-orange-500" aria-hidden />
        <h1 className="text-xl font-semibold">Đã xảy ra lỗi không mong muốn</h1>
        <p className="max-w-sm text-sm text-muted">Rất tiếc, trang gặp sự cố. Hãy tải lại trang; nếu vẫn lỗi, báo cho quản trị viên.</p>
        <Button onClick={() => window.location.assign('/')}>Về trang chủ</Button>
      </div>
    );
  }
}
