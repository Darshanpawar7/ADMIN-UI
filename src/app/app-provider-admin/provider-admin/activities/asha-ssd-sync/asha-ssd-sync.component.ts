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

  distId: number | null = null;
  page = 1;
  limit = 100;
  totalPages = 0;
  districtName = '';
  districtTotalCount = 0;

  filter = 'ALL';
  rows: any[] = [];
  dataSource = new MatTableDataSource<any>([]);
  summary: any = null;
  selected = new Set<string>();
  loading = false;
  syncing = false;
  anySynced = false;

  displayedColumns = [
    'select',
    'mctsId',
    'ashaName',
    'mobile',
    'block',
    'facility',
    'ssdStatus',
    'inSystem',
    'matchStatus',
    'message',
    'action',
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
      this.alertService.alert('Enter the SSD district ID', 'info');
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

  applyFilter() {
    const f = this.filter;
    this.dataSource.data = this.rows.filter((r) => {
      if (f === 'IN_SYSTEM') return r.inSystem;
      if (f === 'NOT_IN_SYSTEM') return !r.inSystem;
      if (f === 'SYNCABLE') return r.syncable;
      if (f === 'NEEDS_ATTENTION')
        return !r.syncable && r.matchStatus !== 'IN_SYSTEM';
      if (f === 'EMPLOYEE_ID_UPDATE')
        return (
          r.matchStatus === 'EMPLOYEE_ID_MISMATCH' ||
          r.matchStatus === 'UPDATE_EMPLOYEE_ID'
        );
      return true;
    });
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
        return 'badge-ok';
      case 'NEW':
      case 'UPDATE_EMPLOYEE_ID':
        return 'badge-action';
      case 'INACTIVE':
        return 'badge-muted';
      default:
        return 'badge-warn';
    }
  }

  back() {
    this.closeSync.emit(this.anySynced);
  }
}
