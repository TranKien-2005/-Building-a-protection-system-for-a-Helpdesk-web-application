export type Role = 'employee' | 'agent' | 'admin';
export type Status = 'open' | 'in_progress' | 'waiting' | 'resolved' | 'closed';
export type Priority = 'low' | 'medium' | 'high' | 'urgent';

export interface Ref {
  id: number;
  name: string;
}
export interface Person {
  id: number;
  fullName: string;
}

export interface User {
  id: number;
  email: string;
  fullName: string;
  role: Role;
  isActive: boolean;
  isLocked: boolean;
  department: Ref | null;
  createdAt: string;
  // chỉ có ở /admin/users
  lockedUntil?: string | null;
  failedLoginCount?: number;
  lastLoginAt?: string | null;
}

export interface Attachment {
  id: number;
  ticketId: string;
  fileName: string;
  mimeType: string;
  size: number;
  uploadedBy: Person;
  createdAt: string;
}

export interface Ticket {
  id: string;
  code: string;
  title: string;
  description?: string;
  status: Status;
  priority: Priority;
  isConfidential: boolean;
  category: Ref | null;
  department: Ref | null;
  requester: Person;
  assignee: Person | null;
  dueAt: string;
  isOverdue: boolean;
  attachmentCount: number;
  commentCount: number;
  createdAt: string;
  updatedAt: string;
  resolvedAt: string | null;
  attachments?: Attachment[];
}

export interface Comment {
  id: number;
  ticketId: string;
  body: string;
  isInternal: boolean;
  author: { id: number; fullName: string; role: Role };
  createdAt: string;
}

export interface Paged<T> {
  data: T[];
  meta: { page: number; pageSize: number; total: number };
}

export interface DashboardSummary {
  total: number;
  byStatus: Record<Status, number>;
  byPriority: Record<Priority, number>;
  byCategory: { categoryId: number; name: string; count: number }[];
  last14Days: { date: string; created: number }[];
  dueSoon: {
    id: string;
    code: string;
    title: string;
    priority: Priority;
    status: Status;
    dueAt: string;
    assignee: Person | null;
  }[];
}

export interface Department extends Ref {
  userCount: number;
}
export interface AdminCategory extends Ref {
  isActive: boolean;
  ticketCount: number;
}
export interface Agent {
  id: number;
  fullName: string;
  department: Ref | null;
}
export interface AuditLog {
  id: number;
  actor: Person | null;
  action: string;
  entityType: string | null;
  entityId: string | null;
  metadata: Record<string, unknown>;
  ip: string | null;
  userAgent: string | null;
  createdAt: string;
}

export interface TicketQuery {
  status?: Status;
  priority?: Priority;
  categoryId?: number;
  assigneeId?: number | 'none';
  mine?: boolean;
  q?: string;
  sort?: 'createdAt' | 'priority' | 'updatedAt';
  order?: 'asc' | 'desc';
  page?: number;
  pageSize?: number;
}
