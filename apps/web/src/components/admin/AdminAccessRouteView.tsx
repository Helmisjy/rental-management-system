'use client';

import { useRouter } from 'next/navigation';
import {
  UserAccessControlView,
  type AdminAccessTab,
} from '@/components/admin/UserAccessControlView';
import { RouteResourceGate } from '@/components/layout/RouteResourceGate';
import { ERP_ROUTES } from '@/lib/routing/routes';
import { useErpWorkspace } from '@/lib/workspace/erp-workspace-context';

export function AdminAccessRouteView({
  initialTab,
}: {
  initialTab: AdminAccessTab;
}) {
  const router = useRouter();
  const {
    users,
    roles,
    approvalConfigs,
    submittingAdmin,
    handleInviteUser,
    handleCreateUser,
    handleResendInvite,
    handleUpdateUser,
    handleResetUserPassword,
    handleDeleteUser,
    handleCreateRole,
    handleUpdateRole,
    handleDeleteRole,
    handleSaveApprovalConfig,
  } = useErpWorkspace();

  const handleTabChange = (tab: AdminAccessTab) => {
    const target =
      tab === 'users'
        ? ERP_ROUTES.adminUsers
        : tab === 'roles'
          ? ERP_ROUTES.adminRoles
          : ERP_ROUTES.adminApprovals;
    router.push(target);
  };

  return (
    <RouteResourceGate
      title="Users & Access Control"
      requiredModules={['users', 'roles']}
      resources={['users', 'roles', 'approvalConfigs']}
    >
      <UserAccessControlView
        users={users}
        roles={roles}
        approvalConfigs={approvalConfigs}
        submitting={submittingAdmin}
        initialTab={initialTab}
        onTabChange={handleTabChange}
        onInviteUser={handleInviteUser}
        onCreateUser={handleCreateUser}
        onResendInvite={handleResendInvite}
        onUpdateUser={handleUpdateUser}
        onResetPassword={handleResetUserPassword}
        onDeleteUser={handleDeleteUser}
        onCreateRole={handleCreateRole}
        onUpdateRole={handleUpdateRole}
        onDeleteRole={handleDeleteRole}
        onSaveApprovalConfig={handleSaveApprovalConfig}
      />
    </RouteResourceGate>
  );
}
