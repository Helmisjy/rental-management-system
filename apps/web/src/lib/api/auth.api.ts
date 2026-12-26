import type {
  AcceptInvitePayload,
  AuthMeDto,
  AuthSessionDto,
  ChangePasswordPayload,
  CreateRolePayload,
  CreateUserPayload,
  InviteUserPayload,
  LoginPayload,
  ResetPasswordPayload,
  RoleDto,
  UpdateRolePayload,
  UpdateUserPayload,
  UserDto,
  VerifyInviteDto,
} from '@apexfleet/shared-types';
import { requestJson } from './auth-fetch';

export function loginRequest(payload: LoginPayload): Promise<AuthSessionDto> {
  return requestJson<AuthSessionDto>(
    '/auth/login',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    { skipAuthRedirect: true },
  );
}

export function fetchCurrentSession(): Promise<AuthMeDto> {
  return requestJson<AuthMeDto>('/auth/me', undefined, {
    skipAuthRedirect: true,
  });
}

export function changeOwnPassword(
  payload: ChangePasswordPayload,
): Promise<{ success: boolean }> {
  return requestJson<{ success: boolean }>('/auth/change-password', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function verifyInviteTokenRequest(
  token: string,
): Promise<VerifyInviteDto> {
  return requestJson<VerifyInviteDto>(
    `/auth/invite/verify?token=${encodeURIComponent(token)}`,
    undefined,
    { skipAuthRedirect: true },
  );
}

export function acceptInviteRequest(
  payload: AcceptInvitePayload,
): Promise<AuthSessionDto> {
  return requestJson<AuthSessionDto>(
    '/auth/invite/accept',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    { skipAuthRedirect: true },
  );
}

export function fetchUsers(): Promise<UserDto[]> {
  return requestJson<UserDto[]>('/users');
}

export function createUserRequest(
  payload: CreateUserPayload,
): Promise<UserDto> {
  return requestJson<UserDto>('/users', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function inviteUserRequest(
  payload: InviteUserPayload,
): Promise<{ user: UserDto; message: string }> {
  return requestJson<{ user: UserDto; message: string }>('/users/invite', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function resendUserInviteRequest(
  id: string,
): Promise<{ user: UserDto; message: string }> {
  return requestJson<{ user: UserDto; message: string }>(
    `/users/${id}/resend-invite`,
    { method: 'POST' },
  );
}

export function updateUserRequest(
  id: string,
  payload: UpdateUserPayload,
): Promise<UserDto> {
  return requestJson<UserDto>(`/users/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function resetUserPasswordRequest(
  id: string,
  payload: ResetPasswordPayload,
): Promise<{ success: boolean }> {
  return requestJson<{ success: boolean }>(`/users/${id}/reset-password`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function deleteUserRequest(
  id: string,
): Promise<{ id: string; deletedAt: string }> {
  return requestJson<{ id: string; deletedAt: string }>(`/users/${id}`, {
    method: 'DELETE',
  });
}

export function fetchRoles(): Promise<RoleDto[]> {
  return requestJson<RoleDto[]>('/roles');
}

export function createRoleRequest(
  payload: CreateRolePayload,
): Promise<RoleDto> {
  return requestJson<RoleDto>('/roles', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateRoleRequest(
  id: string,
  payload: UpdateRolePayload,
): Promise<RoleDto> {
  return requestJson<RoleDto>(`/roles/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function deleteRoleRequest(id: string): Promise<{ id: string }> {
  return requestJson<{ id: string }>(`/roles/${id}`, {
    method: 'DELETE',
  });
}
