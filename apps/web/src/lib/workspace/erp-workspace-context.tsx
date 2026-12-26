'use client';

import type {
  AccountingPeriodDto,
  ApprovalConfigDto,
  ApprovalModule,
  CoaDto,
  CreateAllocationPayload,
  CreateDeliveryOrderPayload,
  CreateEquipmentCategoryPayload,
  CreateEquipmentPayload,
  CreatePartyPayload,
  CreateProductPayload,
  CreateQuotationPayload,
  CreateReferenceRatePayload,
  CreateRolePayload,
  CreateUomPayload,
  CreateUserPayload,
  DashboardSummaryDto,
  DeliverOrderPayload,
  DeliveryOrderDto,
  EquipmentAllocationDto,
  EquipmentCategoryDto,
  EquipmentDto,
  ExtendTimesheetPayload,
  GenerateInvoicePayload,
  GenerateTimesheetPayload,
  InvoiceDto,
  InviteUserPayload,
  JournalEntryDto,
  OperationalNotificationDto,
  PartyDto,
  PendingApprovalAlertDto,
  ProductDto,
  QuotationDto,
  RbacModule,
  ReferenceRateDto,
  ReturnOrderPayload,
  RoleDto,
  SalesOrderDto,
  SaveApprovalConfigPayload,
  TimesheetHeaderDto,
  UomDto,
  UpdateEquipmentCategoryPayload,
  UpdateEquipmentPayload,
  UpdatePartyPayload,
  UpdateProductPayload,
  UpdateQuotationPayload,
  UpdateReferenceRatePayload,
  UpdateRolePayload,
  UpdateSalesOrderPayload,
  UpdateTimesheetPayload,
  UpdateUomPayload,
  UpdateUserPayload,
  UserDto,
} from '@apexfleet/shared-types';
import { usePathname, useRouter } from 'next/navigation';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { DrawerTabKey } from '@/components/equipment/EquipmentDetailDrawer';
import {
  fetchApprovalConfigs,
  fetchPendingMyApprovals,
  saveApprovalConfig,
  submitDocumentApproval,
} from '@/lib/api/approval.api';
import {
  createRoleRequest,
  createUserRequest,
  deleteRoleRequest,
  deleteUserRequest,
  fetchRoles,
  fetchUsers,
  inviteUserRequest,
  resendUserInviteRequest,
  resetUserPasswordRequest,
  updateRoleRequest,
  updateUserRequest,
} from '@/lib/api/auth.api';
import {
  createAllocation,
  fetchAllocationList,
  releaseAllocation,
} from '@/lib/api/booking.api';
import {
  createCategory,
  deleteCategory,
  fetchCategoryList,
  updateCategory,
} from '@/lib/api/category.api';
import {
  approveInvoice,
  approveQuotation,
  approveTimesheet,
  confirmSalesOrder,
  convertQuotationToSalesOrder,
  createDeliveryOrder,
  createParty,
  createProduct,
  createQuotation,
  createReferenceRate,
  createUom,
  deleteInvoice,
  deleteParty,
  deleteProduct,
  deleteQuotation,
  deleteReferenceRate,
  deleteTimesheet,
  deleteUom,
  deliverOrder,
  extendTimesheetDate,
  fetchAccountingPeriods,
  fetchCoaList,
  fetchDeliveryOrderById,
  fetchDeliveryOrderList,
  fetchInvoiceList,
  fetchJournalList,
  fetchPartyList,
  fetchProductList,
  fetchQuotationList,
  fetchReferenceRateList,
  fetchSalesOrderList,
  fetchTimesheetList,
  fetchUomList,
  generateInvoice,
  generateTimesheet,
  rejectQuotation,
  returnOrder,
  submitQuotation,
  submitTimesheet,
  toggleAccountingPeriodStatus,
  updateParty,
  updateProduct,
  updateQuotation,
  updateReferenceRate,
  updateSalesOrder,
  updateTimesheet,
  updateUom,
} from '@/lib/api/commercial.api';
import {
  createEquipment,
  deleteEquipment,
  fetchDashboardSummary,
  fetchEquipmentList,
  fetchOperationalNotifications,
  renewEquipmentSia,
  updateEquipment,
} from '@/lib/api/equipment.api';
import { useAuth } from '@/lib/auth/auth-context';
import { ERP_ROUTES } from '@/lib/routing/routes';

export interface ToastState {
  message: string;
  variant: 'success' | 'error';
}

export type ResourceKey =
  | 'fleet'
  | 'categories'
  | 'parties'
  | 'rates'
  | 'uoms'
  | 'products'
  | 'deliveryOrders'
  | 'timesheets'
  | 'invoices'
  | 'coas'
  | 'accountingPeriods'
  | 'journals'
  | 'quotations'
  | 'salesOrders'
  | 'allocations'
  | 'summary'
  | 'users'
  | 'roles'
  | 'approvalConfigs';

export const RESOURCE_REQUIRED_MODULE: Record<ResourceKey, RbacModule> = {
  fleet: 'equipment',
  categories: 'categories',
  parties: 'parties',
  rates: 'rates',
  uoms: 'uoms',
  products: 'products',
  deliveryOrders: 'delivery_orders',
  timesheets: 'timesheets',
  invoices: 'invoices',
  coas: 'accounting',
  accountingPeriods: 'accounting',
  journals: 'accounting',
  quotations: 'quotations',
  salesOrders: 'sales_orders',
  allocations: 'bookings',
  summary: 'dashboard',
  users: 'users',
  roles: 'roles',
  approvalConfigs: 'roles',
};

function upsertById<T extends { id: string }>(list: T[], item: T): T[] {
  const idx = list.findIndex((x) => x.id === item.id);
  if (idx === -1) return [item, ...list];
  const next = list.slice();
  next[idx] = item;
  return next;
}

function removeById<T extends { id: string }>(list: T[], id: string): T[] {
  return list.filter((x) => x.id !== id);
}

interface ErpWorkspaceContextValue {
  // Cached Resources
  fleet: EquipmentDto[];
  categories: EquipmentCategoryDto[];
  parties: PartyDto[];
  customers: PartyDto[];
  rates: ReferenceRateDto[];
  uoms: UomDto[];
  products: ProductDto[];
  deliveryOrders: DeliveryOrderDto[];
  timesheets: TimesheetHeaderDto[];
  invoices: InvoiceDto[];
  coas: CoaDto[];
  accountingPeriods: AccountingPeriodDto[];
  journals: JournalEntryDto[];
  quotations: QuotationDto[];
  salesOrders: SalesOrderDto[];
  allocations: EquipmentAllocationDto[];
  summary: DashboardSummaryDto | null;
  users: UserDto[];
  roles: RoleDto[];
  approvalConfigs: ApprovalConfigDto[];
  pendingApprovals: PendingApprovalAlertDto[];
  operationalNotifications: OperationalNotificationDto[];

  // Sync & Loading State
  loadedKeys: Set<ResourceKey>;
  activeLoadingKeys: Set<ResourceKey>;
  retryingAttempt: number;
  headerSyncStatus: 'healthy' | 'syncing' | 'reconnecting';
  headerSyncLabel: string;
  refreshResources: (keys: ResourceKey[], force?: boolean) => Promise<void>;
  refreshPendingApprovals: () => Promise<void>;
  refreshOperationalNotifications: () => Promise<void>;
  syncEquipmentInCache: (unit: EquipmentDto) => void;
  isModuleMatrixActive: (mod: ApprovalModule) => boolean;

  // Toast
  toast: ToastState | null;
  showToast: (message: string, variant?: 'success' | 'error') => void;

  // Global Modals & Drawers State/Triggers
  selectedEquipment: EquipmentDto | null;
  equipmentDrawerTab: DrawerTabKey;
  openEquipmentDrawer: (unit: EquipmentDto, tab?: DrawerTabKey) => void;
  closeEquipmentDrawer: () => void;

  equipmentFormOpen: boolean;
  editingEquipment: EquipmentDto | null;
  submittingEquipment: boolean;
  openEquipmentForm: (unit?: EquipmentDto | null) => void;
  closeEquipmentForm: () => void;

  deletingEquipmentTarget: EquipmentDto | null;
  deletingEquipment: boolean;
  openDeleteEquipment: (unit: EquipmentDto) => void;
  closeDeleteEquipment: () => void;
  renewingSia: boolean;

  detailDoTarget: DeliveryOrderDto | null;
  deliverTarget: DeliveryOrderDto | null;
  returnTarget: DeliveryOrderDto | null;
  submittingDo: boolean;
  openDeliveryOrderDetail: (targetOrId: DeliveryOrderDto | string) => Promise<void>;
  closeDeliveryOrderDetail: () => void;
  openDeliverOrder: (doItem: DeliveryOrderDto) => void;
  closeDeliverOrder: () => void;
  openReturnOrder: (doItem: DeliveryOrderDto) => void;
  closeReturnOrder: () => void;

  previewQuotation: QuotationDto | null;
  openQuotationPrint: (qt: QuotationDto) => void;
  closeQuotationPrint: () => void;

  previewInvoice: InvoiceDto | null;
  openInvoicePrint: (inv: InvoiceDto) => void;
  closeInvoicePrint: () => void;

  profileModalOpen: boolean;
  openProfileModal: () => void;
  closeProfileModal: () => void;

  // Cross-module Navigation Helpers
  goToQuotation: (id: string) => void;
  goToSalesOrder: (id: string) => void;
  goToTimesheet: (id: string) => void;
  goToInvoice: (id: string) => void;
  goToEquipment: (id: string) => void;

  // Submitting Flags
  submittingQuotation: boolean;
  submittingSalesOrder: boolean;
  submittingTs: boolean;
  submittingInv: boolean;
  submittingAdmin: boolean;

  // Domain CRUD & Workflow Actions
  handleCreateEquipment: (payload: CreateEquipmentPayload) => Promise<EquipmentDto>;
  handleUpdateEquipment: (
    id: string,
    payload: UpdateEquipmentPayload,
  ) => Promise<EquipmentDto>;
  handleRenewSia: (unit: EquipmentDto) => Promise<void>;
  handleConfirmDeleteEquipment: (unit: EquipmentDto) => Promise<void>;

  handleCreateCategory: (
    payload: CreateEquipmentCategoryPayload,
  ) => Promise<EquipmentCategoryDto>;
  handleUpdateCategory: (
    id: string,
    payload: UpdateEquipmentCategoryPayload,
  ) => Promise<EquipmentCategoryDto>;
  handleDeleteCategory: (category: EquipmentCategoryDto) => Promise<void>;

  handleCreateParty: (payload: CreatePartyPayload) => Promise<PartyDto>;
  handleUpdateParty: (id: string, payload: UpdatePartyPayload) => Promise<PartyDto>;
  handleDeleteParty: (party: PartyDto) => Promise<void>;

  handleCreateRate: (payload: CreateReferenceRatePayload) => Promise<ReferenceRateDto>;
  handleUpdateRate: (
    id: string,
    payload: UpdateReferenceRatePayload,
  ) => Promise<ReferenceRateDto>;
  handleDeleteRate: (rate: ReferenceRateDto) => Promise<void>;

  handleCreateUom: (payload: CreateUomPayload) => Promise<UomDto>;
  handleUpdateUom: (id: string, payload: UpdateUomPayload) => Promise<UomDto>;
  handleDeleteUom: (uom: UomDto) => Promise<void>;

  handleCreateProduct: (payload: CreateProductPayload) => Promise<ProductDto>;
  handleUpdateProduct: (
    id: string,
    payload: UpdateProductPayload,
  ) => Promise<ProductDto>;
  handleDeleteProduct: (product: ProductDto) => Promise<void>;

  handleCreateQuotation: (payload: CreateQuotationPayload) => Promise<QuotationDto>;
  handleUpdateQuotation: (
    id: string,
    payload: UpdateQuotationPayload,
  ) => Promise<QuotationDto>;
  handleSubmitQuotation: (qt: QuotationDto) => Promise<QuotationDto | null>;
  handleApproveQuotation: (qt: QuotationDto) => Promise<QuotationDto | null>;
  handleRejectQuotation: (qt: QuotationDto) => Promise<QuotationDto | null>;
  handleDeleteQuotation: (qt: QuotationDto) => Promise<boolean>;
  handleConvertToSalesOrder: (qt: QuotationDto) => Promise<SalesOrderDto | null>;

  handleUpdateSalesOrder: (
    id: string,
    payload: UpdateSalesOrderPayload,
  ) => Promise<SalesOrderDto>;
  handleConfirmSalesOrder: (so: SalesOrderDto) => Promise<SalesOrderDto | null>;

  handleCreateAllocation: (
    payload: CreateAllocationPayload,
  ) => Promise<EquipmentAllocationDto>;
  handleReleaseAllocation: (id: string, reason: string) => Promise<void>;

  handleCreateDo: (payload: CreateDeliveryOrderPayload) => Promise<DeliveryOrderDto>;
  handleDeliverOrder: (
    id: string,
    payload: DeliverOrderPayload,
  ) => Promise<DeliveryOrderDto>;
  handleReturnOrder: (
    id: string,
    payload: ReturnOrderPayload,
  ) => Promise<DeliveryOrderDto>;

  handleGenerateTimesheet: (
    payload: GenerateTimesheetPayload,
  ) => Promise<TimesheetHeaderDto>;
  handleUpdateTimesheet: (
    id: string,
    payload: UpdateTimesheetPayload,
  ) => Promise<TimesheetHeaderDto>;
  handleExtendTimesheet: (
    id: string,
    payload: ExtendTimesheetPayload,
  ) => Promise<TimesheetHeaderDto>;
  handleSubmitTimesheet: (ts: TimesheetHeaderDto) => Promise<TimesheetHeaderDto | null>;
  handleApproveTimesheet: (ts: TimesheetHeaderDto) => Promise<TimesheetHeaderDto | null>;
  handleDeleteTimesheet: (ts: TimesheetHeaderDto) => Promise<boolean>;

  handleGenerateInvoice: (payload: GenerateInvoicePayload) => Promise<InvoiceDto>;
  handleApproveInvoice: (inv: InvoiceDto) => Promise<InvoiceDto | null>;
  handleDeleteInvoice: (inv: InvoiceDto) => Promise<boolean>;

  handleTogglePeriod: (period: AccountingPeriodDto) => Promise<void>;

  handleInviteUser: (payload: InviteUserPayload) => Promise<void>;
  handleCreateUser: (payload: CreateUserPayload) => Promise<void>;
  handleResendInvite: (target: UserDto) => Promise<void>;
  handleUpdateUser: (id: string, payload: UpdateUserPayload) => Promise<void>;
  handleResetUserPassword: (id: string, newPassword: string) => Promise<void>;
  handleDeleteUser: (target: UserDto) => Promise<void>;
  handleCreateRole: (payload: CreateRolePayload) => Promise<void>;
  handleUpdateRole: (id: string, payload: UpdateRolePayload) => Promise<void>;
  handleDeleteRole: (target: RoleDto) => Promise<void>;
  handleSaveApprovalConfig: (
    module: ApprovalModule,
    payload: SaveApprovalConfigPayload,
  ) => Promise<void>;
  handleApprovalWorkflowChanged: (module: ApprovalModule) => Promise<void>;
}

const ErpWorkspaceContext = createContext<ErpWorkspaceContextValue | null>(null);

export function ErpWorkspaceProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname() ?? '';
  const { can, user: currentUser, refreshSession } = useAuth();

  // Resource Caches
  const [fleet, setFleet] = useState<EquipmentDto[]>([]);
  const [categories, setCategories] = useState<EquipmentCategoryDto[]>([]);
  const [parties, setParties] = useState<PartyDto[]>([]);
  const [rates, setRates] = useState<ReferenceRateDto[]>([]);
  const [uoms, setUoms] = useState<UomDto[]>([]);
  const [products, setProducts] = useState<ProductDto[]>([]);
  const [deliveryOrders, setDeliveryOrders] = useState<DeliveryOrderDto[]>([]);
  const [timesheets, setTimesheets] = useState<TimesheetHeaderDto[]>([]);
  const [invoices, setInvoices] = useState<InvoiceDto[]>([]);
  const [coas, setCoas] = useState<CoaDto[]>([]);
  const [accountingPeriods, setAccountingPeriods] = useState<
    AccountingPeriodDto[]
  >([]);
  const [journals, setJournals] = useState<JournalEntryDto[]>([]);
  const [quotations, setQuotations] = useState<QuotationDto[]>([]);
  const [salesOrders, setSalesOrders] = useState<SalesOrderDto[]>([]);
  const [allocations, setAllocations] = useState<EquipmentAllocationDto[]>([]);
  const [summary, setSummary] = useState<DashboardSummaryDto | null>(null);
  const [users, setUsers] = useState<UserDto[]>([]);
  const [roles, setRoles] = useState<RoleDto[]>([]);
  const [approvalConfigs, setApprovalConfigs] = useState<ApprovalConfigDto[]>(
    [],
  );
  const [pendingApprovals, setPendingApprovals] = useState<
    PendingApprovalAlertDto[]
  >([]);
  const [operationalNotifications, setOperationalNotifications] = useState<
    OperationalNotificationDto[]
  >([]);

  // Sync Engine Refs & State
  const loadedResourcesRef = useRef<Set<ResourceKey>>(new Set());
  const inflightRef = useRef<Map<ResourceKey, Promise<void>>>(new Map());
  const [loadedKeys, setLoadedKeys] = useState<Set<ResourceKey>>(
    () => new Set(),
  );
  const [activeLoadingKeys, setActiveLoadingKeys] = useState<Set<ResourceKey>>(
    () => new Set(),
  );
  const [retryingAttempt, setRetryingAttempt] = useState(0);

  // Toast
  const [toast, setToast] = useState<ToastState | null>(null);
  const showToast = useCallback(
    (message: string, variant: 'success' | 'error' = 'success') => {
      setToast({ message, variant });
      window.setTimeout(() => {
        setToast((prev) => (prev?.message === message ? null : prev));
      }, 3200);
    },
    [],
  );

  // Global Shell Modals State
  const [selectedEquipmentId, setSelectedEquipmentId] = useState<string | null>(
    null,
  );
  const [equipmentDrawerTab, setEquipmentDrawerTab] =
    useState<DrawerTabKey>('overview');
  const [equipmentFormOpen, setEquipmentFormOpen] = useState(false);
  const [editingEquipment, setEditingEquipment] = useState<EquipmentDto | null>(
    null,
  );
  const [submittingEquipment, setSubmittingEquipment] = useState(false);
  const [deletingEquipmentTarget, setDeletingEquipmentTarget] =
    useState<EquipmentDto | null>(null);
  const [deletingEquipment, setDeletingEquipment] = useState(false);
  const [renewingSia, setRenewingSia] = useState(false);

  const [detailDoTarget, setDetailDoTarget] = useState<DeliveryOrderDto | null>(
    null,
  );
  const [deliverTarget, setDeliverTarget] = useState<DeliveryOrderDto | null>(
    null,
  );
  const [returnTarget, setReturnTarget] = useState<DeliveryOrderDto | null>(
    null,
  );
  const [submittingDo, setSubmittingDo] = useState(false);

  const [previewQuotation, setPreviewQuotation] = useState<QuotationDto | null>(
    null,
  );
  const [previewInvoice, setPreviewInvoice] = useState<InvoiceDto | null>(null);
  const [profileModalOpen, setProfileModalOpen] = useState(false);

  // Submitting Flags
  const [submittingQuotation, setSubmittingQuotation] = useState(false);
  const [submittingSalesOrder, setSubmittingSalesOrder] = useState(false);
  const [submittingTs, setSubmittingTs] = useState(false);
  const [submittingInv, setSubmittingInv] = useState(false);
  const [submittingAdmin, setSubmittingAdmin] = useState(false);

  const runWithRetry = useCallback(async <T,>(fn: () => Promise<T>): Promise<T> => {
    const maxRetries = 2;
    let lastError: unknown;
    for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
      try {
        if (attempt > 0) {
          setRetryingAttempt(attempt + 1);
          await new Promise((resolve) => setTimeout(resolve, 1200 * attempt));
        }
        const res = await fn();
        if (attempt > 0) setRetryingAttempt(0);
        return res;
      } catch (err) {
        lastError = err;
      }
    }
    setRetryingAttempt(0);
    throw lastError;
  }, []);

  const refreshResources = useCallback(
    async (keys: ResourceKey[], force = true) => {
      const uniqueKeys = Array.from(new Set(keys)).filter(
        (k) =>
          can(RESOURCE_REQUIRED_MODULE[k], 'VIEW') &&
          (force || !loadedResourcesRef.current.has(k)),
      );
      if (uniqueKeys.length === 0) return;

      const fetchOne = (key: ResourceKey): Promise<void> => {
        if (!force) {
          const existing = inflightRef.current.get(key);
          if (existing) return existing;
        }
        setActiveLoadingKeys((prev) => {
          const next = new Set(prev);
          next.add(key);
          return next;
        });

        const run = (async () => {
          switch (key) {
            case 'fleet':
              setFleet(await runWithRetry(fetchEquipmentList));
              break;
            case 'categories':
              setCategories(await runWithRetry(fetchCategoryList));
              break;
            case 'parties':
              setParties(await runWithRetry(fetchPartyList));
              break;
            case 'rates':
              setRates(await runWithRetry(fetchReferenceRateList));
              break;
            case 'uoms':
              setUoms(await runWithRetry(fetchUomList));
              break;
            case 'products':
              setProducts(await runWithRetry(fetchProductList));
              break;
            case 'deliveryOrders':
              setDeliveryOrders(await runWithRetry(fetchDeliveryOrderList));
              break;
            case 'timesheets':
              setTimesheets(await runWithRetry(fetchTimesheetList));
              break;
            case 'invoices':
              setInvoices(await runWithRetry(fetchInvoiceList));
              break;
            case 'coas':
              setCoas(await runWithRetry(fetchCoaList));
              break;
            case 'accountingPeriods':
              setAccountingPeriods(await runWithRetry(fetchAccountingPeriods));
              break;
            case 'journals':
              setJournals(await runWithRetry(fetchJournalList));
              break;
            case 'quotations':
              setQuotations(await runWithRetry(fetchQuotationList));
              break;
            case 'salesOrders':
              setSalesOrders(await runWithRetry(fetchSalesOrderList));
              break;
            case 'allocations':
              setAllocations(await runWithRetry(() => fetchAllocationList()));
              break;
            case 'summary':
              setSummary(await runWithRetry(fetchDashboardSummary));
              break;
            case 'users':
              setUsers(await runWithRetry(fetchUsers));
              break;
            case 'roles':
              setRoles(await runWithRetry(fetchRoles));
              break;
            case 'approvalConfigs':
              setApprovalConfigs(await runWithRetry(fetchApprovalConfigs));
              break;
          }
          loadedResourcesRef.current.add(key);
          setLoadedKeys((prev) => {
            if (prev.has(key)) return prev;
            const next = new Set(prev);
            next.add(key);
            return next;
          });
        })().finally(() => {
          inflightRef.current.delete(key);
          setActiveLoadingKeys((prev) => {
            if (!prev.has(key)) return prev;
            const next = new Set(prev);
            next.delete(key);
            return next;
          });
        });

        inflightRef.current.set(key, run);
        return run;
      };

      await Promise.all(uniqueKeys.map(fetchOne));
    },
    [runWithRetry, can],
  );

  const refreshOperationalNotifications = useCallback(async () => {
    try {
      const list = await fetchOperationalNotifications();
      setOperationalNotifications(list);
    } catch {
      // Non-fatal bell alert refresh
    }
  }, []);

  const refreshPendingApprovals = useCallback(async () => {
    try {
      const [approvals, ops] = await Promise.all([
        fetchPendingMyApprovals(),
        fetchOperationalNotifications().catch(() => null),
      ]);
      setPendingApprovals(approvals);
      if (ops) setOperationalNotifications(ops);
    } catch {
      // Non-fatal bell alert refresh
    }
  }, []);

  const syncEquipmentInCache = useCallback((unit: EquipmentDto) => {
    setFleet((prev) => upsertById(prev, unit));
    void refreshOperationalNotifications();
  }, [refreshOperationalNotifications]);

  // Warm real-time notifications + approval matrix flags once per authenticated session
  useEffect(() => {
    void Promise.all([
      refreshPendingApprovals(),
      fetchApprovalConfigs()
        .then((cfgs) => setApprovalConfigs(cfgs))
        .catch(() => {
          // Non-fatal
        }),
    ]);
  }, [refreshPendingApprovals]);

  const isModuleMatrixActive = useCallback(
    (mod: ApprovalModule): boolean =>
      Boolean(
        approvalConfigs.find(
          (c) => c.module === mod && c.isActive && c.steps.length > 0,
        ),
      ),
    [approvalConfigs],
  );

  const customers = useMemo(
    () =>
      parties.filter(
        (p) => p.partyType === 'CUSTOMER' || p.partyType === 'BOTH',
      ),
    [parties],
  );

  // Keep open DO detail modal synced whenever deliveryOrders cache refreshes (e.g. approval state updates)
  useEffect(() => {
    setDetailDoTarget((prev) =>
      prev ? (deliveryOrders.find((d) => d.id === prev.id) ?? prev) : prev,
    );
  }, [deliveryOrders]);

  const selectedEquipment = useMemo(
    () => fleet.find((u) => u.id === selectedEquipmentId) ?? null,
    [fleet, selectedEquipmentId],
  );

  // Sync status pill
  const isSyncingAny = activeLoadingKeys.size > 0;
  const headerSyncStatus: 'healthy' | 'syncing' | 'reconnecting' =
    retryingAttempt > 0
      ? 'reconnecting'
      : isSyncingAny
        ? 'syncing'
        : 'healthy';
  const headerSyncLabel =
    retryingAttempt > 0
      ? `Reconnecting (Attempt ${retryingAttempt}/3)...`
      : isSyncingAny
        ? 'Syncing data...'
        : 'System Sync: Healthy';

  // Global Modal Helpers
  const openEquipmentDrawer = useCallback(
    (unit: EquipmentDto, tab: DrawerTabKey = 'overview') => {
      setSelectedEquipmentId(unit.id);
      setEquipmentDrawerTab(tab);
    },
    [],
  );

  const openEquipmentForm = useCallback((unit?: EquipmentDto | null) => {
    setEditingEquipment(unit ?? null);
    setEquipmentFormOpen(true);
  }, []);

  const openDeliveryOrderDetail = useCallback(
    async (targetOrId: DeliveryOrderDto | string) => {
      if (typeof targetOrId !== 'string') {
        setDetailDoTarget(targetOrId);
        return;
      }
      const inCache = deliveryOrders.find((d) => d.id === targetOrId);
      if (inCache) {
        setDetailDoTarget(inCache);
        return;
      }
      try {
        const fetched = await fetchDeliveryOrderById(targetOrId);
        setDetailDoTarget(fetched);
      } catch (err) {
        showToast(
          err instanceof Error
            ? err.message
            : 'Delivery Order terkait tidak ditemukan.',
          'error',
        );
      }
    },
    [deliveryOrders, showToast],
  );

  // Cross-module Navigation Helpers
  const goToQuotation = useCallback(
    (id: string) => router.push(ERP_ROUTES.quotationDetail(id)),
    [router],
  );
  const goToSalesOrder = useCallback(
    (id: string) => router.push(ERP_ROUTES.salesOrderDetail(id)),
    [router],
  );
  const goToTimesheet = useCallback(
    (id: string) => router.push(ERP_ROUTES.timesheetDetail(id)),
    [router],
  );
  const goToInvoice = useCallback(
    (id: string) => router.push(ERP_ROUTES.invoiceDetail(id)),
    [router],
  );
  const goToEquipment = useCallback(
    (id: string) => router.push(ERP_ROUTES.equipmentDetail(id)),
    [router],
  );

  // --- Equipment Actions ---
  const handleCreateEquipment = useCallback(
    async (payload: CreateEquipmentPayload) => {
      setSubmittingEquipment(true);
      try {
        const created = await createEquipment(payload);
        setFleet((prev) => upsertById(prev, created));
        void refreshResources(['summary'], true);
        showToast(
          `${created.code} (${created.model}) added to Equipment Master`,
        );
        return created;
      } finally {
        setSubmittingEquipment(false);
      }
    },
    [refreshResources, showToast],
  );

  const handleUpdateEquipment = useCallback(
    async (id: string, payload: UpdateEquipmentPayload) => {
      setSubmittingEquipment(true);
      try {
        const updated = await updateEquipment(id, payload);
        setFleet((prev) => upsertById(prev, updated));
        showToast(`${updated.code} updated successfully`);
        return updated;
      } finally {
        setSubmittingEquipment(false);
      }
    },
    [showToast],
  );

  const handleRenewSia = useCallback(
    async (unit: EquipmentDto) => {
      setRenewingSia(true);
      try {
        const updated = await renewEquipmentSia(unit.id);
        setFleet((prev) => upsertById(prev, updated));
        showToast(`SIA renewed for ${updated.code} until ${updated.siaExpiry}`);
      } catch (error) {
        showToast(
          error instanceof Error ? error.message : 'Gagal memperpanjang SIA',
          'error',
        );
      } finally {
        setRenewingSia(false);
      }
    },
    [showToast],
  );

  const handleConfirmDeleteEquipment = useCallback(
    async (unit: EquipmentDto) => {
      setDeletingEquipment(true);
      try {
        await deleteEquipment(unit.id);
        if (selectedEquipmentId === unit.id) setSelectedEquipmentId(null);
        setDeletingEquipmentTarget(null);
        setFleet((prev) => removeById(prev, unit.id));
        if (pathname === ERP_ROUTES.equipmentDetail(unit.id)) {
          router.push(ERP_ROUTES.equipment);
        }
        void refreshResources(['summary'], true);
        showToast(`${unit.code} archived from Master Equipment`);
      } catch (error) {
        showToast(
          error instanceof Error ? error.message : 'Gagal menghapus equipment',
          'error',
        );
      } finally {
        setDeletingEquipment(false);
      }
    },
    [pathname, router, selectedEquipmentId, refreshResources, showToast],
  );

  // --- Master Data Actions ---
  const handleCreateCategory = useCallback(
    async (payload: CreateEquipmentCategoryPayload) => {
      const created = await createCategory(payload);
      setCategories((prev) => upsertById(prev, created));
      showToast(`Category "${created.name}" created`);
      return created;
    },
    [showToast],
  );

  const handleUpdateCategory = useCallback(
    async (id: string, payload: UpdateEquipmentCategoryPayload) => {
      const updated = await updateCategory(id, payload);
      setCategories((prev) => upsertById(prev, updated));
      void refreshResources(['fleet'], true);
      showToast(`Category "${updated.name}" updated & synced to fleet cards`);
      return updated;
    },
    [refreshResources, showToast],
  );

  const handleDeleteCategory = useCallback(
    async (category: EquipmentCategoryDto) => {
      await deleteCategory(category.id);
      setCategories((prev) => removeById(prev, category.id));
      showToast(`Category "${category.name}" deleted`);
    },
    [showToast],
  );

  const handleCreateParty = useCallback(
    async (payload: CreatePartyPayload) => {
      const created = await createParty(payload);
      setParties((prev) => upsertById(prev, created));
      showToast(`Partner "${created.name}" registered`);
      return created;
    },
    [showToast],
  );

  const handleUpdateParty = useCallback(
    async (id: string, payload: UpdatePartyPayload) => {
      const updated = await updateParty(id, payload);
      setParties((prev) => upsertById(prev, updated));
      showToast(`Partner "${updated.name}" updated`);
      return updated;
    },
    [showToast],
  );

  const handleDeleteParty = useCallback(
    async (party: PartyDto) => {
      if (!window.confirm(`Hapus partner "${party.name}" (${party.code})?`)) {
        return;
      }
      try {
        await deleteParty(party.id);
        setParties((prev) => removeById(prev, party.id));
        showToast(`Partner "${party.name}" archived`);
      } catch (error) {
        showToast(
          error instanceof Error ? error.message : 'Gagal menghapus partner',
          'error',
        );
      }
    },
    [showToast],
  );

  const handleCreateRate = useCallback(
    async (payload: CreateReferenceRatePayload) => {
      const created = await createReferenceRate(payload);
      setRates((prev) => upsertById(prev, created));
      showToast(`Reference Rate for ${created.categoryName} added`);
      return created;
    },
    [showToast],
  );

  const handleUpdateRate = useCallback(
    async (id: string, payload: UpdateReferenceRatePayload) => {
      const updated = await updateReferenceRate(id, payload);
      setRates((prev) => upsertById(prev, updated));
      showToast(`Reference Rate for ${updated.categoryName} updated`);
      return updated;
    },
    [showToast],
  );

  const handleDeleteRate = useCallback(
    async (rate: ReferenceRateDto) => {
      if (
        !window.confirm(
          `Hapus Reference Rate ${rate.categoryName} (${rate.uom})?`,
        )
      ) {
        return;
      }
      try {
        await deleteReferenceRate(rate.id);
        setRates((prev) => removeById(prev, rate.id));
        showToast(`Reference Rate ${rate.categoryName} deleted`);
      } catch (error) {
        showToast(
          error instanceof Error ? error.message : 'Gagal menghapus rate',
          'error',
        );
      }
    },
    [showToast],
  );

  const handleCreateUom = useCallback(
    async (payload: CreateUomPayload) => {
      const created = await createUom(payload);
      setUoms((prev) => upsertById(prev, created));
      showToast(`Unit of Measure "${created.code}" created`);
      return created;
    },
    [showToast],
  );

  const handleUpdateUom = useCallback(
    async (id: string, payload: UpdateUomPayload) => {
      const updated = await updateUom(id, payload);
      setUoms((prev) => upsertById(prev, updated));
      showToast(`Unit of Measure "${updated.code}" updated`);
      return updated;
    },
    [showToast],
  );

  const handleDeleteUom = useCallback(
    async (uom: UomDto) => {
      if (
        !window.confirm(`Hapus Unit of Measure "${uom.code} — ${uom.name}"?`)
      ) {
        return;
      }
      try {
        await deleteUom(uom.id);
        setUoms((prev) => removeById(prev, uom.id));
        showToast(`Unit of Measure "${uom.code}" archived`);
      } catch (error) {
        showToast(
          error instanceof Error ? error.message : 'Gagal menghapus UoM',
          'error',
        );
      }
    },
    [showToast],
  );

  const handleCreateProduct = useCallback(
    async (payload: CreateProductPayload) => {
      const created = await createProduct(payload);
      setProducts((prev) => upsertById(prev, created));
      showToast(
        `Product "${created.name}" (CoA ${created.incomeAccountCode}) created`,
      );
      return created;
    },
    [showToast],
  );

  const handleUpdateProduct = useCallback(
    async (id: string, payload: UpdateProductPayload) => {
      const updated = await updateProduct(id, payload);
      setProducts((prev) => upsertById(prev, updated));
      showToast(`Product "${updated.name}" updated`);
      return updated;
    },
    [showToast],
  );

  const handleDeleteProduct = useCallback(
    async (product: ProductDto) => {
      if (
        !window.confirm(`Hapus Product "${product.code} — ${product.name}"?`)
      ) {
        return;
      }
      try {
        await deleteProduct(product.id);
        setProducts((prev) => removeById(prev, product.id));
        showToast(`Product "${product.code}" archived`);
      } catch (error) {
        showToast(
          error instanceof Error ? error.message : 'Gagal menghapus Product',
          'error',
        );
      }
    },
    [showToast],
  );

  // --- Quotation Actions ---
  const handleCreateQuotation = useCallback(
    async (payload: CreateQuotationPayload) => {
      setSubmittingQuotation(true);
      try {
        const created = await createQuotation(payload);
        setQuotations((prev) => upsertById(prev, created));
        showToast(`Quotation ${created.quotationNo} saved as DRAFT`);
        router.replace(ERP_ROUTES.quotationDetail(created.id));
        return created;
      } finally {
        setSubmittingQuotation(false);
      }
    },
    [router, showToast],
  );

  const handleUpdateQuotation = useCallback(
    async (id: string, payload: UpdateQuotationPayload) => {
      setSubmittingQuotation(true);
      try {
        const updated = await updateQuotation(id, payload);
        setQuotations((prev) => upsertById(prev, updated));
        showToast(`Quotation ${updated.quotationNo} updated`);
        return updated;
      } finally {
        setSubmittingQuotation(false);
      }
    },
    [showToast],
  );

  const handleSubmitQuotation = useCallback(
    async (qt: QuotationDto): Promise<QuotationDto | null> => {
      try {
        if (isModuleMatrixActive('QUOTATION')) {
          await submitDocumentApproval({
            module: 'QUOTATION',
            documentId: qt.id,
          });
          const fresh = await fetchQuotationList();
          setQuotations(fresh);
          await refreshPendingApprovals();
          showToast(`${qt.quotationNo} diajukan ke Approval Matrix (Step 1)`);
          return fresh.find((q) => q.id === qt.id) ?? null;
        }
        const updated = await submitQuotation(qt.id);
        setQuotations((prev) => upsertById(prev, updated));
        showToast(`${updated.quotationNo} submitted for approval`);
        return updated;
      } catch (error) {
        showToast(
          error instanceof Error ? error.message : 'Gagal submit quotation',
          'error',
        );
        return null;
      }
    },
    [isModuleMatrixActive, refreshPendingApprovals, showToast],
  );

  const handleApproveQuotation = useCallback(
    async (qt: QuotationDto): Promise<QuotationDto | null> => {
      try {
        const updated = await approveQuotation(qt.id);
        setQuotations((prev) => upsertById(prev, updated));
        showToast(`${updated.quotationNo} APPROVED`);
        return updated;
      } catch (error) {
        showToast(
          error instanceof Error ? error.message : 'Gagal approve quotation',
          'error',
        );
        return null;
      }
    },
    [showToast],
  );

  const handleRejectQuotation = useCallback(
    async (qt: QuotationDto): Promise<QuotationDto | null> => {
      try {
        const updated = await rejectQuotation(qt.id);
        setQuotations((prev) => upsertById(prev, updated));
        showToast(`${updated.quotationNo} rejected (returned for revision)`);
        return updated;
      } catch (error) {
        showToast(
          error instanceof Error ? error.message : 'Gagal reject quotation',
          'error',
        );
        return null;
      }
    },
    [showToast],
  );

  const handleDeleteQuotation = useCallback(
    async (qt: QuotationDto): Promise<boolean> => {
      if (!window.confirm(`Hapus Quotation ${qt.quotationNo}?`)) {
        return false;
      }
      try {
        await deleteQuotation(qt.id);
        setQuotations((prev) => removeById(prev, qt.id));
        showToast(`Quotation ${qt.quotationNo} archived`);
        return true;
      } catch (error) {
        showToast(
          error instanceof Error ? error.message : 'Gagal menghapus quotation',
          'error',
        );
        return false;
      }
    },
    [showToast],
  );

  const handleConvertToSalesOrder = useCallback(
    async (qt: QuotationDto): Promise<SalesOrderDto | null> => {
      try {
        const createdSo = await convertQuotationToSalesOrder(qt.id);
        setSalesOrders((prev) => upsertById(prev, createdSo));
        setQuotations((prev) =>
          prev.map((q) =>
            q.id === qt.id
              ? {
                  ...q,
                  status: 'CONVERTED_TO_SO',
                  salesOrderRef: createdSo.soNo,
                }
              : q,
          ),
        );
        showToast(
          `Quotation ${qt.quotationNo} berhasil berpindah ke Sales Order ${createdSo.soNo} (DRAFT)`,
        );
        router.push(ERP_ROUTES.salesOrderDetail(createdSo.id));
        return createdSo;
      } catch (error) {
        showToast(
          error instanceof Error
            ? error.message
            : 'Gagal membuat Sales Order dari Quotation',
          'error',
        );
        return null;
      }
    },
    [router, showToast],
  );

  // --- Sales Order Actions ---
  const handleUpdateSalesOrder = useCallback(
    async (id: string, payload: UpdateSalesOrderPayload) => {
      setSubmittingSalesOrder(true);
      try {
        const updated = await updateSalesOrder(id, payload);
        setSalesOrders((prev) => upsertById(prev, updated));
        showToast(`Sales Order ${updated.soNo} berhasil disimpan`);
        return updated;
      } finally {
        setSubmittingSalesOrder(false);
      }
    },
    [showToast],
  );

  const handleConfirmSalesOrder = useCallback(
    async (so: SalesOrderDto): Promise<SalesOrderDto | null> => {
      try {
        const confirmed = await confirmSalesOrder(so.id);
        setSalesOrders((prev) => upsertById(prev, confirmed));
        void refreshResources(['allocations'], true);
        const cs = confirmed.confirmSummary;
        if (cs && cs.pendingAssignmentCount > 0) {
          showToast(
            `SO ${confirmed.soNo} CONFIRMED — ${cs.lockedCount} unit terkunci, ${cs.pendingAssignmentCount} unit Pending Unit Assignment (pilih unit saat Create DO).`,
          );
        } else {
          showToast(
            `Sales Order ${confirmed.soNo} CONFIRMED — Armada terkunci (Hard Booking). Siap dibuatkan DO oleh Fleet Ops.`,
          );
        }
        return confirmed;
      } catch (error) {
        showToast(
          error instanceof Error
            ? error.message
            : 'Gagal mengonfirmasi Sales Order',
          'error',
        );
        return null;
      }
    },
    [refreshResources, showToast],
  );

  // --- Booking Allocation Actions ---
  const handleCreateAllocation = useCallback(
    async (payload: CreateAllocationPayload) => {
      try {
        const created = await createAllocation(payload);
        setAllocations((prev) => upsertById(prev, created));
        showToast(
          `${created.allocationType.replace(/_/g, ' ')} dibuat untuk ${created.equipmentCode} (${created.reservedFrom} s.d ${created.reservedTo})`,
        );
        return created;
      } catch (error) {
        showToast(
          error instanceof Error ? error.message : 'Gagal membuat booking',
          'error',
        );
        throw error;
      }
    },
    [showToast],
  );

  const handleReleaseAllocation = useCallback(
    async (id: string, reason: string) => {
      try {
        const released = await releaseAllocation(id, { reason });
        setAllocations((prev) => removeById(prev, released.id));
        showToast(
          `Booking ${released.referenceNo} (${released.equipmentCode}) dilepas`,
        );
      } catch (error) {
        showToast(
          error instanceof Error ? error.message : 'Gagal melepas booking',
          'error',
        );
      }
    },
    [showToast],
  );

  // --- Delivery Order Actions ---
  const handleCreateDo = useCallback(
    async (payload: CreateDeliveryOrderPayload) => {
      setSubmittingDo(true);
      try {
        const created = await createDeliveryOrder(payload);
        setDeliveryOrders((prev) => upsertById(prev, created));
        void refreshResources(['salesOrders', 'allocations'], true);
        showToast(`Delivery Order ${created.doNo} dibuat (DRAFT)`);
        return created;
      } finally {
        setSubmittingDo(false);
      }
    },
    [refreshResources, showToast],
  );

  const handleDeliverOrder = useCallback(
    async (id: string, payload: DeliverOrderPayload) => {
      setSubmittingDo(true);
      try {
        const updated = await deliverOrder(id, payload);
        setDeliveryOrders((prev) => upsertById(prev, updated));
        setDetailDoTarget((prev) => (prev?.id === updated.id ? updated : prev));
        void refreshResources(['fleet', 'salesOrders', 'allocations'], true);
        showToast(
          `${updated.doNo} DELIVERED — Unit ${updated.equipmentCode} ON_RENTAL · Mob Recognized: Rp ${updated.recognizedMobAmount.toLocaleString('id-ID')}`,
        );
        return updated;
      } finally {
        setSubmittingDo(false);
      }
    },
    [refreshResources, showToast],
  );

  const handleReturnOrder = useCallback(
    async (id: string, payload: ReturnOrderPayload) => {
      setSubmittingDo(true);
      try {
        const updated = await returnOrder(id, payload);
        setDeliveryOrders((prev) => upsertById(prev, updated));
        setDetailDoTarget((prev) => (prev?.id === updated.id ? updated : prev));
        void refreshResources(['fleet', 'salesOrders', 'allocations'], true);
        showToast(
          `${updated.doNo} RETURNED — Demob Recognized: Rp ${updated.recognizedDemobAmount.toLocaleString('id-ID')}`,
        );
        return updated;
      } finally {
        setSubmittingDo(false);
      }
    },
    [refreshResources, showToast],
  );

  // --- Timesheet Actions ---
  const handleGenerateTimesheet = useCallback(
    async (payload: GenerateTimesheetPayload) => {
      setSubmittingTs(true);
      try {
        const created = await generateTimesheet(payload);
        setTimesheets((prev) => upsertById(prev, created));
        void refreshResources(['salesOrders'], true);
        showToast(
          `Timesheet ${created.tsNo} berhasil di-generate (${created.lines.length} hari)`,
        );
        router.push(ERP_ROUTES.timesheetDetail(created.id));
        return created;
      } finally {
        setSubmittingTs(false);
      }
    },
    [refreshResources, router, showToast],
  );

  const handleUpdateTimesheet = useCallback(
    async (id: string, payload: UpdateTimesheetPayload) => {
      setSubmittingTs(true);
      try {
        const updated = await updateTimesheet(id, payload);
        setTimesheets((prev) => upsertById(prev, updated));
        showToast(
          `Timesheet ${updated.tsNo} disimpan · Total: Rp ${updated.amountTotal.toLocaleString('id-ID')}`,
        );
        return updated;
      } finally {
        setSubmittingTs(false);
      }
    },
    [showToast],
  );

  const handleExtendTimesheet = useCallback(
    async (id: string, payload: ExtendTimesheetPayload) => {
      setSubmittingTs(true);
      try {
        const updated = await extendTimesheetDate(id, payload);
        setTimesheets((prev) => upsertById(prev, updated));
        showToast(`Timesheet ${updated.tsNo} diperpanjang s.d ${updated.endDate}`);
        return updated;
      } finally {
        setSubmittingTs(false);
      }
    },
    [showToast],
  );

  const handleSubmitTimesheet = useCallback(
    async (ts: TimesheetHeaderDto): Promise<TimesheetHeaderDto | null> => {
      setSubmittingTs(true);
      try {
        const updated = await submitTimesheet(ts.id);
        setTimesheets((prev) => upsertById(prev, updated));
        showToast(`Timesheet ${updated.tsNo} submitted untuk approval`);
        return updated;
      } catch (error) {
        showToast(
          error instanceof Error ? error.message : 'Gagal submit timesheet',
          'error',
        );
        return null;
      } finally {
        setSubmittingTs(false);
      }
    },
    [showToast],
  );

  const handleApproveTimesheet = useCallback(
    async (ts: TimesheetHeaderDto): Promise<TimesheetHeaderDto | null> => {
      setSubmittingTs(true);
      try {
        const updated = await approveTimesheet(ts.id);
        setTimesheets((prev) => upsertById(prev, updated));
        showToast(
          `Timesheet ${updated.tsNo} APPROVED — Siap ditagihkan di Billing`,
        );
        return updated;
      } catch (error) {
        showToast(
          error instanceof Error ? error.message : 'Gagal approve timesheet',
          'error',
        );
        return null;
      } finally {
        setSubmittingTs(false);
      }
    },
    [showToast],
  );

  const handleDeleteTimesheet = useCallback(
    async (ts: TimesheetHeaderDto): Promise<boolean> => {
      if (!window.confirm(`Hapus Draft Timesheet ${ts.tsNo}?`)) return false;
      try {
        await deleteTimesheet(ts.id);
        setTimesheets((prev) => removeById(prev, ts.id));
        void refreshResources(['salesOrders'], true);
        showToast(`Timesheet ${ts.tsNo} dihapus`);
        return true;
      } catch (error) {
        showToast(
          error instanceof Error ? error.message : 'Gagal menghapus timesheet',
          'error',
        );
        return false;
      }
    },
    [refreshResources, showToast],
  );

  // --- Invoice & Accounting Actions ---
  const handleGenerateInvoice = useCallback(
    async (payload: GenerateInvoicePayload) => {
      setSubmittingInv(true);
      try {
        const created = await generateInvoice(payload);
        setInvoices((prev) => upsertById(prev, created));
        void refreshResources(['salesOrders'], true);
        showToast(
          `Draft Invoice ${created.invoiceNo} berhasil dibuat (${created.revenueSchedules.length} jadwal pengakuan PSAK 72)`,
        );
        router.push(ERP_ROUTES.invoiceDetail(created.id));
        return created;
      } finally {
        setSubmittingInv(false);
      }
    },
    [refreshResources, router, showToast],
  );

  const handleApproveInvoice = useCallback(
    async (inv: InvoiceDto): Promise<InvoiceDto | null> => {
      setSubmittingInv(true);
      try {
        const approved = await approveInvoice(inv.id);
        setInvoices((prev) => upsertById(prev, approved));
        void refreshResources(['timesheets', 'journals', 'salesOrders'], true);
        showToast(
          `Invoice ${approved.invoiceNo} APPROVED — Jurnal Double-Entry otomatis diposting ke GL!`,
        );
        return approved;
      } catch (error) {
        showToast(
          error instanceof Error ? error.message : 'Gagal approve invoice',
          'error',
        );
        return null;
      } finally {
        setSubmittingInv(false);
      }
    },
    [refreshResources, showToast],
  );

  const handleDeleteInvoice = useCallback(
    async (inv: InvoiceDto): Promise<boolean> => {
      if (!window.confirm(`Hapus Draft Invoice ${inv.invoiceNo}?`)) return false;
      try {
        await deleteInvoice(inv.id);
        setInvoices((prev) => removeById(prev, inv.id));
        void refreshResources(['salesOrders'], true);
        showToast(`Invoice ${inv.invoiceNo} dihapus`);
        return true;
      } catch (error) {
        showToast(
          error instanceof Error ? error.message : 'Gagal menghapus invoice',
          'error',
        );
        return false;
      }
    },
    [refreshResources, showToast],
  );

  const handleTogglePeriod = useCallback(
    async (period: AccountingPeriodDto) => {
      try {
        const updated = await toggleAccountingPeriodStatus(period.id);
        setAccountingPeriods((prev) => upsertById(prev, updated));
        showToast(`Accounting Period ${updated.label} → ${updated.status}`);
      } catch (error) {
        showToast(
          error instanceof Error
            ? error.message
            : 'Gagal mengubah status periode',
          'error',
        );
      }
    },
    [showToast],
  );

  // --- Admin RBAC & Approval Matrix Actions ---
  const handleInviteUser = useCallback(
    async (payload: InviteUserPayload) => {
      setSubmittingAdmin(true);
      try {
        const res = await inviteUserRequest(payload);
        setUsers((prev) => upsertById(prev, res.user));
        void refreshResources(['roles'], true);
        showToast(res.message);
      } finally {
        setSubmittingAdmin(false);
      }
    },
    [refreshResources, showToast],
  );

  const handleCreateUser = useCallback(
    async (payload: CreateUserPayload) => {
      setSubmittingAdmin(true);
      try {
        const created = await createUserRequest(payload);
        setUsers((prev) => upsertById(prev, created));
        void refreshResources(['roles'], true);
        showToast(`User ${created.fullName} berhasil dibuat`);
      } finally {
        setSubmittingAdmin(false);
      }
    },
    [refreshResources, showToast],
  );

  const handleResendInvite = useCallback(
    async (target: UserDto) => {
      setSubmittingAdmin(true);
      try {
        const res = await resendUserInviteRequest(target.id);
        setUsers((prev) => upsertById(prev, res.user));
        showToast(res.message);
      } catch (error) {
        showToast(
          error instanceof Error
            ? error.message
            : 'Gagal mengirim ulang undangan',
          'error',
        );
      } finally {
        setSubmittingAdmin(false);
      }
    },
    [showToast],
  );

  const handleUpdateUser = useCallback(
    async (id: string, payload: UpdateUserPayload) => {
      setSubmittingAdmin(true);
      try {
        const updated = await updateUserRequest(id, payload);
        setUsers((prev) => upsertById(prev, updated));
        void refreshResources(['roles'], true);
        if (currentUser?.id === updated.id) {
          await refreshSession();
        }
        showToast(`User ${updated.fullName} diperbarui`);
      } finally {
        setSubmittingAdmin(false);
      }
    },
    [currentUser?.id, refreshResources, refreshSession, showToast],
  );

  const handleResetUserPassword = useCallback(
    async (id: string, newPassword: string) => {
      setSubmittingAdmin(true);
      try {
        await resetUserPasswordRequest(id, { newPassword });
        void refreshResources(['users'], true);
        showToast('Password user berhasil di-reset');
      } finally {
        setSubmittingAdmin(false);
      }
    },
    [refreshResources, showToast],
  );

  const handleDeleteUser = useCallback(
    async (target: UserDto) => {
      if (
        !window.confirm(
          `Hapus & nonaktifkan user ${target.fullName} (${target.email})?`,
        )
      ) {
        return;
      }
      try {
        await deleteUserRequest(target.id);
        setUsers((prev) => removeById(prev, target.id));
        void refreshResources(['roles'], true);
        showToast(`User ${target.fullName} dihapus`);
      } catch (error) {
        showToast(
          error instanceof Error ? error.message : 'Gagal menghapus user',
          'error',
        );
      }
    },
    [refreshResources, showToast],
  );

  const handleCreateRole = useCallback(
    async (payload: CreateRolePayload) => {
      setSubmittingAdmin(true);
      try {
        const created = await createRoleRequest(payload);
        setRoles((prev) => [...prev, created]);
        showToast(`Role "${created.name}" berhasil dibuat`);
      } finally {
        setSubmittingAdmin(false);
      }
    },
    [showToast],
  );

  const handleUpdateRole = useCallback(
    async (id: string, payload: UpdateRolePayload) => {
      setSubmittingAdmin(true);
      try {
        const updated = await updateRoleRequest(id, payload);
        setRoles((prev) => upsertById(prev, updated));
        if (currentUser?.roleId === updated.id) {
          await refreshSession();
        }
        showToast(`Permission matrix role "${updated.name}" disimpan`);
      } catch (error) {
        showToast(
          error instanceof Error ? error.message : 'Gagal menyimpan role',
          'error',
        );
      } finally {
        setSubmittingAdmin(false);
      }
    },
    [currentUser?.roleId, refreshSession, showToast],
  );

  const handleDeleteRole = useCallback(
    async (target: RoleDto) => {
      if (!window.confirm(`Hapus role custom "${target.name}"?`)) return;
      try {
        await deleteRoleRequest(target.id);
        setRoles((prev) => removeById(prev, target.id));
        showToast(`Role "${target.name}" dihapus`);
      } catch (error) {
        showToast(
          error instanceof Error ? error.message : 'Gagal menghapus role',
          'error',
        );
      }
    },
    [showToast],
  );

  const handleSaveApprovalConfig = useCallback(
    async (module: ApprovalModule, payload: SaveApprovalConfigPayload) => {
      setSubmittingAdmin(true);
      try {
        const updated = await saveApprovalConfig(module, payload);
        setApprovalConfigs((prev) => {
          const idx = prev.findIndex((c) => c.module === updated.module);
          if (idx === -1) return [...prev, updated];
          const next = prev.slice();
          next[idx] = updated;
          return next;
        });
        await refreshPendingApprovals();
        const modResource: Record<ApprovalModule, ResourceKey> = {
          QUOTATION: 'quotations',
          SALES_ORDER: 'salesOrders',
          DELIVERY_ORDER: 'deliveryOrders',
          TIMESHEET: 'timesheets',
          INVOICE: 'invoices',
        };
        if (loadedResourcesRef.current.has(modResource[module])) {
          void refreshResources([modResource[module]], true);
        }
        showToast(
          `Approval Matrix ${module.replace('_', ' ')} ${updated.isActive ? 'AKTIF' : 'NONAKTIF'} (${updated.steps.length} step)`,
        );
      } finally {
        setSubmittingAdmin(false);
      }
    },
    [refreshPendingApprovals, refreshResources, showToast],
  );

  const handleApprovalWorkflowChanged = useCallback(
    async (module: ApprovalModule) => {
      await refreshPendingApprovals();
      switch (module) {
        case 'QUOTATION':
          await refreshResources(['quotations'], true);
          break;
        case 'SALES_ORDER':
          await refreshResources(
            ['salesOrders', 'deliveryOrders', 'allocations'],
            true,
          );
          break;
        case 'DELIVERY_ORDER':
          await refreshResources(['deliveryOrders'], true);
          break;
        case 'TIMESHEET':
          await refreshResources(['timesheets'], true);
          break;
        case 'INVOICE':
          await refreshResources(['invoices', 'timesheets', 'journals'], true);
          break;
      }
      showToast('Status Approval Workflow berhasil diperbarui');
    },
    [refreshPendingApprovals, refreshResources, showToast],
  );

  const value: ErpWorkspaceContextValue = {
    fleet,
    categories,
    parties,
    customers,
    rates,
    uoms,
    products,
    deliveryOrders,
    timesheets,
    invoices,
    coas,
    accountingPeriods,
    journals,
    quotations,
    salesOrders,
    allocations,
    summary,
    users,
    roles,
    approvalConfigs,
    pendingApprovals,
    operationalNotifications,
    loadedKeys,
    activeLoadingKeys,
    retryingAttempt,
    headerSyncStatus,
    headerSyncLabel,
    refreshResources,
    refreshPendingApprovals,
    refreshOperationalNotifications,
    syncEquipmentInCache,
    isModuleMatrixActive,
    toast,
    showToast,
    selectedEquipment,
    equipmentDrawerTab,
    openEquipmentDrawer,
    closeEquipmentDrawer: () => setSelectedEquipmentId(null),
    equipmentFormOpen,
    editingEquipment,
    submittingEquipment,
    openEquipmentForm,
    closeEquipmentForm: () => {
      setEquipmentFormOpen(false);
      setEditingEquipment(null);
    },
    deletingEquipmentTarget,
    deletingEquipment,
    openDeleteEquipment: (unit) => setDeletingEquipmentTarget(unit),
    closeDeleteEquipment: () => setDeletingEquipmentTarget(null),
    renewingSia,
    detailDoTarget,
    deliverTarget,
    returnTarget,
    submittingDo,
    openDeliveryOrderDetail,
    closeDeliveryOrderDetail: () => setDetailDoTarget(null),
    openDeliverOrder: (doItem) => setDeliverTarget(doItem),
    closeDeliverOrder: () => setDeliverTarget(null),
    openReturnOrder: (doItem) => setReturnTarget(doItem),
    closeReturnOrder: () => setReturnTarget(null),
    previewQuotation,
    openQuotationPrint: (qt) => setPreviewQuotation(qt),
    closeQuotationPrint: () => setPreviewQuotation(null),
    previewInvoice,
    openInvoicePrint: (inv) => setPreviewInvoice(inv),
    closeInvoicePrint: () => setPreviewInvoice(null),
    profileModalOpen,
    openProfileModal: () => setProfileModalOpen(true),
    closeProfileModal: () => setProfileModalOpen(false),
    goToQuotation,
    goToSalesOrder,
    goToTimesheet,
    goToInvoice,
    goToEquipment,
    submittingQuotation,
    submittingSalesOrder,
    submittingTs,
    submittingInv,
    submittingAdmin,
    handleCreateEquipment,
    handleUpdateEquipment,
    handleRenewSia,
    handleConfirmDeleteEquipment,
    handleCreateCategory,
    handleUpdateCategory,
    handleDeleteCategory,
    handleCreateParty,
    handleUpdateParty,
    handleDeleteParty,
    handleCreateRate,
    handleUpdateRate,
    handleDeleteRate,
    handleCreateUom,
    handleUpdateUom,
    handleDeleteUom,
    handleCreateProduct,
    handleUpdateProduct,
    handleDeleteProduct,
    handleCreateQuotation,
    handleUpdateQuotation,
    handleSubmitQuotation,
    handleApproveQuotation,
    handleRejectQuotation,
    handleDeleteQuotation,
    handleConvertToSalesOrder,
    handleUpdateSalesOrder,
    handleConfirmSalesOrder,
    handleCreateAllocation,
    handleReleaseAllocation,
    handleCreateDo,
    handleDeliverOrder,
    handleReturnOrder,
    handleGenerateTimesheet,
    handleUpdateTimesheet,
    handleExtendTimesheet,
    handleSubmitTimesheet,
    handleApproveTimesheet,
    handleDeleteTimesheet,
    handleGenerateInvoice,
    handleApproveInvoice,
    handleDeleteInvoice,
    handleTogglePeriod,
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
    handleApprovalWorkflowChanged,
  };

  return (
    <ErpWorkspaceContext.Provider value={value}>
      {children}
    </ErpWorkspaceContext.Provider>
  );
}

export function useErpWorkspace(): ErpWorkspaceContextValue {
  const ctx = useContext(ErpWorkspaceContext);
  if (!ctx) {
    throw new Error('useErpWorkspace must be used inside <ErpWorkspaceProvider>.');
  }
  return ctx;
}
