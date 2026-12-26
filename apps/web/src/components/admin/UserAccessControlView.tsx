'use client';

import {
  OWN_SCOPED_MODULES,
  RBAC_ACTIONS,
  RBAC_MODULE_CATALOG,
  type ApprovalConfigDto,
  type ApprovalModule,
  type CreateRolePayload,
  type CreateUserPayload,
  type InviteUserPayload,
  type RbacAction,
  type RbacModule,
  type RoleDto,
  type RolePermissionDto,
  type SaveApprovalConfigPayload,
  type UpdateRolePayload,
  type UpdateUserPayload,
  type UserDto,
  type UserStatus,
} from '@apexfleet/shared-types';
import {
  Check,
  CheckCircle2,
  Edit3,
  GitBranch,
  KeyRound,
  Lock,
  Mail,
  RefreshCw,
  Save,
  Search,
  Send,
  Shield,
  ShieldCheck,
  ShieldPlus,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  UserX,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { ApprovalMatrixTab } from '@/components/admin/ApprovalMatrixTab';
import {
  CreateRoleModal,
  ResetPasswordModal,
  UserFormModal,
  type UserModalMode,
} from '@/components/admin/UserAccessModals';
import { PaginationBar, usePagination } from '@/components/ui/PaginationBar';
import { useAuth } from '@/lib/auth/auth-context';
import { formatDisplayDate } from '@/lib/constants/formatters';
import { useI18n } from '@/lib/i18n/i18n-context';

export type AdminAccessTab = 'users' | 'roles' | 'approvals';

interface UserAccessControlViewProps {
  users: UserDto[];
  roles: RoleDto[];
  approvalConfigs: ApprovalConfigDto[];
  submitting: boolean;
  initialTab?: AdminAccessTab;
  onTabChange?: (tab: AdminAccessTab) => void;
  onInviteUser: (payload: InviteUserPayload) => Promise<void>;
  onCreateUser: (payload: CreateUserPayload) => Promise<void>;
  onResendInvite: (user: UserDto) => Promise<void>;
  onUpdateUser: (id: string, payload: UpdateUserPayload) => Promise<void>;
  onResetPassword: (id: string, newPassword: string) => Promise<void>;
  onDeleteUser: (user: UserDto) => Promise<void>;
  onCreateRole: (payload: CreateRolePayload) => Promise<void>;
  onUpdateRole: (id: string, payload: UpdateRolePayload) => Promise<void>;
  onDeleteRole: (role: RoleDto) => Promise<void>;
  onSaveApprovalConfig: (
    module: ApprovalModule,
    payload: SaveApprovalConfigPayload,
  ) => Promise<void>;
}

const MATRIX_DISPLAY_ACTIONS: RbacAction[] = [
  'VIEW',
  'CREATE',
  'EDIT',
  'DELETE',
  'APPROVE',
];

const STATUS_BADGE: Record<UserStatus, string> = {
  ACTIVE: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  INVITED: 'bg-sky-50 text-sky-700 border-sky-200',
  INACTIVE: 'bg-slate-100 text-slate-500 border-slate-200',
};

function getInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('') || 'U';
}

export function UserAccessControlView({
  users,
  roles,
  approvalConfigs,
  submitting,
  initialTab,
  onTabChange,
  onInviteUser,
  onCreateUser,
  onResendInvite,
  onUpdateUser,
  onResetPassword,
  onDeleteUser,
  onCreateRole,
  onUpdateRole,
  onDeleteRole,
  onSaveApprovalConfig,
}: UserAccessControlViewProps) {
  const { can, user: currentUser } = useAuth();
  const { t } = useI18n();
  const canViewUsers = can('users', 'VIEW');
  const canCreateUsers = can('users', 'CREATE');
  const canEditUsers = can('users', 'EDIT');
  const canDeleteUsers = can('users', 'DELETE');
  const canViewRoles = can('roles', 'VIEW');
  const canCreateRoles = can('roles', 'CREATE');
  const canEditRoles = can('roles', 'EDIT');
  const canDeleteRoles = can('roles', 'DELETE');

  const [activeTab, setActiveTab] = useState<AdminAccessTab>(
    initialTab ?? (canViewUsers ? 'users' : 'roles'),
  );

  useEffect(() => {
    if (initialTab) setActiveTab(initialTab);
  }, [initialTab]);

  const handleSelectTab = (tab: AdminAccessTab) => {
    setActiveTab(tab);
    onTabChange?.(tab);
  };

  // Users tab state
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | UserStatus>('ALL');
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [userModalMode, setUserModalMode] = useState<UserModalMode>('invite');
  const [editingUser, setEditingUser] = useState<UserDto | null>(null);
  const [resetTarget, setResetTarget] = useState<UserDto | null>(null);

  // Roles matrix tab state
  const [selectedRoleId, setSelectedRoleId] = useState<string>('');
  const [roleNameDraft, setRoleNameDraft] = useState('');
  const [roleDescDraft, setRoleDescDraft] = useState('');
  const [permSetDraft, setPermSetDraft] = useState<Set<string>>(new Set());
  const [roleDirty, setRoleDirty] = useState(false);
  const [createRoleOpen, setCreateRoleOpen] = useState(false);

  const selectedRole = useMemo(
    () => roles.find((r) => r.id === selectedRoleId) ?? roles[0] ?? null,
    [roles, selectedRoleId],
  );

  useEffect(() => {
    if (!selectedRole) return;
    if (!selectedRoleId) setSelectedRoleId(selectedRole.id);
    setRoleNameDraft(selectedRole.name);
    setRoleDescDraft(selectedRole.description);
    setPermSetDraft(
      new Set(selectedRole.permissions.map((p) => `${p.module}:${p.action}`)),
    );
    setRoleDirty(false);
  }, [selectedRole, selectedRoleId]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter !== 'ALL' && u.roleId !== roleFilter) return false;
      if (statusFilter !== 'ALL' && u.status !== statusFilter) return false;
      if (!q) return true;
      return (
        u.fullName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.roleName.toLowerCase().includes(q) ||
        u.jobTitle.toLowerCase().includes(q)
      );
    });
  }, [users, search, roleFilter, statusFilter]);

  const usersPagination = usePagination(
    filteredUsers,
    15,
    `${search}|${roleFilter}|${statusFilter}`,
  );

  const groupedModules = useMemo(() => {
    const groups = new Map<string, typeof RBAC_MODULE_CATALOG>();
    for (const mod of RBAC_MODULE_CATALOG) {
      const list = groups.get(mod.group) ?? [];
      list.push(mod);
      groups.set(mod.group, list);
    }
    return Array.from(groups.entries());
  }, []);

  const userCounts = useMemo(
    () => ({
      total: users.length,
      active: users.filter((u) => u.status === 'ACTIVE').length,
      invited: users.filter((u) => u.status === 'INVITED').length,
      inactive: users.filter((u) => u.status === 'INACTIVE').length,
    }),
    [users],
  );

  function setViewScope(module: RbacModule, scope: 'NONE' | 'OWN' | 'ALL') {
    if (!canEditRoles) return;
    setPermSetDraft((prev) => {
      const next = new Set(prev);
      next.delete(`${module}:VIEW`);
      next.delete(`${module}:VIEW_OWN`);
      if (scope === 'NONE') {
        for (const act of RBAC_ACTIONS) {
          next.delete(`${module}:${act}`);
        }
      } else if (scope === 'OWN') {
        next.add(`${module}:VIEW_OWN`);
      } else {
        next.add(`${module}:VIEW`);
      }
      return next;
    });
    setRoleDirty(true);
  }

  function togglePerm(module: RbacModule, action: RbacAction) {
    if (!canEditRoles) return;
    const key = `${module}:${action}`;
    setPermSetDraft((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
        // Removing VIEW also removes dependent write actions for clarity
        if (action === 'VIEW') {
          for (const act of RBAC_ACTIONS) {
            next.delete(`${module}:${act}`);
          }
        }
      } else {
        next.add(key);
        // Granting CREATE/EDIT/DELETE/APPROVE ensures at least VIEW_OWN or VIEW is active
        if (
          action !== 'VIEW' &&
          action !== 'VIEW_OWN' &&
          !next.has(`${module}:VIEW`) &&
          !next.has(`${module}:VIEW_OWN`)
        ) {
          next.add(`${module}:VIEW`);
        }
      }
      return next;
    });
    setRoleDirty(true);
  }

  function toggleRowAll(module: RbacModule, actions: RbacAction[]) {
    if (!canEditRoles) return;
    const fullActions = actions.filter((a) => a !== 'VIEW_OWN');
    const allChecked = fullActions.every((a) =>
      permSetDraft.has(`${module}:${a}`),
    );
    setPermSetDraft((prev) => {
      const next = new Set(prev);
      next.delete(`${module}:VIEW_OWN`);
      for (const a of fullActions) {
        if (allChecked) next.delete(`${module}:${a}`);
        else next.add(`${module}:${a}`);
      }
      return next;
    });
    setRoleDirty(true);
  }

  async function handleSaveRoleMatrix() {
    if (!selectedRole || !canEditRoles) return;
    const permissions: RolePermissionDto[] = [];
    for (const mod of RBAC_MODULE_CATALOG) {
      for (const act of mod.actions) {
        if (permSetDraft.has(`${mod.key}:${act}`)) {
          permissions.push({ module: mod.key, action: act });
        }
      }
    }
    await onUpdateRole(selectedRole.id, {
      name: roleNameDraft.trim() || selectedRole.name,
      description: roleDescDraft.trim(),
      permissions,
    });
    setRoleDirty(false);
  }

  return (
    <section className="space-y-5 animate-fade-in-up">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900">
            {t('admin.title')}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            {t('admin.subtitle')}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {activeTab === 'users' && canCreateUsers && (
            <>
              <button
                type="button"
                onClick={() => {
                  setEditingUser(null);
                  setUserModalMode('invite');
                  setUserModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold shadow-sm"
              >
                <Mail className="w-3.5 h-3.5" />
                {t('admin.inviteUser')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditingUser(null);
                  setUserModalMode('create');
                  setUserModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold shadow-sm"
              >
                <UserPlus className="w-3.5 h-3.5" />
                {t('admin.createUser')}
              </button>
            </>
          )}

          {activeTab === 'roles' && canCreateRoles && (
            <button
              type="button"
              onClick={() => setCreateRoleOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold shadow-sm"
            >
              <ShieldPlus className="w-3.5 h-3.5" />
              {t('admin.createRole')}
            </button>
          )}
        </div>
      </div>

      {/* Mode Tabs */}
      <div className="inline-flex p-1 rounded-xl bg-white border border-slate-200 shadow-xs gap-1">
        {canViewUsers && (
          <button
            type="button"
            onClick={() => handleSelectTab('users')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-colors ${
              activeTab === 'users'
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            {t('admin.tab.users')} ({users.length})
          </button>
        )}
        {canViewRoles && (
          <>
            <button
              type="button"
              onClick={() => handleSelectTab('roles')}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-colors ${
                activeTab === 'roles'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              {t('admin.tab.roles')} ({roles.length})
            </button>
            <button
              type="button"
              onClick={() => handleSelectTab('approvals')}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-colors ${
                activeTab === 'approvals'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <GitBranch className="w-3.5 h-3.5" />
              {t('admin.tab.approvals')} ({approvalConfigs.filter((c) => c.isActive).length}/5)
            </button>
          </>
        )}
      </div>

      {/* TAB 1: USERS */}
      {activeTab === 'users' && canViewUsers && (
        <div className="space-y-4">
          {/* KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white border border-slate-200 rounded-2xl p-4 flex items-center justify-between">
              <div>
                <p className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
                  Total Users
                </p>
                <p className="text-2xl font-extrabold text-slate-900 mt-1">
                  {userCounts.total}
                </p>
              </div>
              <div className="w-9 h-9 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center">
                <Users className="w-4 h-4" />
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-2xl p-4 flex items-center justify-between">
              <div>
                <p className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
                  Active Accounts
                </p>
                <p className="text-2xl font-extrabold text-emerald-700 mt-1">
                  {userCounts.active}
                </p>
              </div>
              <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <UserCheck className="w-4 h-4" />
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-2xl p-4 flex items-center justify-between">
              <div>
                <p className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
                  Pending Invite
                </p>
                <p className="text-2xl font-extrabold text-sky-700 mt-1">
                  {userCounts.invited}
                </p>
              </div>
              <div className="w-9 h-9 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center">
                <Mail className="w-4 h-4" />
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-2xl p-4 flex items-center justify-between">
              <div>
                <p className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
                  Inactive
                </p>
                <p className="text-2xl font-extrabold text-slate-500 mt-1">
                  {userCounts.inactive}
                </p>
              </div>
              <div className="w-9 h-9 rounded-xl bg-slate-100 text-slate-500 flex items-center justify-center">
                <UserX className="w-4 h-4" />
              </div>
            </div>
          </div>

          {/* Users Table Card */}
          <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
            <div className="p-4 border-b border-slate-200 flex flex-wrap items-center gap-2.5">
              <div className="relative flex-1 min-w-[200px] max-w-sm">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari nama, email, jabatan, role..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs"
                />
              </div>

              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700"
              >
                <option value="ALL">Semua Role</option>
                {roles.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>

              <select
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as 'ALL' | UserStatus)
                }
                className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700"
              >
                <option value="ALL">Semua Status</option>
                <option value="ACTIVE">ACTIVE</option>
                <option value="INVITED">INVITED</option>
                <option value="INACTIVE">INACTIVE</option>
              </select>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-slate-50 border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-3 font-bold text-slate-600">User</th>
                    <th className="px-4 py-3 font-bold text-slate-600">Role</th>
                    <th className="px-4 py-3 font-bold text-slate-600">
                      Job Title / Dept
                    </th>
                    <th className="px-4 py-3 font-bold text-slate-600 text-center">
                      Status
                    </th>
                    <th className="px-4 py-3 font-bold text-slate-600">
                      Last Login / Invite
                    </th>
                    <th className="px-4 py-3 font-bold text-slate-600 text-right">
                      Action
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {usersPagination.pageItems.map((u) => {
                    const isSelf = currentUser?.id === u.id;
                    return (
                      <tr key={u.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2.5">
                            <div className="w-8 h-8 rounded-full bg-slate-900 text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                              {getInitials(u.fullName)}
                            </div>
                            <div className="min-w-0">
                              <p className="font-bold text-slate-900 flex items-center gap-1.5">
                                <span>{u.fullName}</span>
                                {isSelf && (
                                  <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[9.5px] font-bold">
                                    You
                                  </span>
                                )}
                              </p>
                              <p className="text-[11px] font-mono text-slate-500">
                                {u.email}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-800 font-bold text-[11px]">
                            <Shield className="w-3 h-3 text-slate-500" />
                            {u.roleName}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-slate-600">
                          <p className="font-semibold text-slate-800">
                            {u.jobTitle || '-'}
                          </p>
                          <p className="text-[11px] text-slate-400">
                            {u.department || '-'}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-center">
                          <span
                            className={`inline-flex px-2.5 py-0.5 rounded-full border text-[10px] font-bold ${STATUS_BADGE[u.status]}`}
                          >
                            {u.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-[11px] text-slate-500 whitespace-nowrap">
                          {u.status === 'INVITED' ? (
                            <span>
                              Exp : {formatDisplayDate(u.inviteExpiresAt)}
                            </span>
                          ) : (
                            <span>
                              Login : {formatDisplayDate(u.lastLoginAt, 'Belum login')}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            {u.status === 'INVITED' && canCreateUsers && (
                              <button
                                type="button"
                                disabled={submitting}
                                onClick={() => void onResendInvite(u)}
                                title="Kirim Ulang Email Undangan"
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sky-50 border border-sky-200 text-sky-700 hover:bg-sky-100 text-[11px] font-semibold"
                              >
                                <Send className="w-3 h-3" />
                                Resend
                              </button>
                            )}
                            {canEditUsers && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingUser(u);
                                    setUserModalMode('edit');
                                    setUserModalOpen(true);
                                  }}
                                  title="Edit User & Role"
                                  className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setResetTarget(u)}
                                  title="Reset Password"
                                  className="p-1.5 rounded-lg border border-slate-200 text-amber-600 hover:bg-amber-50"
                                >
                                  <KeyRound className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                            {canDeleteUsers && !isSelf && (
                              <button
                                type="button"
                                onClick={() => void onDeleteUser(u)}
                                title="Hapus User"
                                className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {filteredUsers.length === 0 && (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-4 py-10 text-center text-slate-400"
                      >
                        Tidak ada user yang cocok dengan filter.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <PaginationBar
              page={usersPagination.page}
              totalPages={usersPagination.totalPages}
              totalItems={usersPagination.totalItems}
              pageSize={usersPagination.pageSize}
              onPageChange={usersPagination.setPage}
              onPageSizeChange={usersPagination.setPageSize}
            />
          </div>
        </div>
      )}

      {/* TAB 2: ROLES & PERMISSION MATRIX */}
      {activeTab === 'roles' && canViewRoles && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Left: Role List */}
          <div className="lg:col-span-4 bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 bg-slate-50">
              <p className="text-xs font-extrabold text-slate-900">
                Daftar Role ({roles.length})
              </p>
              <p className="text-[11px] text-slate-500">
                Pilih role untuk melihat atau mengatur matriks izin modul.
              </p>
            </div>
            <div className="divide-y divide-slate-100">
              {roles.map((r) => {
                const active = selectedRole?.id === r.id;
                return (
                  <div
                    key={r.id}
                    onClick={() => setSelectedRoleId(r.id)}
                    className={`px-4 py-3 cursor-pointer transition-colors flex items-start justify-between gap-2 ${
                      active
                        ? 'bg-slate-900 text-white'
                        : 'hover:bg-slate-50 text-slate-800'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <p className="text-xs font-extrabold truncate">
                          {r.name}
                        </p>
                        {r.isSystem && (
                          <span
                            className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase ${
                              active
                                ? 'bg-white/15 text-white'
                                : 'bg-slate-100 text-slate-500'
                            }`}
                          >
                            Preset
                          </span>
                        )}
                      </div>
                      <p
                        className={`text-[10.5px] mt-0.5 line-clamp-2 ${
                          active ? 'text-slate-300' : 'text-slate-500'
                        }`}
                      >
                        {r.description || r.code}
                      </p>
                      <p
                        className={`text-[10px] font-mono mt-1 ${
                          active ? 'text-emerald-300' : 'text-slate-400'
                        }`}
                      >
                        {r.userCount} user · {r.permissions.length} permissions
                      </p>
                    </div>

                    {!r.isSystem && canDeleteRoles && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void onDeleteRole(r);
                        }}
                        title="Hapus Role Custom"
                        className={`p-1.5 rounded-lg shrink-0 ${
                          active
                            ? 'text-rose-300 hover:bg-white/10'
                            : 'text-rose-500 hover:bg-rose-50'
                        }`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right: Interactive Permission Matrix */}
          {selectedRole && (
            <div className="lg:col-span-8 bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
              <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/70">
                <div className="space-y-1 flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <input
                      disabled={!canEditRoles}
                      value={roleNameDraft}
                      onChange={(e) => {
                        setRoleNameDraft(e.target.value);
                        setRoleDirty(true);
                      }}
                      className="text-sm font-extrabold text-slate-900 bg-transparent border-b border-transparent focus:border-slate-400 focus:outline-none disabled:opacity-80 w-full max-w-xs"
                    />
                    <span className="px-2 py-0.5 rounded bg-slate-200/80 text-slate-700 font-mono text-[10px] font-bold">
                      {selectedRole.code}
                    </span>
                  </div>
                  <input
                    disabled={!canEditRoles}
                    value={roleDescDraft}
                    onChange={(e) => {
                      setRoleDescDraft(e.target.value);
                      setRoleDirty(true);
                    }}
                    placeholder="Deskripsi role..."
                    className="text-xs text-slate-500 bg-transparent border-b border-transparent focus:border-slate-300 focus:outline-none w-full"
                  />
                </div>

                {canEditRoles && (
                  <div className="flex items-center gap-2 shrink-0">
                    {roleDirty && (
                      <button
                        type="button"
                        onClick={() => {
                          setRoleNameDraft(selectedRole.name);
                          setRoleDescDraft(selectedRole.description);
                          setPermSetDraft(
                            new Set(
                              selectedRole.permissions.map(
                                (p) => `${p.module}:${p.action}`,
                              ),
                            ),
                          );
                          setRoleDirty(false);
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-600 hover:bg-slate-50"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        Reset
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={submitting || !roleDirty}
                      onClick={() => void handleSaveRoleMatrix()}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white text-xs font-bold shadow-sm"
                    >
                      <Save className="w-3.5 h-3.5" />
                      {submitting ? 'Menyimpan...' : 'Simpan Matrix'}
                    </button>
                  </div>
                )}
              </div>

              {selectedRole.code === 'SUPER_ADMIN' && (
                <div className="mx-4 mt-3 px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-900 flex items-center gap-2">
                  <Lock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  <span>
                    Role <strong>SUPER_ADMIN</strong> dilindungi Anti-Lockout:
                    hak akses Users &amp; Roles wajib tetap aktif.
                  </span>
                </div>
              )}

              <div className="mx-4 mt-3 px-3 py-2 rounded-xl bg-sky-50/80 border border-sky-200/80 text-[11px] text-sky-900 flex flex-wrap items-center gap-x-4 gap-y-1">
                <span className="font-bold">Mode Visibilitas Sales (See Own Leads):</span>
                <span>
                  <strong>All</strong> = lihat seluruh data semua Sales PIC
                </span>
                <span>
                  <strong>Own</strong> = hanya melihat &amp; mengubah Quotation, SO, DO, Timesheet milik Sales PIC sendiri
                </span>
              </div>

              <div className="overflow-x-auto p-4">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-[10.5px] uppercase tracking-wider text-slate-500">
                      <th className="py-2 pr-3 font-bold">Modul</th>
                      {MATRIX_DISPLAY_ACTIONS.map((act) => (
                        <th
                          key={act}
                          className={`py-2 px-2 font-bold text-center ${
                            act === 'VIEW' ? 'w-36' : 'w-20'
                          }`}
                        >
                          {act === 'VIEW' ? 'VIEW (SCOPE)' : act}
                        </th>
                      ))}
                      <th className="py-2 pl-2 font-bold text-center w-14">
                        All
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {groupedModules.flatMap(([groupName, mods]) => [
                      <tr key={`grp-${groupName}`} className="bg-slate-50/70">
                        <td
                          colSpan={MATRIX_DISPLAY_ACTIONS.length + 2}
                          className="px-2 py-1.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-400"
                        >
                          {groupName}
                        </td>
                      </tr>,
                      ...mods.map((mod) => {
                          const isOwnScoped = OWN_SCOPED_MODULES.includes(mod.key);
                          const fullActions = mod.actions.filter(
                            (a) => a !== 'VIEW_OWN',
                          );
                          const allChecked = fullActions.every((a) =>
                            permSetDraft.has(`${mod.key}:${a}`),
                          );
                          const hasViewAll = permSetDraft.has(`${mod.key}:VIEW`);
                          const hasViewOwn = permSetDraft.has(
                            `${mod.key}:VIEW_OWN`,
                          );
                          const viewScope: 'NONE' | 'OWN' | 'ALL' = hasViewAll
                            ? 'ALL'
                            : hasViewOwn
                              ? 'OWN'
                              : 'NONE';

                          return (
                            <tr
                              key={mod.key}
                              className="hover:bg-slate-50/60"
                            >
                              <td className="py-2.5 pr-3 font-semibold text-slate-800">
                                <span>{mod.label}</span>
                                {isOwnScoped && viewScope === 'OWN' && (
                                  <span className="ml-2 px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[9.5px] font-bold">
                                    Own Leads
                                  </span>
                                )}
                              </td>
                              {MATRIX_DISPLAY_ACTIONS.map((act) => {
                                if (act === 'VIEW' && isOwnScoped) {
                                  const isSuperAdmin =
                                    selectedRole.code === 'SUPER_ADMIN';
                                  return (
                                    <td
                                      key={act}
                                      className="py-2 px-2 text-center"
                                    >
                                      <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100/80 p-0.5 text-[10px] font-bold">
                                        <button
                                          type="button"
                                          disabled={!canEditRoles || isSuperAdmin}
                                          onClick={() =>
                                            setViewScope(mod.key, 'NONE')
                                          }
                                          className={`px-2 py-0.5 rounded-md transition-colors ${
                                            viewScope === 'NONE'
                                              ? 'bg-white text-slate-700 shadow-xs'
                                              : 'text-slate-400 hover:text-slate-600'
                                          } disabled:opacity-50`}
                                        >
                                          Off
                                        </button>
                                        <button
                                          type="button"
                                          disabled={!canEditRoles || isSuperAdmin}
                                          onClick={() =>
                                            setViewScope(mod.key, 'OWN')
                                          }
                                          title="See Own Leads — hanya data Sales PIC sendiri"
                                          className={`px-2 py-0.5 rounded-md transition-colors ${
                                            viewScope === 'OWN'
                                              ? 'bg-amber-500 text-white shadow-xs'
                                              : 'text-slate-500 hover:text-slate-800'
                                          } disabled:opacity-50`}
                                        >
                                          Own
                                        </button>
                                        <button
                                          type="button"
                                          disabled={!canEditRoles}
                                          onClick={() =>
                                            setViewScope(mod.key, 'ALL')
                                          }
                                          title="Lihat semua data dari seluruh Sales PIC"
                                          className={`px-2 py-0.5 rounded-md transition-colors ${
                                            viewScope === 'ALL'
                                              ? 'bg-slate-900 text-white shadow-xs'
                                              : 'text-slate-500 hover:text-slate-800'
                                          } disabled:opacity-50`}
                                        >
                                          All
                                        </button>
                                      </div>
                                    </td>
                                  );
                                }

                                const supported = mod.actions.includes(act);
                                const checked = permSetDraft.has(
                                  `${mod.key}:${act}`,
                                );
                                return (
                                  <td
                                    key={act}
                                    className="py-2 px-2 text-center"
                                  >
                                    {supported ? (
                                      <button
                                        type="button"
                                        disabled={!canEditRoles}
                                        onClick={() =>
                                          togglePerm(mod.key, act)
                                        }
                                        className={`w-6 h-6 rounded-lg border inline-flex items-center justify-center transition-colors ${
                                          checked
                                            ? 'bg-slate-900 border-slate-900 text-white'
                                            : 'bg-white border-slate-300 text-transparent hover:border-slate-500'
                                        } disabled:opacity-60`}
                                        aria-label={`${mod.label} ${act}`}
                                      >
                                        <Check className="w-3.5 h-3.5" />
                                      </button>
                                    ) : (
                                      <span className="text-slate-300">—</span>
                                    )}
                                  </td>
                                );
                              })}
                              <td className="py-2 pl-2 text-center">
                                <button
                                  type="button"
                                  disabled={!canEditRoles}
                                  onClick={() =>
                                    toggleRowAll(mod.key, mod.actions)
                                  }
                                  title="Toggle semua izin penuh modul ini (View All)"
                                  className={`px-2 py-0.5 rounded text-[10px] font-bold border transition-colors ${
                                    allChecked
                                      ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                                      : 'bg-white border-slate-200 text-slate-500 hover:bg-slate-50'
                                  }`}
                                >
                                  {allChecked ? (
                                    <CheckCircle2 className="w-3.5 h-3.5 inline" />
                                  ) : (
                                    'All'
                                  )}
                                </button>
                              </td>
                            </tr>
                          );
                        }),
                      ])}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: APPROVAL MATRIX */}
      {activeTab === 'approvals' && canViewRoles && (
        <ApprovalMatrixTab
          configs={approvalConfigs}
          roles={roles}
          users={users}
          submitting={submitting}
          onSaveConfig={onSaveApprovalConfig}
        />
      )}

      {/* Modals */}
      <UserFormModal
        open={userModalOpen}
        mode={userModalMode}
        editingUser={editingUser}
        roles={roles}
        submitting={submitting}
        onClose={() => {
          setUserModalOpen(false);
          setEditingUser(null);
        }}
        onInvite={onInviteUser}
        onCreate={onCreateUser}
        onUpdate={onUpdateUser}
      />

      <ResetPasswordModal
        target={resetTarget}
        submitting={submitting}
        onClose={() => setResetTarget(null)}
        onReset={onResetPassword}
      />

      <CreateRoleModal
        open={createRoleOpen}
        existingRoles={roles}
        submitting={submitting}
        onClose={() => setCreateRoleOpen(false)}
        onCreate={onCreateRole}
      />
    </section>
  );
}
