'use client';

import type { RbacModule } from '@apexfleet/shared-types';
import {
  BookOpen,
  Boxes,
  Building2,
  CalendarRange,
  ClipboardCheck,
  Clock,
  FileSpreadsheet,
  FileText,
  FolderKanban,
  LayoutDashboard,
  Package,
  Receipt,
  Ruler,
  ShieldCheck,
  SlidersHorizontal,
  Truck,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { memo, useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/lib/auth/auth-context';
import { useCompanySettings } from '@/lib/company/company-settings-context';
import { useI18n } from '@/lib/i18n/i18n-context';
import type { TranslationKey } from '@/lib/i18n/translations';
import { ERP_ROUTES } from '@/lib/routing/routes';

interface NavItemDef {
  href: string;
  matchPrefixes: string[];
  labelKey: TranslationKey;
  icon: LucideIcon;
  requiredModules: RbacModule[];
}

interface NavGroupDef {
  titleKey: TranslationKey;
  items: NavItemDef[];
}

const NAV_GROUPS: NavGroupDef[] = [
  {
    titleKey: 'nav.group.overview',
    items: [
      {
        href: ERP_ROUTES.dashboard,
        matchPrefixes: ['/dashboard'],
        labelKey: 'nav.dashboard',
        icon: LayoutDashboard,
        requiredModules: ['dashboard'],
      },
    ],
  },
  {
    titleKey: 'nav.group.masterData',
    items: [
      {
        href: ERP_ROUTES.equipment,
        matchPrefixes: ['/master/equipment'],
        labelKey: 'nav.equipment',
        icon: Truck,
        requiredModules: ['equipment'],
      },
      {
        href: ERP_ROUTES.categories,
        matchPrefixes: ['/master/categories'],
        labelKey: 'nav.categories',
        icon: FolderKanban,
        requiredModules: ['categories'],
      },
      {
        href: ERP_ROUTES.parties,
        matchPrefixes: ['/master/parties'],
        labelKey: 'nav.parties',
        icon: Users,
        requiredModules: ['parties'],
      },
      {
        href: ERP_ROUTES.rates,
        matchPrefixes: ['/master/rates'],
        labelKey: 'nav.rates',
        icon: SlidersHorizontal,
        requiredModules: ['rates'],
      },
      {
        href: ERP_ROUTES.uoms,
        matchPrefixes: ['/master/uoms'],
        labelKey: 'nav.uoms',
        icon: Ruler,
        requiredModules: ['uoms'],
      },
      {
        href: ERP_ROUTES.products,
        matchPrefixes: ['/master/products'],
        labelKey: 'nav.products',
        icon: Package,
        requiredModules: ['products'],
      },
    ],
  },
  {
    titleKey: 'nav.group.commercialOps',
    items: [
      {
        href: ERP_ROUTES.quotations,
        matchPrefixes: ['/quotations'],
        labelKey: 'nav.quotations',
        icon: FileText,
        requiredModules: ['quotations'],
      },
      {
        href: ERP_ROUTES.salesOrders,
        matchPrefixes: ['/sales-orders'],
        labelKey: 'nav.salesOrders',
        icon: ClipboardCheck,
        requiredModules: ['sales_orders'],
      },
      {
        href: ERP_ROUTES.bookings,
        matchPrefixes: ['/bookings'],
        labelKey: 'nav.bookings',
        icon: CalendarRange,
        requiredModules: ['bookings'],
      },
      {
        href: ERP_ROUTES.deliveryOrders,
        matchPrefixes: ['/delivery-orders'],
        labelKey: 'nav.deliveryOrders',
        icon: Truck,
        requiredModules: ['delivery_orders'],
      },
      {
        href: ERP_ROUTES.timesheets,
        matchPrefixes: ['/timesheets'],
        labelKey: 'nav.timesheets',
        icon: Clock,
        requiredModules: ['timesheets'],
      },
    ],
  },
  {
    titleKey: 'nav.group.financeBilling',
    items: [
      {
        href: ERP_ROUTES.invoices,
        matchPrefixes: ['/invoices'],
        labelKey: 'nav.invoices',
        icon: Receipt,
        requiredModules: ['invoices'],
      },
      {
        href: ERP_ROUTES.accounting,
        matchPrefixes: ['/accounting'],
        labelKey: 'nav.accounting',
        icon: BookOpen,
        requiredModules: ['accounting'],
      },
      {
        href: ERP_ROUTES.detailRevenue,
        matchPrefixes: ['/reports/detail-revenue'],
        labelKey: 'nav.detailRevenue',
        icon: FileSpreadsheet,
        requiredModules: ['detail_revenue'],
      },
    ],
  },
  {
    titleKey: 'nav.group.administration',
    items: [
      {
        href: ERP_ROUTES.adminUsers,
        matchPrefixes: ['/admin/users', '/admin/roles', '/admin/approvals'],
        labelKey: 'nav.usersAccess',
        icon: ShieldCheck,
        requiredModules: ['users', 'roles'],
      },
      {
        href: ERP_ROUTES.adminCompany,
        matchPrefixes: ['/admin/company'],
        labelKey: 'nav.companySettings',
        icon: Building2,
        requiredModules: ['roles'],
      },
    ],
  },
];

interface EnterpriseSidebarProps {
  collapsed: boolean;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export const EnterpriseSidebar = memo(function EnterpriseSidebar({
  collapsed,
  mobileOpen,
  onCloseMobile,
}: EnterpriseSidebarProps) {
  const { can } = useAuth();
  const { settings, logoUrl } = useCompanySettings();
  const { t } = useI18n();
  const pathname = usePathname() ?? '';
  const [optimisticHref, setOptimisticHref] = useState<string | null>(null);

  useEffect(() => {
    setOptimisticHref(null);
  }, [pathname]);

  const effectivePath = optimisticHref ?? pathname;
  const desktopWidthClass = collapsed ? 'lg:w-[72px]' : 'lg:w-64';
  const mobileTranslateClass = mobileOpen
    ? 'translate-x-0'
    : '-translate-x-full';

  const navItemClass = (active: boolean) =>
    `w-full flex items-center ${
      collapsed ? 'lg:justify-center lg:px-0' : ''
    } gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold transition-colors ${
      active
        ? 'bg-slate-900 text-white shadow-sm'
        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
    }`;

  const visibleGroups = useMemo(
    () =>
      NAV_GROUPS.map((group) => ({
        ...group,
        items: group.items.filter((item) =>
          item.requiredModules.some((mod) => can(mod, 'VIEW')),
        ),
      })).filter((group) => group.items.length > 0),
    [can],
  );

  return (
    <>
      <div
        onClick={onCloseMobile}
        className={`fixed inset-0 bg-slate-900/35 backdrop-blur-[2px] z-40 lg:hidden transition-opacity duration-300 ${
          mobileOpen
            ? 'opacity-100 pointer-events-auto'
            : 'opacity-0 pointer-events-none'
        }`}
      />

      <aside
        className={`fixed inset-y-0 left-0 z-50 lg:static lg:z-auto h-full w-64 ${desktopWidthClass} bg-white border-r border-slate-200 flex flex-col transition-[width,transform] duration-300 ease-in-out lg:translate-x-0 shrink-0 ${mobileTranslateClass}`}
      >
        {/* Brand Header */}
        <div
          className={`h-16 border-b border-slate-200 flex items-center shrink-0 transition-all duration-300 ${
            collapsed
              ? 'lg:justify-center lg:px-0 px-4 justify-between'
              : 'px-4 justify-between'
          }`}
        >
          <Link
            href={ERP_ROUTES.dashboard}
            onClick={onCloseMobile}
            className="flex items-center gap-2.5 min-w-0"
          >
            {logoUrl ? (
              <div className="w-9 h-9 rounded-xl bg-white border border-slate-200 flex items-center justify-center shrink-0 overflow-hidden p-1 shadow-xs">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={logoUrl}
                  alt={settings.shortName || settings.companyName}
                  className="w-full h-full object-contain"
                />
              </div>
            ) : (
              <div className="w-9 h-9 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0 shadow-sm">
                <Boxes className="w-5 h-5" />
              </div>
            )}
            <div
              className={`min-w-0 overflow-hidden transition-all duration-200 ${
                collapsed ? 'lg:hidden' : 'block'
              }`}
            >
              <p className="text-sm font-extrabold tracking-tight text-slate-900 truncate">
                {settings.shortName || settings.companyName}
              </p>
              <p className="text-[10px] font-semibold text-slate-400 truncate">
                {settings.tagline || 'Enterprise RMS'}
              </p>
            </div>
          </Link>

          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close sidebar"
            className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* RBAC-Filtered Navigation Links (Native Next.js App Router) */}
        <nav className="flex-1 overflow-y-auto overflow-x-hidden px-2.5 py-4 space-y-5">
          {visibleGroups.map((group) => (
            <div key={group.titleKey}>
              {!collapsed && (
                <p className="px-3 mb-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  {t(group.titleKey)}
                </p>
              )}
              <div className="space-y-1">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const label = t(item.labelKey);
                  const isActive = item.matchPrefixes.some(
                    (prefix) =>
                      effectivePath === prefix ||
                      effectivePath.startsWith(`${prefix}/`),
                  );
                  const resolvedHref =
                    item.href === ERP_ROUTES.adminUsers &&
                    !can('users', 'VIEW') &&
                    can('roles', 'VIEW')
                      ? ERP_ROUTES.adminRoles
                      : item.href;

                  return (
                    <Link
                      key={item.href}
                      href={resolvedHref}
                      prefetch
                      title={label}
                      onClick={(e) => {
                        if (
                          !e.metaKey &&
                          !e.ctrlKey &&
                          !e.shiftKey &&
                          !e.altKey &&
                          e.button === 0 &&
                          resolvedHref !== pathname
                        ) {
                          setOptimisticHref(resolvedHref);
                        }
                        onCloseMobile();
                      }}
                      className={navItemClass(isActive)}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span
                        className={`flex-1 text-left truncate ${
                          collapsed ? 'lg:hidden' : ''
                        }`}
                      >
                        {label}
                      </span>
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* Minimal System Footer */}
        <div className="p-3 border-t border-slate-200 shrink-0">
          <div
            className={`flex items-center ${
              collapsed ? 'lg:justify-center' : 'justify-between'
            } px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-200/80`}
            title="System Online — ApexFleet RMS v1.0"
          >
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
              <span
                className={`text-[11px] font-semibold text-slate-600 truncate ${
                  collapsed ? 'lg:hidden' : ''
                }`}
              >
                {t('nav.fleetCoreOnline')}
              </span>
            </div>
            <span
              className={`text-[10px] font-bold text-slate-400 ${
                collapsed ? 'lg:hidden' : ''
              }`}
            >
              v1.0
            </span>
          </div>
        </div>
      </aside>
    </>
  );
});
