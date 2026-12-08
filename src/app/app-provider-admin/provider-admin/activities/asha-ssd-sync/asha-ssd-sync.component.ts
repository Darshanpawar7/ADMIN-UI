/*
 * AMRIT – Accessible Medical Records via Integrated Technology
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
import { Component, EventEmitter, Output } from '@angular/core';
import { MatTableDataSource } from '@angular/material/table';
import { finalize } from 'rxjs';
import { BlockSubcenterMappingService } from '../services/block-subcenter-mapping-service';
import { ConfirmationDialogsService } from 'src/app/core/services/dialog/confirmation.service';
import { SSD_DISTRICTS_SORTED } from 'src/app/core/constants/ssd-districts';

/**
 * Sync ASHA from the Assam SSD portal into m_User.
 * Fetch a page of the district, see who is already in the system and what
 * sync would do, then sync one ASHA, the selected ones, the page, or every page.
 */
@Component({
  selector: 'app-asha-ssd-sync',
  templateUrl: './asha-ssd-sync.component.html',
  styleUrls: ['./asha-ssd-sync.component.css'],
})
export class AshaSsdSyncComponent {
  @Output() closeSync = new EventEmitter<boolean>();

  /** SSD districts (dist_id) for the dropdown. */
  readonly ssdDistricts = SSD_DISTRICTS_SORTED;
  distId: number | null = null;
  page = 1;
  limit = 100;
  totalPages = 0;
  districtName = '';
  districtTotalCount = 0;

  filter = 'ALL';

  /** SSD block picked in the Block dropdown ('' = all blocks). */
  blockFilter = '';

  /** Blocks of the loaded rows, with their row counts, for the Block dropdown. */
  get blockOptions(): { name: string; count: number }[] {
    const by = new Map<string, number>();
    this.rows.forEach((r: any) => {
      const b = r.bphcName || '';
      if (b) by.set(b, (by.get(b) || 0) + 1);
    });
    return Array.from(by.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  /** Rows of the selected block (all rows when no block is picked). */
  get blockRows(): any[] {
    return this.blockFilter
      ? this.rows.filter((r: any) => r.bphcName === this.blockFilter)
      : this.rows;
  }

  onBlockChange() {
    this.selected.clear();
    this.applyFilter();
  }
  rows: any[] = [];
  dataSource = new MatTableDataSource<any>([]);
  summary: any = null;
  selected = new Set<string>();
  loading = false;
  syncing = false;
  anySynced = false;

  search = '';
  pageSizes = [50, 100, 200];

  displayedColumns = [
    'select',
    'asha',
    'location',
    'ssdStatus',
    'inSystem',
    'matchStatus',
    'action',
  ];

  /** Quick filters shown as tabs, with their counts. */
  readonly filters = [
    { key: 'ALL', label: 'All' },
    { key: 'IN_SYSTEM', label: 'In system' },
    { key: 'NOT_IN_SYSTEM', label: 'Not in system' },
    { key: 'SYNCABLE', label: 'Ready to sync' },
    { key: 'EMPLOYEE_ID_UPDATE', label: 'Employee ID update' },
    { key: 'NEEDS_ATTENTION', label: 'Needs attention' },
    { key: 'INACTIVE', label: 'Inactive in SSD' },
  ];

  readonly statusLabels: { [k: string]: string } = {
    IN_SYSTEM: 'In system',
    UPDATE_EMPLOYEE_ID: 'Employee ID missing',
    NEW: 'New - will create',
    NEED_PHONE_UPDATE: 'Need to update phone number',
    EMPLOYEE_ID_MISMATCH: 'Employee ID mismatch',
    CONTACT_IN_USE: 'Mobile used by another user',
    INACTIVE: 'Inactive in SSD',
    INVALID: 'Invalid SSD data',
    DUPLICATE_IN_SSD: 'Duplicate in SSD',
  };

  constructor(
    private service: BlockSubcenterMappingService,
    private alertService: ConfirmationDialogsService,
  ) {}

  fetch(page = 1) {
    if (!this.distId || this.distId < 1) {
      this.alertService.alert('Select the SSD district', 'info');
      return;
    }
    this.loading = true;
    this.selected.clear();
    this.service
      .getSsdAshaList(this.distId, page, this.limit)
      .pipe(finalize(() => (this.loading = false)))
      .subscribe(
        (res: any) => {
          if (res?.statusCode === 200 && res.data) {
            const d = res.data;
            this.page = d.page;
            this.totalPages = d.totalPages || 0;
            this.districtName = d.districtName || '';
            this.districtTotalCount = d.districtTotalCount || 0;
            this.summary = d.summary;
            this.rows = d.rows || [];
            if (!this.blockOptions.some((b) => b.name === this.blockFilter)) {
              this.blockFilter = '';
            }
            this.applyFilter();
          } else {
            this.alertService.alert(
              res?.errorMessage || 'Unable to fetch SSD data',
              'error',
            );
          }
        },
        () => this.alertService.alert('Unable to fetch SSD data', 'error'),
      );
  }

  private matches(r: any, f: string): boolean {
    if (f === 'IN_SYSTEM') return r.matchStatus === 'IN_SYSTEM';
    if (f === 'NOT_IN_SYSTEM') return !r.inSystem;
    if (f === 'SYNCABLE') return r.syncable && !r.employeeIdUpdatable;
    if (f === 'EMPLOYEE_ID_UPDATE') return r.employeeIdUpdatable;
    if (f === 'INACTIVE') return r.matchStatus === 'INACTIVE';
    if (f === 'NEEDS_ATTENTION')
      return (
        !r.syncable &&
        !r.employeeIdUpdatable &&
        r.matchStatus !== 'IN_SYSTEM' &&
        r.matchStatus !== 'INACTIVE'
      );
    return true;
  }

  /**
   * Needs attention = not in AMRIT and cannot be synced from here: no other tab covers it
   * (not Ready, not Employee ID update, not Inactive). The fix is a data change in SSD
   * or AMRIT; attentionReasons() groups the rows by reason for the banner.
   */
  attentionReasons(): { label: string; count: number }[] {
    const by = new Map<string, number>();
    this.blockRows
      .filter((r) => this.matches(r, 'NEEDS_ATTENTION'))
      .forEach((r) => {
        const l = this.label(r.matchStatus);
        by.set(l, (by.get(l) || 0) + 1);
      });
    return Array.from(by.entries())
      .map(([label, count]) => ({ label, count }))
      .sort((a, b) => b.count - a.count);
  }

  count(f: string): number {
    return this.blockRows.filter((r) => this.matches(r, f)).length;
  }

  setFilter(f: string) {
    this.filter = f;
    this.applyFilter();
  }

  applyFilter() {
    const f = this.filter;
    const q = (this.search || '').trim().toLowerCase();
    this.dataSource.data = this.blockRows.filter((r) => {
      if (!this.matches(r, f)) return false;
      if (!q) return true;
      return [
        r.mctsId,
        r.ashaName,
        r.mobile,
        r.existingUserName,
        r.existingEmployeeId,
        r.healthFacility,
        r.healthSubfacility,
        r.bphcName,
      ].some((v) => v && String(v).toLowerCase().includes(q));
    });
  }

  clearSearch() {
    this.search = '';
    this.applyFilter();
  }

  initials(name: string): string {
    const parts = String(name || '')
      .replace(/^(mrs|ms|miss|mr|smt)\.?\s+/i, '')
      .split(/\s+/)
      .filter((p) => p);
    return (
      (parts[0]?.[0] || '') +
      (parts.length > 1 ? parts[parts.length - 1][0] : '')
    ).toUpperCase();
  }

  /** Existing Employee ID differs from the SSD MCTS ID. */
  idDiffers(r: any): boolean {
    return (
      r.inSystem && !!r.existingEmployeeId && r.existingEmployeeId !== r.mctsId
    );
  }

  get rangeText(): string {
    const start = (this.page - 1) * this.limit + 1;
    const end = Math.min(this.page * this.limit, this.districtTotalCount);
    return this.districtTotalCount
      ? `${start}–${end} of ${this.districtTotalCount}`
      : '';
  }

  get syncableOnPage(): number {
    return this.rows.filter((r) => r.syncable).length;
  }

  get updatableOnPage(): number {
    return this.rows.filter((r) => r.employeeIdUpdatable).length;
  }

  toggle(row: any, checked: boolean) {
    checked ? this.selected.add(row.mctsId) : this.selected.delete(row.mctsId);
  }

  toggleAll(checked: boolean) {
    this.dataSource.data
      .filter((r) => r.syncable)
      .forEach((r) => this.toggle(r, checked));
  }

  allSelected(): boolean {
    const s = this.dataSource.data.filter((r) => r.syncable);
    return s.length > 0 && s.every((r) => this.selected.has(r.mctsId));
  }

  syncOne(row: any) {
    this.runSync(
      { mctsIds: [row.mctsId] },
      `Sync ASHA ${row.ashaName} (${row.mctsId})?`,
    );
  }

  syncSelected() {
    if (this.selected.size === 0) {
      this.alertService.alert('Select at least one ASHA to sync', 'info');
      return;
    }
    this.runSync(
      { mctsIds: Array.from(this.selected) },
      `Sync ${this.selected.size} selected ASHA(s)?`,
    );
  }

  syncPage() {
    this.runSync(
      {},
      `Sync all ${this.syncableOnPage} ASHA(s) on page ${this.page} that can be synced?`,
    );
  }

  syncAllPages() {
    this.runSync(
      { allPages: true },
      `Sync every page of ${this.districtName || 'this district'} (${this.districtTotalCount} ASHAs)? This can take a few minutes.`,
    );
  }

  /** Registered user with blank or different Employee ID: set it to the SSD MCTS ID. */
  updateEmployeeId(row: any) {
    this.runSync(
      { mctsIds: [row.mctsId], replaceEmployeeId: true },
      `Set Employee ID of username ${row.existingUserName} (${row.ashaName}) ` +
        `from ${row.existingEmployeeId || '(blank)'} to MCTS ID ${row.mctsId}?`,
    );
  }

  updateEmployeeIdsOnPage() {
    const ids = this.rows
      .filter((r) => r.employeeIdUpdatable)
      .map((r) => r.mctsId);
    this.runSync(
      { mctsIds: ids, replaceEmployeeId: true },
      `Set the Employee ID of ${ids.length} registered user(s) on page ${this.page} (blank or mismatched) to their SSD MCTS ID?`,
    );
  }

  private runSync(extra: any, question: string) {
    this.alertService.confirm('Confirm', question).subscribe((ok: boolean) => {
      if (!ok) return;
      const body = {
        distId: this.distId,
        page: this.page,
        limit: this.limit,
        ...extra,
      };
      this.syncing = true;
      this.service
        .syncSsdAsha(body)
        .pipe(finalize(() => (this.syncing = false)))
        .subscribe(
          (res: any) => {
            if (res?.statusCode === 200 && res.data) {
              const r = res.data.result || {};
              this.anySynced = this.anySynced || r.CREATED > 0 || r.UPDATED > 0;
              this.alertService.alert(
                `Created: ${r.CREATED || 0}, Employee ID ${extra.replaceEmployeeId ? 'updated' : 'added'}: ${r.UPDATED || 0}, ` +
                  `Not synced: ${r.SKIPPED || 0}, Failed: ${r.FAILED || 0}`,
                r.FAILED > 0 ? 'warning' : 'success',
              );
              this.fetch(this.page);
            } else {
              this.alertService.alert(
                res?.errorMessage || 'Sync failed',
                'error',
              );
            }
          },
          () => this.alertService.alert('Sync failed', 'error'),
        );
    });
  }

  label(status: string): string {
    return this.statusLabels[status] || status;
  }

  badgeClass(status: string): string {
    switch (status) {
      case 'IN_SYSTEM':
        return 'pill-ok';
      case 'NEW':
        return 'pill-info';
      case 'UPDATE_EMPLOYEE_ID':
      case 'EMPLOYEE_ID_MISMATCH':
        return 'pill-violet';
      case 'INACTIVE':
        return 'pill-muted';
      default:
        return 'pill-warn';
    }
  }

  /** Mismatch that cannot be fixed here (MCTS ID used by another user) shows amber. */
  pillClass(r: any): string {
    if (r.matchStatus === 'EMPLOYEE_ID_MISMATCH' && !r.employeeIdUpdatable) {
      return 'pill-warn';
    }
    return this.badgeClass(r.matchStatus);
  }

  statusIcon(status: string): string {
    switch (status) {
      case 'IN_SYSTEM':
        return 'check_circle';
      case 'NEW':
        return 'person_add';
      case 'UPDATE_EMPLOYEE_ID':
      case 'EMPLOYEE_ID_MISMATCH':
        return 'badge';
      case 'INACTIVE':
        return 'pause_circle';
      case 'NEED_PHONE_UPDATE':
        return 'phone_disabled';
      default:
        return 'error_outline';
    }
  }

  back() {
    this.closeSync.emit(this.anySynced);
  }
}
