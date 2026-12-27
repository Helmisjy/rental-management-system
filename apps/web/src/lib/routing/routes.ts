import type {
  PendingApprovalAlertDto,
  RbacAction,
  RbacModule,
} from '@apexfleet/shared-types';
import { encodeEntityUrlId } from './url-id';

export const ERP_ROUTES = {
  dashboard: '/dashboard',
  equipment: '/master/equipment',
  equipmentDetail: (id: string) =>
    `/master/equipment/${encodeEntityUrlId('eq', id)}`,
  categories: '/master/categories',
  parties: '/master/parties',
  rates: '/master/rates',
  uoms: '/master/uoms',
  products: '/master/products',
  quotations: '/quotations',
  quotationNew: '/quotations/new',
  quotationDetail: (id: string) =>
    `/quotations/${encodeEntityUrlId('qt', id)}`,
  salesOrders: '/sales-orders',
  salesOrderDetail: (id: string) =>
    `/sales-orders/${encodeEntityUrlId('so', id)}`,
  bookings: '/bookings',
  deliveryOrders: '/delivery-orders',
  deliveryOrdersPending: '/delivery-orders?queue=pending',
  timesheets: '/timesheets',
  timesheetDetail: (id: string) =>
    `/timesheets/${encodeEntityUrlId('ts', id)}`,
  invoices: '/invoices',
  invoiceDetail: (id: string) => `/invoices/${encodeEntityUrlId('inv', id)}`,
  accounting: '/accounting/gl',
  detailRevenue: '/reports/detail-revenue',
  adminUsers: '/admin/users',
  adminRoles: '/admin/roles',
  adminApprovals: '/admin/approvals',
  adminCompany: '/admin/company',
} as const;

const ORDERED_FALLBACK_ROUTES: Array<{
  href: string;
  modules: RbacModule[];
}> = [
  { href: ERP_ROUTES.dashboard, modules: ['dashboard'] },
  { href: ERP_ROUTES.quotations, modules: ['quotations'] },
  { href: ERP_ROUTES.salesOrders, modules: ['sales_orders'] },
  { href: ERP_ROUTES.deliveryOrders, modules: ['delivery_orders'] },
  { href: ERP_ROUTES.timesheets, modules: ['timesheets'] },
  { href: ERP_ROUTES.bookings, modules: ['bookings'] },
  { href: ERP_ROUTES.invoices, modules: ['invoices'] },
  { href: ERP_ROUTES.accounting, modules: ['accounting'] },
  { href: ERP_ROUTES.detailRevenue, modules: ['detail_revenue'] },
  { href: ERP_ROUTES.equipment, modules: ['equipment'] },
  { href: ERP_ROUTES.categories, modules: ['categories'] },
  { href: ERP_ROUTES.parties, modules: ['parties'] },
  { href: ERP_ROUTES.rates, modules: ['rates'] },
  { href: ERP_ROUTES.uoms, modules: ['uoms'] },
  { href: ERP_ROUTES.products, modules: ['products'] },
  { href: ERP_ROUTES.adminUsers, modules: ['users'] },
  { href: ERP_ROUTES.adminRoles, modules: ['roles'] },
];

export function getFirstAllowedRoute(
  can: (module: RbacModule, action: RbacAction) => boolean,
): string {
  const matched = ORDERED_FALLBACK_ROUTES.find((entry) =>
    entry.modules.some((mod) => can(mod, 'VIEW')),
  );
  return matched?.href ?? ERP_ROUTES.dashboard;
}

export function resolveApprovalAlertHref(
  alert: PendingApprovalAlertDto,
): string {
  switch (alert.module) {
    case 'QUOTATION':
      return ERP_ROUTES.quotationDetail(alert.documentId);
    case 'SALES_ORDER':
      return ERP_ROUTES.salesOrderDetail(alert.documentId);
    case 'DELIVERY_ORDER':
      return ERP_ROUTES.deliveryOrdersPending;
    case 'TIMESHEET':
      return ERP_ROUTES.timesheetDetail(alert.documentId);
    case 'INVOICE':
      return ERP_ROUTES.invoiceDetail(alert.documentId);
  }
}
