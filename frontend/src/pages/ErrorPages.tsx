import { Compass, ShieldAlert } from 'lucide-react';
import { Link } from 'react-router-dom';
import { EmptyState } from '@/components/EmptyState';
import { Button } from '@/components/ui/button';

export function NotFoundPage() {
  return (
    <EmptyState
      icon={Compass}
      title="Không tìm thấy trang"
      description="Trang bạn tìm không tồn tại, đã bị xóa hoặc bạn không có quyền xem."
      action={
        <Link to="/">
          <Button>Về trang tổng quan</Button>
        </Link>
      }
      className="min-h-[60vh]"
    />
  );
}

export function ForbiddenPage() {
  return (
    <EmptyState
      icon={ShieldAlert}
      title="Bạn không có quyền truy cập"
      description="Trang này chỉ dành cho vai trò khác. Nếu cần quyền, hãy liên hệ quản trị viên."
      action={
        <Link to="/">
          <Button>Về trang tổng quan</Button>
        </Link>
      }
      className="min-h-[60vh]"
    />
  );
}
