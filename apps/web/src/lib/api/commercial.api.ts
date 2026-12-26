import type {
  AccountingPeriodDto,
  CoaDto,
  CreateDeliveryOrderPayload,
  CreatePartyPayload,
  CreateProductPayload,
  CreateQuotationPayload,
  CreateReferenceRatePayload,
  CreateUomPayload,
  DeliverOrderPayload,
  DeliveryOrderDto,
  DetailRevenueQueryParams,
  DetailRevenueReportDto,
  ExtendTimesheetPayload,
  GenerateInvoicePayload,
  GenerateTimesheetPayload,
  InvoiceDto,
  JournalEntryDto,
  PartyDto,
  ProductDto,
  QuotationDto,
  ReferenceRateDto,
  ReturnOrderPayload,
  SalesOrderDto,
  TimesheetHeaderDto,
  UomDto,
  UpdatePartyPayload,
  UpdateProductPayload,
  UpdateQuotationPayload,
  UpdateReferenceRatePayload,
  UpdateSalesOrderPayload,
  UpdateTimesheetPayload,
  UpdateUomPayload,
} from '@apexfleet/shared-types';
import { apiFetch, extractApiError, requestJson } from './auth-fetch';

// Parties (Customers & Vendors)
export const fetchPartyList = (): Promise<PartyDto[]> =>
  requestJson<PartyDto[]>('/parties');

export const createParty = (payload: CreatePartyPayload): Promise<PartyDto> =>
  requestJson<PartyDto>('/parties', {
    method: 'POST',
    body: JSON.stringify(payload),
  });

export const updateParty = (
  id: string,
  payload: UpdatePartyPayload,
): Promise<PartyDto> =>
  requestJson<PartyDto>(`/parties/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });

export const deleteParty = (
  id: string,
): Promise<{ id: string; code: string; deletedAt: string }> =>
  requestJson(`/parties/${id}`, { method: 'DELETE' });

// Reference Rates
export const fetchReferenceRateList = (): Promise<ReferenceRateDto[]> =>
  requestJson<ReferenceRateDto[]>('/reference-rates');

export const createReferenceRate = (
  payload: CreateReferenceRatePayload,
): Promise<ReferenceRateDto> =>
  requestJson<ReferenceRateDto>('/reference-rates', {
    method: 'POST',
    body: JSON.stringify(payload),
  });

export const updateReferenceRate = (
  id: string,
  payload: UpdateReferenceRatePayload,
): Promise<ReferenceRateDto> =>
  requestJson<ReferenceRateDto>(`/reference-rates/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });

export const deleteReferenceRate = (
  id: string,
): Promise<{ id: string; deletedAt: string }> =>
  requestJson(`/reference-rates/${id}`, { method: 'DELETE' });

// Quotations
export const fetchQuotationList = (): Promise<QuotationDto[]> =>
  requestJson<QuotationDto[]>('/quotations');

export const fetchQuotationById = (id: string): Promise<QuotationDto> =>
  requestJson<QuotationDto>(`/quotations/${id}`);

export const createQuotation = (
  payload: CreateQuotationPayload,
): Promise<QuotationDto> =>
  requestJson<QuotationDto>('/quotations', {
    method: 'POST',
    body: JSON.stringify(payload),
  });

export const updateQuotation = (
  id: string,
  payload: UpdateQuotationPayload,
): Promise<QuotationDto> =>
  requestJson<QuotationDto>(`/quotations/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });

export const submitQuotation = (id: string): Promise<QuotationDto> =>
  requestJson<QuotationDto>(`/quotations/${id}/submit`, { method: 'POST' });

export const approveQuotation = (id: string): Promise<QuotationDto> =>
  requestJson<QuotationDto>(`/quotations/${id}/approve`, { method: 'POST' });

export const rejectQuotation = (id: string): Promise<QuotationDto> =>
  requestJson<QuotationDto>(`/quotations/${id}/reject`, { method: 'POST' });

export const deleteQuotation = (
  id: string,
): Promise<{ id: string; quotationNo: string; deletedAt: string }> =>
  requestJson(`/quotations/${id}`, { method: 'DELETE' });

// Sales Orders
export const fetchSalesOrderList = (): Promise<SalesOrderDto[]> =>
  requestJson<SalesOrderDto[]>('/sales-orders');

export const fetchSalesOrderById = (id: string): Promise<SalesOrderDto> =>
  requestJson<SalesOrderDto>(`/sales-orders/${id}`);

export const convertQuotationToSalesOrder = (
  quotationId: string,
): Promise<SalesOrderDto> =>
  requestJson<SalesOrderDto>(`/sales-orders/from-quotation/${quotationId}`, {
    method: 'POST',
  });

export const updateSalesOrder = (
  id: string,
  payload: UpdateSalesOrderPayload,
): Promise<SalesOrderDto> =>
  requestJson<SalesOrderDto>(`/sales-orders/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });

export const confirmSalesOrder = (id: string): Promise<SalesOrderDto> =>
  requestJson<SalesOrderDto>(`/sales-orders/${id}/confirm`, {
    method: 'POST',
  });

// --- Unit of Measure (Master UoM) ---
export const fetchUomList = (): Promise<UomDto[]> =>
  requestJson<UomDto[]>('/uoms');

export const createUom = (payload: CreateUomPayload): Promise<UomDto> =>
  requestJson<UomDto>('/uoms', {
    method: 'POST',
    body: JSON.stringify(payload),
  });

export const updateUom = (
  id: string,
  payload: UpdateUomPayload,
): Promise<UomDto> =>
  requestJson<UomDto>(`/uoms/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });

export const deleteUom = (
  id: string,
): Promise<{ id: string; code: string; deletedAt: string }> =>
  requestJson<{ id: string; code: string; deletedAt: string }>(`/uoms/${id}`, {
    method: 'DELETE',
  });

// --- Master Product & CoA ---
export const fetchProductList = (): Promise<ProductDto[]> =>
  requestJson<ProductDto[]>('/products');

export const createProduct = (
  payload: CreateProductPayload,
): Promise<ProductDto> =>
  requestJson<ProductDto>('/products', {
    method: 'POST',
    body: JSON.stringify(payload),
  });

export const updateProduct = (
  id: string,
  payload: UpdateProductPayload,
): Promise<ProductDto> =>
  requestJson<ProductDto>(`/products/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });

export const deleteProduct = (
  id: string,
): Promise<{ id: string; code: string; deletedAt: string }> =>
  requestJson<{ id: string; code: string; deletedAt: string }>(
    `/products/${id}`,
    { method: 'DELETE' },
  );

// --- Mobilization / Delivery Orders (DO) ---
export const fetchDeliveryOrderList = (): Promise<DeliveryOrderDto[]> =>
  requestJson<DeliveryOrderDto[]>('/delivery-orders');

export const fetchDeliveryOrderById = (id: string): Promise<DeliveryOrderDto> =>
  requestJson<DeliveryOrderDto>(`/delivery-orders/${id}`);

export const createDeliveryOrder = (
  payload: CreateDeliveryOrderPayload,
): Promise<DeliveryOrderDto> =>
  requestJson<DeliveryOrderDto>('/delivery-orders', {
    method: 'POST',
    body: JSON.stringify(payload),
  });

export const deliverOrder = (
  id: string,
  payload: DeliverOrderPayload,
): Promise<DeliveryOrderDto> =>
  requestJson<DeliveryOrderDto>(`/delivery-orders/${id}/deliver`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });

export const returnOrder = (
  id: string,
  payload: ReturnOrderPayload,
): Promise<DeliveryOrderDto> =>
  requestJson<DeliveryOrderDto>(`/delivery-orders/${id}/return`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });

// --- Timesheet Summary (TS00001) ---
export const fetchTimesheetList = (): Promise<TimesheetHeaderDto[]> =>
  requestJson<TimesheetHeaderDto[]>('/timesheets');

export const fetchTimesheetById = (id: string): Promise<TimesheetHeaderDto> =>
  requestJson<TimesheetHeaderDto>(`/timesheets/${id}`);

export const generateTimesheet = (
  payload: GenerateTimesheetPayload,
): Promise<TimesheetHeaderDto> =>
  requestJson<TimesheetHeaderDto>('/timesheets/generate', {
    method: 'POST',
    body: JSON.stringify(payload),
  });

export const updateTimesheet = (
  id: string,
  payload: UpdateTimesheetPayload,
): Promise<TimesheetHeaderDto> =>
  requestJson<TimesheetHeaderDto>(`/timesheets/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });

export const extendTimesheetDate = (
  id: string,
  payload: ExtendTimesheetPayload,
): Promise<TimesheetHeaderDto> =>
  requestJson<TimesheetHeaderDto>(`/timesheets/${id}/extend`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });

export const submitTimesheet = (id: string): Promise<TimesheetHeaderDto> =>
  requestJson<TimesheetHeaderDto>(`/timesheets/${id}/submit`, {
    method: 'POST',
  });

export const approveTimesheet = (id: string): Promise<TimesheetHeaderDto> =>
  requestJson<TimesheetHeaderDto>(`/timesheets/${id}/approve`, {
    method: 'POST',
  });

export const deleteTimesheet = (
  id: string,
): Promise<{ id: string; tsNo: string; deletedAt: string }> =>
  requestJson<{ id: string; tsNo: string; deletedAt: string }>(
    `/timesheets/${id}`,
    { method: 'DELETE' },
  );

// --- Billing: Sales Invoices ---
export const fetchInvoiceList = (): Promise<InvoiceDto[]> =>
  requestJson<InvoiceDto[]>('/invoices');

export const fetchInvoiceById = (id: string): Promise<InvoiceDto> =>
  requestJson<InvoiceDto>(`/invoices/${id}`);

export const generateInvoice = (
  payload: GenerateInvoicePayload,
): Promise<InvoiceDto> =>
  requestJson<InvoiceDto>('/invoices/generate', {
    method: 'POST',
    body: JSON.stringify(payload),
  });

export const approveInvoice = (id: string): Promise<InvoiceDto> =>
  requestJson<InvoiceDto>(`/invoices/${id}/approve`, {
    method: 'POST',
  });

export const deleteInvoice = (
  id: string,
): Promise<{ id: string; invoiceNo: string; deletedAt: string }> =>
  requestJson<{ id: string; invoiceNo: string; deletedAt: string }>(
    `/invoices/${id}`,
    { method: 'DELETE' },
  );

// --- Standalone Accounting (CoA, Periods, General Ledger Journals) ---
export const fetchCoaList = (): Promise<CoaDto[]> =>
  requestJson<CoaDto[]>('/accounting/coa');

export const fetchAccountingPeriods = (): Promise<AccountingPeriodDto[]> =>
  requestJson<AccountingPeriodDto[]>('/accounting/periods');

export const toggleAccountingPeriodStatus = (
  id: string,
): Promise<AccountingPeriodDto> =>
  requestJson<AccountingPeriodDto>(`/accounting/periods/${id}/toggle-status`, {
    method: 'POST',
  });

export const fetchJournalList = (): Promise<JournalEntryDto[]> =>
  requestJson<JournalEntryDto[]>('/accounting/journals');

// --- Financial Reports: Detail Revenue (Odoo Parity) ---
function buildDetailRevenueQueryString(
  params: DetailRevenueQueryParams,
): string {
  const qs = new URLSearchParams();
  qs.set('startDate', params.startDate);
  qs.set('endDate', params.endDate);
  if (params.customerId) qs.set('customerId', params.customerId);
  if (params.billingStatus && params.billingStatus !== 'ALL') {
    qs.set('billingStatus', params.billingStatus);
  }
  return qs.toString();
}

export const fetchDetailRevenueReport = (
  params: DetailRevenueQueryParams,
): Promise<DetailRevenueReportDto> =>
  requestJson<DetailRevenueReportDto>(
    `/accounting/reports/detail-revenue?${buildDetailRevenueQueryString(params)}`,
  );

export async function downloadDetailRevenueExcel(
  params: DetailRevenueQueryParams,
): Promise<string> {
  const qs = buildDetailRevenueQueryString(params);
  const response = await apiFetch(
    `/accounting/reports/detail-revenue/export?${qs}`,
  );

  if (!response.ok) {
    throw new Error(await extractApiError(response));
  }

  const blob = await response.blob();
  const disposition = response.headers.get('content-disposition') ?? '';
  const match = /filename="?([^"]+)"?/i.exec(disposition);
  const filename =
    match?.[1] ??
    `Detail_Revenue_${params.startDate}_to_${params.endDate}.xlsx`;

  const url = window.URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.URL.revokeObjectURL(url);

  return filename;
}
