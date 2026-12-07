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
import { Observable } from 'rxjs';
import { IndentService } from 'src/app/core/services/inventory-services/indent.service';
import { ConfirmationDialogsService } from 'src/app/core/services/dialog/confirmation.service';

/**
 * My Indents: the indents raised from the logged-in admin's store for the
 * chosen serviceline (Indent API v1.4, 6.x). The store comes from
 * indent/adminHierarchy, as on Raise Indent. A Draft can be submitted or
 * deleted; a Submitted indent whose lines are all Pending can be cancelled.
 */
@Component({
  selector: 'app-my-indents',
  templateUrl: './my-indents.component.html',
  styleUrls: ['./my-indents.component.css'],
})
export class MyIndentsComponent implements OnChanges {
  /** Logged-in admin's user ID. */
  @Input() userID: any;
  /** Serviceline chosen on the Indent page. */
  @Input() serviceID: any;

  readonly statuses = [
    'Draft',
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
  readonly pageSize = 20;

  // Store of the logged-in admin (from adminHierarchy)
  hierarchyLoading = false;
  stores: any[] = [];
  fromFacilityId: any = null;
  /** The admin's mappings (adminHierarchy data.locations) for this serviceline. */
  private locations: any[] = [];
  /** Shown instead of the list when the store could not be found. */
  notice = '';

  // Filters
  status: string[] = [];
  indentType = '';
  fromDate = '';
  toDate = '';
  search = '';

  // List
  loading = false;
  rows: any[] = [];
  pageNo = 1;
  totalCount: number | null = null;
  listError = '';

  /** The indent open in the detail view (app-indent-detail). */
  selected: any = null;
  /** indentId whose submit / delete / cancel is running. */
  busyId: any = null;
  /** The Draft open in the Raise Indent form for editing. */
  editing: any = null;

  constructor(
    private readonly indentService: IndentService,
    private readonly alertService: ConfirmationDialogsService,
  ) {}

  ngOnChanges(changes: SimpleChanges) {
    if (changes['serviceID'] || changes['userID']) {
      this.loadStores();
    }
  }

  /** Finds the admin's store for this serviceline, then lists its indents. */
  loadStores() {
    this.stores = [];
    this.fromFacilityId = null;
    this.locations = [];
    this.notice = '';
    this.rows = [];
    this.totalCount = null;
    this.closeDetail();
    this.editing = null;
    if (this.userID == null || this.serviceID == null) {
      return;
    }
    const userID = this.userID;
    const serviceID = this.serviceID;
    this.hierarchyLoading = true;
    this.indentService.getAdminHierarchy(userID, serviceID).subscribe(
      (response: any) => {
        if (this.userID !== userID || this.serviceID !== serviceID) {
          return;
        }
        this.hierarchyLoading = false;
        const data = response?.statusCode === 200 ? response.data : null;
        this.stores = data?.stores || [];
        this.locations = (data?.locations || []).filter(
          (location: any) =>
            location.serviceID === undefined ||
            String(location.serviceID) === String(serviceID),
        );
        if (this.stores.length > 0) {
          this.fromFacilityId = this.stores[0].facilityID;
        } else if (data) {
          this.notice =
            'No store is set up at your location for this serviceline, so there are no indents to show.';
          return;
        }
        // If adminHierarchy failed, still try the list: the backend may
        // find the store by itself.
        this.applyFilters();
      },
      () => {
        if (this.userID !== userID || this.serviceID !== serviceID) {
          return;
        }
        this.hierarchyLoading = false;
        this.applyFilters();
      },
    );
  }

  applyFilters() {
    this.pageNo = 1;
    this.loadList();
  }

  clearFilters() {
    this.status = [];
    this.indentType = '';
    this.fromDate = '';
    this.toDate = '';
    this.search = '';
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

  /**
   * /indent/raised needs usrMappingId only when the admin has more than one
   * mapping or store; then send the mapping at the chosen store's location.
   */
  private get usrMappingId(): any {
    if (this.locations.length <= 1 && this.stores.length <= 1) {
      return undefined;
    }
    const store = this.stores.find(
      (item: any) => item.facilityID === this.fromFacilityId,
    );
    const location =
      this.locations.find((item: any) => this.isAtStore(item, store)) ||
      this.locations[0];
    return location?.uSRMappingID;
  }

  private isAtStore(location: any, store: any): boolean {
    if (!store) {
      return false;
    }
    if (store.blockID) {
      return String(location.blockID) === String(store.blockID);
    }
    if (store.districtID) {
      return String(location.districtID) === String(store.districtID);
    }
    return String(location.stateID) === String(store.stateID);
  }

  loadList() {
    this.listError = '';
    this.loading = true;
    const request = {
      status: this.status.join(','),
      indentType: this.indentType,
      fromDate: this.fromDate,
      toDate: this.toDate,
      search: this.search.trim(),
      pageNo: this.pageNo,
      pageSize: this.pageSize,
      fromFacilityId: this.fromFacilityId,
      serviceID: this.serviceID,
      usrMappingId: this.usrMappingId,
    };
    this.indentService.getRaised(request).subscribe(
      (response: any) => {
        this.loading = false;
        if (response?.statusCode !== 200) {
          this.rows = [];
          this.totalCount = null;
          this.listError = response?.errorMessage || 'Could not load indents';
          return;
        }
        this.setRows(response.data);
      },
      (err: any) => {
        this.loading = false;
        this.rows = [];
        this.totalCount = null;
        this.listError = err?.error?.errorMessage || 'Could not load indents';
      },
    );
  }

  /** data is { totalRecords, pageNo, pageSize, rows } (API 10). */
  private setRows(data: any) {
    this.rows = Array.isArray(data?.rows) ? data.rows : [];
    const total = data?.totalRecords;
    this.totalCount = typeof total === 'number' ? total : null;
  }

  typeLabel(type: string): string {
    return type === 'ASSETS' ? 'Assets' : 'Consumables / Medicines';
  }

  /** CSS class for the status badge, e.g. "Partially Approved" → partially-approved. */
  statusClass(status: string): string {
    return (status || '').toLowerCase().replace(/\s+/g, '-');
  }

  isDraft(row: any): boolean {
    return row?.status === 'Draft';
  }

  /** Cancel is allowed only for Submitted with no line actioned yet. */
  canCancel(row: any): boolean {
    if (row?.status !== 'Submitted') {
      return false;
    }
    const approved = Number(row.totalApprovedQty || 0);
    const fulfilled = Number(row.totalFulfilledQty || 0);
    return approved === 0 && fulfilled === 0;
  }

  /** Opens the Draft in the Raise Indent form, in place of the detail. */
  editDraft(row: any) {
    this.closeDetail();
    this.editing = row;
  }

  closeEditor() {
    this.editing = null;
  }

  /** The edited Draft was saved or submitted: close the form, refresh. */
  onDraftSaved() {
    this.editing = null;
    this.loadList();
  }

  view(row: any) {
    this.editing = null;
    this.selected = row;
  }

  closeDetail() {
    this.selected = null;
  }

  submitDraft(row: any) {
    this.alertService
      .confirm('confirm', `Submit draft ${row.indentNumber || ''}?`)
      .subscribe((ok: any) => {
        if (!ok) {
          return;
        }
        this.runAction(
          row,
          this.indentService.submitIndent(row.indentId),
          `Indent ${row.indentNumber || ''} submitted`,
        );
      });
  }

  deleteDraft(row: any) {
    this.alertService
      .confirm(
        'confirm',
        `Delete draft ${row.indentNumber || ''}? This cannot be undone.`,
      )
      .subscribe((ok: any) => {
        if (!ok) {
          return;
        }
        this.runAction(
          row,
          this.indentService.deleteDraft(row.indentId),
          `Draft ${row.indentNumber || ''} deleted`,
        );
      });
  }

  cancelIndent(row: any) {
    this.alertService
      .remarks(`Reason for cancelling ${row.indentNumber || 'this indent'}`)
      .subscribe((reason: any) => {
        // The dialog returns the typed text, or something else on Cancel.
        if (typeof reason !== 'string') {
          return;
        }
        const text = reason.trim();
        if (!text) {
          this.alertService.alert('Reason is required to cancel', 'error');
          return;
        }
        this.runAction(
          row,
          this.indentService.cancelIndent(row.indentId, text),
          `Indent ${row.indentNumber || ''} cancelled`,
        );
      });
  }

  /** Runs submit / delete / cancel, then refreshes the list. */
  private runAction(row: any, call: Observable<any>, successMessage: string) {
    this.busyId = row.indentId;
    call.subscribe(
      (response: any) => {
        this.busyId = null;
        if (response?.statusCode !== 200) {
          this.showError(response, 'The action failed');
          return;
        }
        this.alertService.alert(successMessage, 'success');
        if (this.selected?.indentId === row.indentId) {
          this.closeDetail();
        }
        if (this.editing?.indentId === row.indentId) {
          this.editing = null;
        }
        this.loadList();
      },
      (err: any) => {
        this.busyId = null;
        this.showError(err?.error, 'The action failed');
      },
    );
  }

  private showError(response: any, fallback: string) {
    const fieldMessages = (response?.fieldErrors || []).map(
      (fieldError: any) => fieldError.message,
    );
    const message = [response?.errorMessage, ...fieldMessages]
      .filter(Boolean)
      .join('\n');
    this.alertService.alert(message || fallback, 'error');
  }
}
