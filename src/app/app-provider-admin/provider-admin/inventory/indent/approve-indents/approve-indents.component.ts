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
import { IndentService } from 'src/app/core/services/inventory-services/indent.service';
import { ConfirmationDialogsService } from 'src/app/core/services/dialog/confirmation.service';

type LineAction = '' | 'Approve' | 'Reject' | 'Hold';

/** One line of the open indent, with the approver's decision. */
interface ApprovalLine {
  source: any;
  action: LineAction;
  approvedQty: number | null;
  reason: string;
  error?: string;
}

/**
 * Approve Indent (Indent API v1.4, section 7): indents raised to the
 * logged-in admin's store (GET indent/forApproval). Opening one loads its
 * lines (GET indent/{indentId}, approver view); each Pending / Hold line can
 * be approved with a quantity, rejected or put on hold, and the decisions
 * are saved together with POST indent/action.
 */
@Component({
  selector: 'app-approve-indents',
  templateUrl: './approve-indents.component.html',
  styleUrls: ['./approve-indents.component.css'],
})
export class ApproveIndentsComponent implements OnChanges {
  /** Serviceline chosen on the Indent page; the list loads once it is set. */
  @Input() serviceID: any;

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
  readonly actions: LineAction[] = ['Approve', 'Reject', 'Hold'];
  readonly pageSize = 20;

  // Filters
  status: string[] = ['Submitted', 'Hold'];
  indentType = '';
  search = '';
  onlyAlerts = false;
  onlyDuplicates = false;

  // List
  loading = false;
  rows: any[] = [];
  totalCount: number | null = null;
  pageNo = 1;
  listError = '';

  // The indent being reviewed
  selected: any = null;
  indent: any = null;
  lines: ApprovalLine[] = [];
  history: any[] = [];
  detailLoading = false;
  saving = false;

  constructor(
    private readonly indentService: IndentService,
    private readonly alertService: ConfirmationDialogsService,
  ) {}

  ngOnChanges(changes: SimpleChanges) {
    if (changes['serviceID']) {
      this.closeReview();
      this.applyFilters();
    }
  }

  // ---------- List ----------

  applyFilters() {
    this.pageNo = 1;
    this.loadList();
  }

  clearFilters() {
    this.status = ['Submitted', 'Hold'];
    this.indentType = '';
    this.search = '';
    this.onlyAlerts = false;
    this.onlyDuplicates = false;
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
    if (this.serviceID == null) {
      this.rows = [];
      return;
    }
    this.listError = '';
    this.loading = true;
    this.indentService
      .getForApproval({
        status: this.status.join(','),
        indentType: this.indentType,
        search: this.search.trim(),
        onlyAlerts: this.onlyAlerts || undefined,
        onlyDuplicates: this.onlyDuplicates || undefined,
        pageNo: this.pageNo,
        pageSize: this.pageSize,
      })
      .subscribe(
        (response: any) => {
          this.loading = false;
          if (response?.statusCode !== 200) {
            this.setListError(response?.errorMessage);
            return;
          }
          this.setRows(response.data);
        },
        (err: any) => {
          this.loading = false;
          this.setListError(err?.error?.errorMessage);
        },
      );
  }

  /** The list comes as an array, or as a page { totalRecords, rows }. */
  private setRows(data: any) {
    if (Array.isArray(data)) {
      this.rows = data;
      this.totalCount = null;
      return;
    }
    this.rows = Array.isArray(data?.rows) ? data.rows : [];
    this.totalCount =
      typeof data?.totalRecords === 'number' ? data.totalRecords : null;
  }

  private setListError(message?: string) {
    this.rows = [];
    this.totalCount = null;
    this.listError = message || 'Could not load indents for approval';
  }

  // ---------- Review one indent ----------

  review(row: any) {
    this.selected = row;
    this.indent = null;
    this.lines = [];
    this.history = [];
    this.loadIndent(row.indentId);
  }

  closeReview() {
    this.selected = null;
    this.indent = null;
    this.lines = [];
    this.history = [];
    this.detailLoading = false;
  }

  private loadIndent(indentId: any) {
    this.detailLoading = true;
    this.indentService.getIndent(indentId).subscribe(
      (response: any) => {
        if (this.selected?.indentId !== indentId) {
          return;
        }
        this.detailLoading = false;
        if (response?.statusCode !== 200 || !response.data) {
          this.alertService.alert(
            response?.errorMessage || 'Could not load the indent',
            'error',
          );
          return;
        }
        this.setIndent(response.data);
      },
      (err: any) => {
        if (this.selected?.indentId !== indentId) {
          return;
        }
        this.detailLoading = false;
        this.alertService.alert(
          err?.error?.errorMessage || 'Could not load the indent',
          'error',
        );
      },
    );
    this.indentService.getHistory(indentId).subscribe(
      (response: any) => {
        if (this.selected?.indentId !== indentId) {
          return;
        }
        this.history =
          response?.statusCode === 200 && Array.isArray(response.data)
            ? response.data
            : [];
      },
      () => {
        // History is extra; the review still works without it.
      },
    );
  }

  private setIndent(indent: any) {
    this.indent = indent;
    this.lines = (indent.items || []).map((item: any) => ({
      source: item,
      action: '',
      approvedQty: null,
      reason: '',
    }));
  }

  /** The header can be actioned only while Submitted or Hold. */
  get canAction(): boolean {
    const status = this.indent?.status;
    return status === 'Submitted' || status === 'Hold';
  }

  /** A line can be actioned only while Pending or Hold. */
  isOpen(line: ApprovalLine): boolean {
    const status = line.source?.status;
    return this.canAction && (status === 'Pending' || status === 'Hold');
  }

  onActionChange(line: ApprovalLine) {
    line.error = undefined;
    if (line.action === 'Approve' && line.approvedQty === null) {
      line.approvedQty = Number(line.source?.requestedQty) || 0;
    }
    if (line.action !== 'Approve') {
      line.approvedQty = null;
    }
  }

  /** Approve every open line with its requested quantity. */
  approveAll() {
    this.lines
      .filter((line) => this.isOpen(line))
      .forEach((line) => {
        line.action = 'Approve';
        line.approvedQty = Number(line.source?.requestedQty) || 0;
        line.error = undefined;
      });
  }

  /** Asks one reason, then marks every open line Reject or Hold with it. */
  setAllWithReason(action: 'Reject' | 'Hold') {
    const verb = action === 'Reject' ? 'rejecting' : 'holding';
    this.alertService
      .remarks(`Reason for ${verb} all open items`)
      .subscribe((reason: any) => {
        // The dialog returns the typed text, or something else on Cancel.
        if (typeof reason !== 'string') {
          return;
        }
        const text = reason.trim();
        if (!text) {
          this.alertService.alert('Reason is required', 'error');
          return;
        }
        this.lines
          .filter((line) => this.isOpen(line))
          .forEach((line) => {
            line.action = action;
            line.approvedQty = null;
            line.reason = text;
            line.error = undefined;
          });
      });
  }

  /** Problem with the decision on a line, or '' when it can be sent. */
  lineProblem(line: ApprovalLine): string {
    if (!line.action) {
      return '';
    }
    const reason = line.reason.trim();
    if (line.action === 'Approve') {
      const qty = Number(line.approvedQty);
      const requested = Number(line.source?.requestedQty);
      if (
        line.approvedQty === null ||
        (line.approvedQty as any) === '' ||
        !Number.isInteger(qty) ||
        qty < 0
      ) {
        return 'Approved qty must be a whole number, 0 or more';
      }
      if (qty > requested) {
        return `Approved qty cannot be more than requested (${requested})`;
      }
      if (qty === 0 && !reason) {
        return 'Reason is required when approved qty is 0';
      }
      return '';
    }
    return reason ? '' : `Reason is required to ${line.action.toLowerCase()}`;
  }

  /** Approved qty above the store's stock: allowed, but warned. */
  overStock(line: ApprovalLine): boolean {
    const stock = line.source?.supplierAvailableStock;
    return (
      line.action === 'Approve' &&
      stock !== null &&
      stock !== undefined &&
      Number(line.approvedQty) > Number(stock)
    );
  }

  get chosenLines(): ApprovalLine[] {
    return this.lines.filter((line) => this.isOpen(line) && !!line.action);
  }

  get canSave(): boolean {
    return (
      !this.saving &&
      this.chosenLines.length > 0 &&
      this.chosenLines.every((line) => !this.lineProblem(line))
    );
  }

  save() {
    if (!this.canSave) {
      return;
    }
    const chosen = this.chosenLines;
    const counts = this.actions
      .map((action) => {
        const count = chosen.filter((line) => line.action === action).length;
        return count ? `${action} ${count}` : '';
      })
      .filter(Boolean)
      .join(', ');
    this.alertService
      .confirm(
        'confirm',
        `Save decisions on ${this.indent?.indentNumber || 'this indent'} (${counts})?`,
      )
      .subscribe((ok: any) => {
        if (ok) {
          this.sendAction(chosen);
        }
      });
  }

  private sendAction(chosen: ApprovalLine[]) {
    chosen.forEach((line) => (line.error = undefined));
    const request = {
      indentId: this.indent.indentId,
      items: chosen.map((line) => ({
        indentItemId: line.source.indentItemId,
        action: line.action as 'Approve' | 'Reject' | 'Hold',
        approvedQty:
          line.action === 'Approve' ? Number(line.approvedQty) : undefined,
        reason: line.reason.trim(),
      })),
    };
    this.saving = true;
    this.indentService.actionIndent(request).subscribe(
      (response: any) => {
        this.saving = false;
        if (response?.statusCode !== 200) {
          this.showErrors(response);
          return;
        }
        const warnings: string[] = (response.data?.warnings || []).map(
          (warning: any) => warning.message,
        );
        const updated = response.data?.indent;
        const message = [
          `Saved. Indent ${updated?.indentNumber || this.indent.indentNumber || ''} is now ${updated?.status || 'updated'}.`,
          ...warnings,
        ].join('\n');
        this.alertService.alert(message, warnings.length ? 'warn' : 'success');
        if (updated?.items) {
          this.setIndent(updated);
        } else {
          this.loadIndent(this.indent.indentId);
        }
        this.loadList();
      },
      (err: any) => {
        this.saving = false;
        this.showErrors(err?.error);
      },
    );
  }

  /** fieldErrors keyed by indentItemId go under their lines. */
  private showErrors(response: any) {
    const others: string[] = [];
    (response?.fieldErrors || []).forEach((fieldError: any) => {
      const line = this.lines.find(
        (item) =>
          fieldError.indentItemId != null &&
          String(item.source?.indentItemId) === String(fieldError.indentItemId),
      );
      if (line) {
        line.error = line.error
          ? `${line.error}; ${fieldError.message}`
          : fieldError.message;
      } else {
        others.push(fieldError.message);
      }
    });
    const message = [response?.errorMessage, ...others]
      .filter(Boolean)
      .join('\n');
    this.alertService.alert(message || 'Could not save the decisions', 'error');
  }

  // ---------- Labels ----------

  typeLabel(type: string): string {
    return type === 'ASSETS' ? 'Assets' : 'Consumables / Medicines';
  }

  /** CSS class for a status badge, e.g. "Partially Approved" → partially-approved. */
  statusClass(status: string): string {
    return (status || '').toLowerCase().replace(/\s+/g, '-');
  }

  /** Line name: item, or "asset name - model" for assets. */
  lineName(line: any): string {
    if (line?.lineType === 'ASSET' || line?.assetCategoryId != null) {
      return [line.assetName, line.assetModel].filter(Boolean).join(' - ');
    }
    return line?.itemName || '';
  }

  /** History entry's actor: "name, store" (or just the name). */
  actorLabel(entry: any): string {
    const name = entry?.createdByName || entry?.createdBy || 'System';
    return [name, entry?.createdByStore].filter(Boolean).join(', ');
  }
}
