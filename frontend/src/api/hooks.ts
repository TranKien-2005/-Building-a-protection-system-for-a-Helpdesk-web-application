import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './client';
import type {
  Agent,
  AdminCategory,
  AuditLog,
  Comment,
  DashboardSummary,
  Department,
  Paged,
  Priority,
  Ref,
  Role,
  Status,
  Ticket,
  TicketQuery,
  User,
} from './types';

type One<T> = { data: T };
const unwrap = <T>(r: One<T>) => r.data;

export const useTickets = (q: TicketQuery) =>
  useQuery({
    queryKey: ['tickets', q],
    queryFn: () => api.get<Paged<Ticket>>('/tickets', { ...q }),
    placeholderData: keepPreviousData,
  });

export const useTicket = (id: string) =>
  useQuery({ queryKey: ['ticket', id], queryFn: () => api.get<One<Ticket>>(`/tickets/${id}`).then(unwrap) });

export const useComments = (id: string) =>
  useQuery({
    queryKey: ['comments', id],
    queryFn: () => api.get<Paged<Comment>>(`/tickets/${id}/comments`, { pageSize: 100 }).then((r) => r.data),
  });

export const useCategories = () =>
  useQuery({
    queryKey: ['categories'],
    queryFn: () => api.get<One<Ref[]>>('/categories').then(unwrap),
    staleTime: 5 * 60_000,
  });

export const useAgents = (enabled: boolean) =>
  useQuery({
    queryKey: ['agents'],
    queryFn: () => api.get<One<Agent[]>>('/agents').then(unwrap),
    enabled,
    staleTime: 5 * 60_000,
  });

export const useDashboard = () =>
  useQuery({
    queryKey: ['dashboard'],
    queryFn: () => api.get<One<DashboardSummary>>('/dashboard/summary').then(unwrap),
    refetchInterval: 60_000,
  });

function useInvalidating<TVars, TData>(fn: (v: TVars) => Promise<TData>, keys: string[][]) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => keys.forEach((k) => qc.invalidateQueries({ queryKey: k })),
  });
}

export const useCreateTicket = () =>
  useInvalidating(
    (b: { title: string; description: string; priority: Priority; categoryId: number; isConfidential: boolean }) =>
      api.post<One<Ticket>>('/tickets', b).then(unwrap),
    [['tickets'], ['dashboard']],
  );

export const useUpdateTicket = (id: string) =>
  useInvalidating(
    (b: { status?: Status; priority?: Priority; assigneeId?: number | null; categoryId?: number }) =>
      api.patch<One<Ticket>>(`/tickets/${id}`, b).then(unwrap),
    [['tickets'], ['ticket', id], ['dashboard']],
  );

/** Dùng cho kéo-thả Kanban, nơi id ticket thay đổi theo từng lần gọi. */
export const useMoveTicket = () =>
  useInvalidating(
    (v: { id: string; status: Status }) => api.patch<One<Ticket>>(`/tickets/${v.id}`, { status: v.status }).then(unwrap),
    [['tickets'], ['dashboard']],
  );

export const useAddComment = (id: string) =>
  useInvalidating(
    (b: { body: string; isInternal: boolean }) => api.post<One<Comment>>(`/tickets/${id}/comments`, b).then(unwrap),
    [['comments', id], ['ticket', id], ['tickets']],
  );

export const useUploadAttachment = (id: string) =>
  useInvalidating((file: File) => api.upload(`/tickets/${id}/attachments`, file), [['ticket', id]]);

// ---- Admin ----
export const useAdminUsers = (p: { q?: string; role?: Role; page: number }) =>
  useQuery({
    queryKey: ['admin-users', p],
    queryFn: () => api.get<Paged<User>>('/admin/users', { ...p, pageSize: 20 }),
    placeholderData: keepPreviousData,
  });

export const useCreateUser = () =>
  useInvalidating(
    (b: { email: string; fullName: string; role: Role; departmentId: number | null; password: string }) =>
      api.post<One<User>>('/admin/users', b).then(unwrap),
    [['admin-users'], ['admin-departments']],
  );

export const useUpdateUser = () =>
  useInvalidating(
    (v: { id: number; body: { role?: Role; isActive?: boolean; departmentId?: number | null } }) =>
      api.patch<One<User>>(`/admin/users/${v.id}`, v.body).then(unwrap),
    [['admin-users'], ['admin-departments'], ['agents']],
  );

export const useUnlockUser = () =>
  useInvalidating((id: number) => api.post<One<User>>(`/admin/users/${id}/unlock`).then(unwrap), [['admin-users']]);

export const useDepartments = () =>
  useQuery({ queryKey: ['admin-departments'], queryFn: () => api.get<One<Department[]>>('/admin/departments').then(unwrap) });

export const useCreateDepartment = () =>
  useInvalidating((name: string) => api.post('/admin/departments', { name }), [['admin-departments']]);

export const useAdminCategories = () =>
  useQuery({ queryKey: ['admin-categories'], queryFn: () => api.get<One<AdminCategory[]>>('/admin/categories').then(unwrap) });

export const useCreateCategory = () =>
  useInvalidating((name: string) => api.post('/admin/categories', { name }), [['admin-categories'], ['categories']]);

export const useAuditLogs = (p: { action?: string; from?: string; to?: string; page: number }) =>
  useQuery({
    queryKey: ['audit-logs', p],
    queryFn: () => api.get<Paged<AuditLog>>('/admin/audit-logs', { ...p, pageSize: 25 }),
    placeholderData: keepPreviousData,
  });
