export type MasterImportTarget = 'equipment' | 'parties';

export interface MasterImportRowIssueDto {
  rowNumber: number;
  code: string;
  action: 'SKIPPED' | 'ERROR';
  message: string;
}

export interface MasterImportResultDto {
  target: MasterImportTarget;
  totalRows: number;
  createdCount: number;
  updatedCount: number;
  skippedCount: number;
  errorCount: number;
  autoCreatedCategories?: string[];
  issues: MasterImportRowIssueDto[];
}
