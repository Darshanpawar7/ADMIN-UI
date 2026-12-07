/* * AMRIT – Accessible Medical Records via Integrated Technology
 * Integrated EHR (Electronic Health Records) Solution
 *
 * Copyright (C) "Piramal Swasthya Management and Research Institute"
 *
 * This file is part of AMRIT.
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License
 * along with this program.  If not, see https://www.gnu.org/licenses/.
 */
import { Component, Input, OnChanges, SimpleChanges } from '@angular/core';
import { HttpResponse } from '@angular/common/http';
import {
  IndentService,
  RegisterFilter,
} from 'src/app/core/services/inventory-services/indent.service';
import { ConfirmationDialogsService } from 'src/app/core/services/dialog/confirmation.service';

/**
 * Indent Register (Indent API v1.4, 9.1 / 9.2): read-only report of the
 * indents of the caller's store and the stores under it, filtered by the
 * State / District / Block chosen on the Indent page. Drafts never show.
 */
@Component({
  selector: 'app-indent-register',
  templateUrl: './indent-register.component.html',
  styleUrls: ['./indent-register.component.css'],
})
export class IndentRegisterComponent implements OnChanges {
  @Input() serviceID: any;
  @Input() stateId: any;
  @Input() districtId: any;
  @Input() blockId: any;

  readonly statuses = [
    'Submitted',
    'Hold',
    'Approved',
    'Partially Approved',
    'Rejected',
    'Fulfilled',
    'Cancelled',
  ];
  readonly indentTypes = [
    { value: 'CONSUMABLES_MEDICINES', label: 'Consumables / Medicines' },
    { value: 'ASSETS', label: 'Assets' },
  ];
  readonly sortOptions = [
    { value: 'indentDate', label: 'Indent date' },
    { value: 'pendingDays', label: 'Pending days' },
    { value: 'status', label: 'Status' },
  ];
  readonly pageSize = 20;

  // Filters
  fromDate = this.isoDate(this.firstOfMonth());
  toDate = this.isoDate(new Date());
  status: string[] = [];
  indentType = '';
  minPendingDays: number | null = null;
  sortBy = 'indentDate';
  sortDir = 'desc';

  // Result
  loading = false;
  rows: any[] = [];
  summary: any = null;
  pendingAlertDays: number | null = null;
  totalCount: number | null = null;
  pageNo = 1;
  listError = '';
  exporting = false;

  /** The indent open in the detail view. */
  selected: any = null;

  constructor(
    private readonly indentService: IndentService,
    private readonly alertService: ConfirmationDialogsService,
  ) {}

  ngOnChanges(changes: SimpleChanges) {
    if (
      changes['serviceID'] ||
      changes['stateId'] ||
      changes['districtId'] ||
      changes['blockId']
    ) {
      this.applyFilters();
    }
  }

  /** Summary cards: label and count, from data.summary. */
  get summaryCards(): { label: string; status: string; count: number }[] {
    const s = this.summary;
    if (!s) {
      return [];
    }
    return [
      { label: 'Submitted', status: 'Submitted', count: s.submitted },
      { label: 'Hold', status: 'Hold', count: s.hold },
      { label: 'Approved', status: 'Approved', count: s.approved },
      {
        label: 'Partially approved',
        status: 'Partially Approved',
        count: s.partiallyApproved,
      },
      { label: 'Rejected', status: 'Rejected', count: s.rejected },
      { label: 'Fulfilled', status: 'Fulfilled', count: s.fulfilled },
      { label: 'Cancelled', status: 'Cancelled', count: s.cancelled },
    ].map((card) => ({ ...card, count: Number(card.count) || 0 }));
  }

  /** Clicking a summary card filters the list to that status. */
  filterByStatus(status: string) {
    this.status = [status];
    this.applyFilters();
  }

  /** Checks the dates the API requires; returns an error or ''. */
  private dateError(): string {
    if (!this.fromDate || !this.toDate) {
      return 'From date and To date are required.';
    }
    if (this.fromDate > this.toDate) {
      return 'From date cannot be after To date.';
    }
    const from = new Date(this.fromDate);
    const limit = new Date(from);
    limit.setFullYear(from.getFullYear() + 1);
    if (new Date(this.toDate) > limit) {
      return 'The date range can be at most one year.';
    }
    return '';
  }

  private filter(): RegisterFilter {
    return {
      // admin scope = adminHierarchy stores of this serviceline and below
      serviceID: this.serviceID,
      stateId: this.stateId,
      districtId: this.districtId,
      blockId: this.blockId,
      indentType: this.indentType,
      status: this.status.join(','),
      fromDate: this.fromDate,
      toDate: this.toDate,
      minPendingDays: this.minPendingDays,
      pageNo: this.pageNo,
      pageSize: this.pageSize,
      sortBy: this.sortBy,
      sortDir: this.sortDir,
    };
  }

  applyFilters() {
    this.pageNo = 1;
    this.loadList();
  }

  clearFilters() {
    this.fromDate = this.isoDate(this.firstOfMonth());
    this.toDate = this.isoDate(new Date());
    this.status = [];
    this.indentType = '';
    this.minPendingDays = null;
    this.sortBy = 'indentDate';
    this.sortDir = 'desc';
    this.applyFilters();
  }

  get hasNextPage(): boolean {
    if (this.totalCount !== null) {
      return this.pageNo * this.pageSize < this.totalCount;
    }
    return this.rows.length === this.pageSize;
  }

  goToPage(pageNo: number) {
    if (pageNo < 1) {
      return;
    }
    this.pageNo = pageNo;
    this.loadList();
  }

  loadList() {
    this.selected = null;
    this.listError = this.dateError();
    if (this.listError || this.serviceID == null) {
      this.rows = [];
      this.summary = null;
      this.totalCount = null;
      return;
    }
    this.loading = true;
    this.indentService.getRegister(this.filter()).subscribe(
      (response: any) => {
        this.loading = false;
        if (response?.statusCode !== 200) {
          this.setError(response?.errorMessage);
          return;
        }
        const data = response.data || {};
        this.rows = Array.isArray(data.rows) ? data.rows : [];
        this.totalCount =
          typeof data.totalRecords === 'number' ? data.totalRecords : null;
        this.summary = data.summary || null;
        this.pendingAlertDays = data.pendingAlertDays ?? null;
      },
      (err: any) => {
        this.loading = false;
        this.setError(err?.error?.errorMessage);
      },
    );
  }

  private setError(message?: string) {
    this.rows = [];
    this.summary = null;
    this.totalCount = null;
    this.listError = message || 'Could not load the indent register';
  }

  /** Downloads the register as Excel or PDF with the current filters. */
  export(format: 'xlsx' | 'pdf') {
    const error = this.dateError();
    if (error) {
      this.alertService.alert(error, 'error');
      return;
    }
    this.exporting = true;
    this.indentService.exportRegister(this.filter(), format).subscribe(
      (response: HttpResponse<Blob>) => {
        this.exporting = false;
        const blob = response.body;
        const type = response.headers.get('Content-Type') || blob?.type || '';
        // Too many lines: the server sends a JSON error, not a file.
        if (!blob || type.includes('application/json')) {
          this.showBlobError(blob);
          return;
        }
        this.saveFile(blob, this.fileName(response, format));
      },
      (err: any) => {
        this.exporting = false;
        this.showBlobError(err?.error);
      },
    );
  }

  private showBlobError(blob: any) {
    const fallback = 'Could not export the indent register';
    if (!(blob instanceof Blob)) {
      this.alertService.alert(blob?.errorMessage || fallback, 'error');
      return;
    }
    blob
      .text()
      .then((text) => {
        let message = '';
        try {
          message = JSON.parse(text)?.errorMessage || '';
        } catch {
          message = '';
        }
        this.alertService.alert(message || fallback, 'error');
      })
      .catch(() => this.alertService.alert(fallback, 'error'));
  }

  private fileName(response: HttpResponse<Blob>, format: string): string {
    const disposition = response.headers.get('Content-Disposition') || '';
    const match = /filename="?([^";]+)"?/i.exec(disposition);
    return match
      ? match[1]
      : `Indent_Register_${this.fromDate}_to_${this.toDate}.${format}`;
  }

  private saveFile(blob: Blob, name: string) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    link.click();
    URL.revokeObjectURL(url);
  }

  view(row: any) {
    this.selected = row;
  }

  closeDetail() {
    this.selected = null;
  }

  typeLabel(type: string): string {
    return type === 'ASSETS' ? 'Assets' : 'Consumables / Medicines';
  }

  /** CSS class for a status badge, e.g. "Partially Approved" → partially-approved. */
  statusClass(status: string): string {
    return (status || '').toLowerCase().replace(/\s+/g, '-');
  }

  private firstOfMonth(): Date {
    const today = new Date();
    return new Date(today.getFullYear(), today.getMonth(), 1);
  }

  private isoDate(date: Date): string {
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${date.getFullYear()}-${month}-${day}`;
  }
}
