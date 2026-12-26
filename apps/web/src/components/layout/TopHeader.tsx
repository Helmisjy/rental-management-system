'use client';

import type {
  OperationalNotificationDto,
  PendingApprovalAlertDto,
} from '@apexfleet/shared-types';
import {
  Bell,
  ChevronDown,
  ClipboardCheck,
  GitBranch,
  Loader2,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  ShieldAlert,
  ShieldCheck,
  Truck,
  User,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { LanguageSwitcher } from '@/components/layout/LanguageSwitcher';
import { useAuth } from '@/lib/auth/auth-context';
import { useI18n } from '@/lib/i18n/i18n-context';

interface TopHeaderProps {
  pendingApprovals?: PendingApprovalAlertDto[];
  operationalNotifications?: OperationalNotificationDto[];
  sidebarCollapsed: boolean;
  syncStatus?: 'healthy' | 'syncing' | 'reconnecting';
  syncLabel?: string;
  onToggleDesktopSidebar: () => void;
  onToggleMobileSidebar: () => void;
  onOpenOperationalNotification?: (alert: OperationalNotificationDto) => void;
  onOpenPendingApproval?: (alert: PendingApprovalAlertDto) => void;
  onOpenProfile?: () => void;
  onOpenUsersAccess?: () => void;
}

export function TopHeader({
  pendingApprovals = [],
  operationalNotifications = [],
  sidebarCollapsed,
  syncStatus = 'healthy',
  syncLabel,
  onToggleDesktopSidebar,
  onToggleMobileSidebar,
  onOpenOperationalNotification,
  onOpenPendingApproval,
  onOpenProfile,
  onOpenUsersAccess,
}: TopHeaderProps) {
  const { user, logout, can } = useAuth();
  const { t } = useI18n();
  const [openMenu, setOpenMenu] = useState<'notifications' | 'profile' | null>(
    null,
  );
  const rightControlsRef = useRef<HTMLDivElement>(null);

  const initials = useMemo(() => {
    const name = user?.fullName ?? 'User';
    return (
      name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((p) => p[0]?.toUpperCase() ?? '')
        .join('') || 'U'
    );
  }, [user?.fullName]);

  const canOpenAdmin = can('users', 'VIEW') || can('roles', 'VIEW');
  const totalBellCount =
    operationalNotifications.length + pendingApprovals.length;

  useEffect(() => {
    function handleOutsideClick(event: MouseEvent) {
      if (
        rightControlsRef.current &&
        !rightControlsRef.current.contains(event.target as Node)
      ) {
        setOpenMenu(null);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpenMenu(null);
      }
    }

    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  return (
    <header className="h-16 bg-white/95 backdrop-blur-md border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4 shrink-0 z-30">
      {/* Left: Enterprise Sidebar Panel Toggle (Desktop) & Drawer Trigger (Mobile) */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onToggleDesktopSidebar}
          title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="hidden lg:inline-flex items-center justify-center w-9 h-9 rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors"
        >
          {sidebarCollapsed ? (
            <PanelLeftOpen className="w-5 h-5" />
          ) : (
            <PanelLeftClose className="w-5 h-5" />
          )}
        </button>

        <button
          type="button"
          onClick={onToggleMobileSidebar}
          aria-label="Open navigation menu"
          className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors"
        >
          <Menu className="w-5 h-5" />
        </button>
      </div>

      {/* Right: Sync Status + Language Switcher + Real Notification Bell + Account Profile */}
      <div
        ref={rightControlsRef}
        className="flex items-center gap-2 sm:gap-3 shrink-0"
      >
        <div
          className={`hidden md:flex items-center gap-2 px-3 py-1.5 rounded-full border text-xs font-semibold transition-colors ${
            syncStatus === 'reconnecting'
              ? 'bg-amber-50 border-amber-200 text-amber-800'
              : syncStatus === 'syncing'
                ? 'bg-sky-50 border-sky-200 text-sky-700'
                : 'bg-emerald-50 border-emerald-200 text-emerald-700'
          }`}
        >
          {syncStatus === 'healthy' ? (
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
          ) : (
            <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
          )}
          <span>
            {syncStatus === 'reconnecting'
              ? (syncLabel ?? t('header.syncReconnecting'))
              : syncStatus === 'syncing'
                ? t('header.syncSyncing')
                : t('header.syncHealthy')}
          </span>
        </div>

        {/* Per-User Global Language Switcher (ID / EN / 日本語) */}
        <LanguageSwitcher />

        {/* Real Notification Bell Dropdown */}
        <div className="relative">
          <button
            type="button"
            onClick={() =>
              setOpenMenu((prev) =>
                prev === 'notifications' ? null : 'notifications',
              )
            }
            aria-label="Notifications"
            className={`relative w-9 h-9 rounded-xl flex items-center justify-center transition-colors ${
              openMenu === 'notifications'
                ? 'bg-slate-100 text-slate-900'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <Bell className="w-4 h-4" />
            {totalBellCount > 0 && (
              <span className="absolute top-1 right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-rose-500 text-white text-[9px] font-bold flex items-center justify-center ring-2 ring-white">
                {totalBellCount}
              </span>
            )}
          </button>

          {openMenu === 'notifications' && (
            <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white border border-slate-200 rounded-2xl shadow-xl overflow-hidden z-50 animate-fade-in-up">
              <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
                <div>
                  <p className="text-xs font-bold text-slate-900">
                    {t('header.notificationsTitle')}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {t('header.notificationsSubtitle')}
                  </p>
                </div>
                <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-bold">
                  {totalBellCount} {t('header.activeCount')}
                </span>
              </div>

              <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                {pendingApprovals.length > 0 && (
                  <div className="bg-amber-50/40">
                    <div className="px-4 py-1.5 bg-amber-100/60 text-[10px] font-extrabold uppercase tracking-wider text-amber-900 flex items-center justify-between">
                      <span>{t('header.pendingYourApproval')}</span>
                      <span>{pendingApprovals.length}</span>
                    </div>
                    <div className="divide-y divide-amber-100">
                      {pendingApprovals.map((appr) => (
                        <button
                          key={appr.requestId}
                          type="button"
                          onClick={() => {
                            setOpenMenu(null);
                            onOpenPendingApproval?.(appr);
                          }}
                          className="w-full px-4 py-3 text-left hover:bg-amber-50 transition-colors flex items-start gap-3"
                        >
                          <span className="w-8 h-8 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0 mt-0.5">
                            <GitBranch className="w-4 h-4" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-1.5">
                              <p className="text-xs font-extrabold text-slate-900 truncate">
                                {appr.documentNo}
                              </p>
                              <span className="px-1.5 py-0.5 rounded bg-amber-200/70 text-amber-950 text-[9px] font-bold shrink-0">
                                Step {appr.currentStepOrder}/{appr.totalSteps}
                              </span>
                            </div>
                            <p className="text-[11px] font-semibold text-amber-900 truncate mt-0.5">
                              {appr.currentStepLabel} ·{' '}
                              {appr.module.replace('_', ' ')}
                            </p>
                            <p className="text-[10.5px] text-slate-500 truncate">
                              {appr.documentSummary} · oleh{' '}
                              {appr.submittedByName}
                            </p>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {totalBellCount === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500">
                    {t('header.noNotifications')}
                  </div>
                ) : (
                  operationalNotifications.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setOpenMenu(null);
                        onOpenOperationalNotification?.(item);
                      }}
                      className="w-full px-4 py-3 text-left hover:bg-slate-50 transition-colors flex items-start gap-3"
                    >
                      <span
                        className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                          item.type === 'SO_AWAITING_DO'
                            ? 'bg-sky-50 text-sky-600'
                            : item.type === 'DO_PENDING_DISPATCH'
                              ? 'bg-emerald-50 text-emerald-600'
                              : item.severity === 'danger'
                                ? 'bg-rose-50 text-rose-600'
                                : 'bg-amber-50 text-amber-600'
                        }`}
                      >
                        {item.type === 'SO_AWAITING_DO' ? (
                          <ClipboardCheck className="w-4 h-4" />
                        ) : item.type === 'DO_PENDING_DISPATCH' ? (
                          <Truck className="w-4 h-4" />
                        ) : (
                          <ShieldAlert className="w-4 h-4" />
                        )}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-slate-900 truncate">
                          {item.title}
                        </p>
                        <p className="text-[11px] text-slate-500 truncate mt-0.5">
                          {item.description}
                        </p>
                      </div>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* Borderless Account Profile Dropdown */}
        <div className="relative">
          <button
            type="button"
            onClick={() =>
              setOpenMenu((prev) => (prev === 'profile' ? null : 'profile'))
            }
            className={`flex items-center gap-2.5 px-2 py-1.5 rounded-xl transition-colors ${
              openMenu === 'profile'
                ? 'bg-slate-100'
                : 'hover:bg-slate-100/80'
            }`}
          >
            <div className="w-8 h-8 rounded-full bg-slate-900 text-white font-bold text-[11px] flex items-center justify-center shrink-0">
              {initials}
            </div>
            <div className="hidden sm:block text-left leading-tight">
              <p className="text-xs font-bold text-slate-900">
                {user?.fullName ?? 'User'}
              </p>
              <p className="text-[10px] text-slate-500">
                {user?.roleName ?? 'Member'}
              </p>
            </div>
            <ChevronDown
              className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-200 ${
                openMenu === 'profile' ? 'rotate-180' : ''
              }`}
            />
          </button>

          {openMenu === 'profile' && (
            <div className="absolute right-0 mt-2 w-60 bg-white border border-slate-200 rounded-2xl shadow-xl overflow-hidden z-50 animate-fade-in-up">
              <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/70">
                <p className="text-xs font-bold text-slate-900 truncate">
                  {user?.fullName ?? 'User'}
                </p>
                <p className="text-[11px] text-slate-500 font-mono truncate">
                  {user?.email ?? '-'}
                </p>
                <span className="mt-1.5 inline-block px-2 py-0.5 rounded-full bg-slate-200/80 text-slate-700 text-[10px] font-semibold">
                  {user?.roleName ?? 'Member'}
                </span>
              </div>

              <div className="p-1.5 space-y-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setOpenMenu(null);
                    onOpenProfile?.();
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-slate-700 hover:bg-slate-100 font-medium transition-colors"
                >
                  <User className="w-3.5 h-3.5 text-slate-400" />
                  {t('auth.myProfile')}
                </button>
                {canOpenAdmin && onOpenUsersAccess && (
                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenu(null);
                      onOpenUsersAccess();
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-slate-700 hover:bg-slate-100 font-medium transition-colors"
                  >
                    <ShieldCheck className="w-3.5 h-3.5 text-slate-400" />
                    {t('auth.usersAccess')}
                  </button>
                )}
                <div className="my-1 border-t border-slate-100" />
                <button
                  type="button"
                  onClick={() => {
                    setOpenMenu(null);
                    logout();
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-rose-600 hover:bg-rose-50 font-semibold transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  {t('auth.signOut')}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
