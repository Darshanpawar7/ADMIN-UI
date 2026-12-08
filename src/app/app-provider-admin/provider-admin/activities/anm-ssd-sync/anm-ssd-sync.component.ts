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
import { Component, EventEmitter, OnInit, Output } from '@angular/core';
import { MatTableDataSource } from '@angular/material/table';
import { finalize } from 'rxjs';
import { BlockSubcenterMappingService } from '../services/block-subcenter-mapping-service';
import { ConfirmationDialogsService } from 'src/app/core/services/dialog/confirmation.service';

/**
 * Sync ANM / CHO from the Assam SSD portal into m_User.
 * username = Employee ID = emp_id, contact number = SSD phone (unique). While the SSD list
 * has no phone, such ANMs / CHOs are only matched (by Employee ID), not created.
 * ANM types → designation ANM, Community Health Officer → CHO.
 */
@Component({
  selector: 'app-anm-ssd-sync',
  templateUrl: './anm-ssd-sync.component.html',
  styleUrls: [
    '../asha-ssd-sync/asha-ssd-sync.component.css',
    './anm-ssd-sync.component.css',
  ],
})
export class AnmSsdSyncComponent implements OnInit {
  @Output() closeSync = new EventEmitter<boolean>();

  districts: any[] = [];
  ssdTotal = 0;
  loadedAt = 0;
  districtName = '';
  designation = 'ALL';
  page = 1;
  limit = 100;
  totalPages = 0;
  districtTotalCount = 0;
  pageSizes = [50, 100, 200];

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
  search = '';
  rows: any[] = [];
  dataSource = new MatTableDataSource<any>([]);
  summary: any = null;
  selected = new Set<string>();
  loading = false;
  syncing = false;
  anySynced = false;

  displayedColumns = [
    'select',
    'person',
    'location',
    'inSystem',
    'matchStatus',
    'action',
  ];

  readonly designations = [
    { key: 'ALL', label: 'ANM + CHO' },
    { key: 'ANM', label: 'ANM' },
    { key: 'CHO', label: 'CHO' },
  ];

  readonly filters = [
    { key: 'ALL', label: 'All' },
    { key: 'IN_SYSTEM', label: 'In system' },
    { key: 'NOT_IN_SYSTEM', label: 'Not in system' },
    { key: 'SYNCABLE', label: 'Ready to create' },
    { key: 'EMPLOYEE_ID_UPDATE', label: 'Employee ID update' },
    { key: 'NAME_MATCH', label: 'Same name found' },
    { key: 'NO_PHONE', label: 'Phone missing / invalid' },
    { key: 'NEEDS_ATTENTION', label: 'Needs attention' },
  ];

  readonly statusLabels: { [k: string]: string } = {
    IN_SYSTEM: 'In system',
    UPDATE_EMPLOYEE_ID: 'Employee ID update',
    NEW: 'New - will create',
    NAME_MATCH: 'Same name found',
    DUPLICATE_EMPLOYEE_ID: 'Duplicate Employee ID',
    UNKNOWN_DESIGNATION: 'Not ANM / CHO',
    INVALID: 'Invalid SSD data',
    NO_PHONE: 'Phone missing / invalid',
    NEED_PHONE_UPDATE: 'Need to update phone number',
    CONTACT_IN_USE: 'Phone used by another user',
    DUPLICATE_PHONE: 'Duplicate phone in SSD',
  };

  constructor(
    private service: BlockSubcenterMappingService,
    private alertService: ConfirmationDialogsService,
  ) {}

  ngOnInit() {
    this.loadDistricts(false);
  }

  loadDistricts(refresh: boolean) {
    this.loading = true;
    this.service
      .getSsdAnmDistricts(refresh)
      .pipe(finalize(() => (this.loading = false)))
      .subscribe(
        (res: any) => {
          if (res?.statusCode === 200 && res.data) {
            this.districts = res.data.districts || [];
            this.ssdTotal = res.data.total || 0;
            this.loadedAt = res.data.loadedAt || 0;
            if (refresh && this.districtName) this.fetch(this.page);
          } else {
            this.alertService.alert(
              res?.errorMessage || 'Unable to load SSD districts',
              'error',
            );
          }
        },
        () => this.alertService.alert('Unable to load SSD districts', 'error'),
      );
  }

  get selectedDistrict(): any {
    return this.districts.find((d) => d.districtName === this.districtName);
  }

  setDesignation(d: string) {
    this.designation = d;
    if (this.districtName) this.fetch(1);
  }

  fetch(page = 1) {
    if (!this.districtName) {
      this.alertService.alert('Select the district', 'info');
      return;
    }
    this.loading = true;
    this.selected.clear();
    this.service
      .getSsdAnmList(this.districtName, this.designation, page, this.limit)
      .pipe(finalize(() => (this.loading = false)))
      .subscribe(
        (res: any) => {
          if (res?.statusCode === 200 && res.data) {
            const d = res.data;
            this.page = d.page;
            this.totalPages = d.totalPages || 0;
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

  /* ---------------- filters ---------------- */

  private matches(r: any, f: string): boolean {
    if (f === 'IN_SYSTEM') return r.matchStatus === 'IN_SYSTEM';
    if (f === 'NOT_IN_SYSTEM') return !r.inSystem;
    if (f === 'SYNCABLE') return r.matchStatus === 'NEW';
    if (f === 'EMPLOYEE_ID_UPDATE')
      return r.matchStatus === 'UPDATE_EMPLOYEE_ID';
    if (f === 'NAME_MATCH') return r.matchStatus === 'NAME_MATCH';
    if (f === 'NO_PHONE') return r.matchStatus === 'NO_PHONE';
    if (f === 'NEEDS_ATTENTION')
      return ![
        'IN_SYSTEM',
        'NEW',
        'UPDATE_EMPLOYEE_ID',
        'NAME_MATCH',
        'NO_PHONE',
        'INACTIVE',
      ].includes(r.matchStatus);
    return true;
  }

  /**
   * Needs attention = not in AMRIT and cannot be synced from here: no other tab covers it
   * (not Ready, not Employee ID update, not Same name, not Phone missing, not Inactive). The fix is a data change in SSD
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
    const q = (this.search || '').trim().toLowerCase();
    this.dataSource.data = this.blockRows.filter((r) => {
      if (!this.matches(r, this.filter)) return false;
      if (!q) return true;
      return [
        r.empId,
        r.mobile,
        r.name,
        r.ssdDesignation,
        r.existingUserName,
        r.existingEmployeeId,
        r.bphcName,
        r.facilityName,
      ].some((v) => v && String(v).toLowerCase().includes(q));
    });
  }

  clearSearch() {
    this.search = '';
    this.applyFilter();
  }

  /* ---------------- selection ---------------- */

  /** Rows that a normal sync creates (NEW only; Employee ID fixes have their own button). */
  creatable(r: any): boolean {
    return r.syncable && r.matchStatus === 'NEW';
  }

  get creatableOnPage(): number {
    return this.rows.filter((r) => this.creatable(r)).length;
  }

  get updatableOnPage(): number {
    return this.rows.filter(
      (r) => r.employeeIdUpdatable && r.matchStatus === 'UPDATE_EMPLOYEE_ID',
    ).length;
  }

  toggle(row: any, checked: boolean) {
    checked ? this.selected.add(row.empId) : this.selected.delete(row.empId);
  }

  toggleAll(checked: boolean) {
    this.dataSource.data
      .filter((r) => this.creatable(r))
      .forEach((r) => this.toggle(r, checked));
  }

  allSelected(): boolean {
    const s = this.dataSource.data.filter((r) => this.creatable(r));
    return s.length > 0 && s.every((r) => this.selected.has(r.empId));
  }

  /* ---------------- actions ---------------- */

  createOne(row: any) {
    this.runSync(
      { empIds: [row.empId] },
      `Create ${row.designation} ${row.name} with username ${row.empId} (Employee ID), contact ${row.mobile}?`,
    );
  }

  createSelected() {
    if (this.selected.size === 0) return;
    this.runSync(
      { empIds: Array.from(this.selected) },
      `Create ${this.selected.size} selected user(s)?`,
    );
  }

  syncPage() {
    this.runSync(
      {},
      `Sync page ${this.page}: create ${this.creatableOnPage} new user(s) and fill blank Employee IDs?`,
    );
  }

  syncAllPages() {
    this.runSync(
      { allPages: true },
      `Sync all ${this.districtTotalCount} ${this.designation === 'ALL' ? 'ANM / CHO' : this.designation} of ${this.districtName}? ` +
        `New users are created and blank Employee IDs filled.`,
    );
  }

  updateEmployeeId(row: any) {
    this.runSync(
      { empIds: [row.empId], replaceEmployeeId: true },
      `Set Employee ID of username ${row.existingUserName} from ${row.existingEmployeeId || '(blank)'} to ${row.empId}?`,
    );
  }

  updateEmployeeIdsOnPage() {
    const ids = this.rows
      .filter(
        (r) => r.employeeIdUpdatable && r.matchStatus === 'UPDATE_EMPLOYEE_ID',
      )
      .map((r) => r.empId);
    this.runSync(
      { empIds: ids, replaceEmployeeId: true },
      `Set the Employee ID of ${ids.length} user(s) on page ${this.page} to their SSD emp_id?`,
    );
  }

  linkUser(row: any) {
    this.runSync(
      { empIds: [row.empId], replaceEmployeeId: true },
      `Link SSD ${row.name} (${row.empId}) to existing user ${row.existingUserName} (${row.existingName})? ` +
        `Its Employee ID will be set to ${row.empId}.`,
    );
  }

  createAnyway(row: any) {
    this.runSync(
      { empIds: [row.empId], forceCreate: true },
      `A ${row.designation} with the same name already exists. Create ${row.name} as a new user (username ${row.empId}) anyway?`,
    );
  }

  private runSync(extra: any, question: string) {
    this.alertService.confirm('Confirm', question).subscribe((ok: boolean) => {
      if (!ok) return;
      const body = {
        districtName: this.districtName,
        designation: this.designation,
        page: this.page,
        limit: this.limit,
        ...extra,
      };
      this.syncing = true;
      this.service
        .syncSsdAnm(body)
        .pipe(finalize(() => (this.syncing = false)))
        .subscribe(
          (res: any) => {
            if (res?.statusCode === 200 && res.data) {
              const r = res.data.result || {};
              this.anySynced = this.anySynced || r.CREATED > 0 || r.UPDATED > 0;
              this.alertService.alert(
                `Created: ${r.CREATED || 0}, Employee ID set: ${r.UPDATED || 0}, ` +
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

  /* ---------------- view helpers ---------------- */

  label(status: string): string {
    return this.statusLabels[status] || status;
  }

  pillClass(r: any): string {
    switch (r.matchStatus) {
      case 'IN_SYSTEM':
        return 'pill-ok';
      case 'NEW':
        return 'pill-info';
      case 'UPDATE_EMPLOYEE_ID':
        return r.employeeIdUpdatable ? 'pill-violet' : 'pill-warn';
      case 'NAME_MATCH':
      case 'NEED_PHONE_UPDATE':
      case 'CONTACT_IN_USE':
      case 'DUPLICATE_PHONE':
        return 'pill-warn';
      case 'NO_PHONE':
        return 'pill-muted';
      default:
        return 'pill-muted';
    }
  }

  statusIcon(status: string): string {
    switch (status) {
      case 'IN_SYSTEM':
        return 'check_circle';
      case 'NEW':
        return 'person_add';
      case 'UPDATE_EMPLOYEE_ID':
        return 'badge';
      case 'NAME_MATCH':
        return 'people_alt';
      case 'NO_PHONE':
        return 'phone_disabled';
      case 'NEED_PHONE_UPDATE':
        return 'phone_forwarded';
      default:
        return 'error_outline';
    }
  }

  initials(name: string): string {
    const parts = String(name || '')
      .replace(/^(dr|mrs|ms|miss|mr|smt|shri)\.?\s+/i, '')
      .split(/\s+/)
      .filter((p) => p);
    return (
      (parts[0]?.[0] || '') +
      (parts.length > 1 ? parts[parts.length - 1][0] : '')
    ).toUpperCase();
  }

  get rangeText(): string {
    const start = (this.page - 1) * this.limit + 1;
    const end = Math.min(this.page * this.limit, this.districtTotalCount);
    return this.districtTotalCount
      ? `${start}–${end} of ${this.districtTotalCount}`
      : '';
  }

  back() {
    this.closeSync.emit(this.anySynced);
  }
}
