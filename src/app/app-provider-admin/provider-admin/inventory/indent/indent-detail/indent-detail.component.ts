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
import {
  Component,
  EventEmitter,
  Input,
  OnChanges,
  Output,
  SimpleChanges,
} from '@angular/core';
import { IndentService } from 'src/app/core/services/inventory-services/indent.service';
import { ConfirmationDialogsService } from 'src/app/core/services/dialog/confirmation.service';

/**
 * Read-only view of one indent: header, lines (GET indent/{indentId}) and
 * status history (GET indent/{indentId}/history). Until the lines load, the
 * header comes from the list row. Buttons for the indent go in as content.
 */
@Component({
  selector: 'app-indent-detail',
  templateUrl: './indent-detail.component.html',
  styleUrls: ['./indent-detail.component.css'],
})
export class IndentDetailComponent implements OnChanges {
  /** The list row of the indent to show (needs indentId). */
  @Input() row: any = null;
  @Output() closed = new EventEmitter<void>();

  detail: any = null;
  history: any[] = [];
  loading = false;

  constructor(
    private readonly indentService: IndentService,
    private readonly alertService: ConfirmationDialogsService,
  ) {}

  ngOnChanges(changes: SimpleChanges) {
    if (changes['row']) {
      this.load();
    }
  }

  /** The full indent once loaded, else the list row. */
  get header(): any {
    return this.detail || this.row;
  }

  private load() {
    this.detail = null;
    this.history = [];
    const indentId = this.row?.indentId;
    if (indentId == null) {
      this.loading = false;
      return;
    }
    this.loading = true;
    this.indentService.getIndent(indentId).subscribe(
      (response: any) => {
        if (this.row?.indentId !== indentId) {
          return;
        }
        this.loading = false;
        if (response?.statusCode !== 200) {
          this.alertService.alert(
            response?.errorMessage || 'Could not load the indent',
            'error',
          );
          return;
        }
        this.detail = response.data;
      },
      (err: any) => {
        if (this.row?.indentId !== indentId) {
          return;
        }
        this.loading = false;
        this.alertService.alert(
          err?.error?.errorMessage || 'Could not load the indent',
          'error',
        );
      },
    );
    this.indentService.getHistory(indentId).subscribe(
      (response: any) => {
        if (this.row?.indentId !== indentId) {
          return;
        }
        this.history =
          response?.statusCode === 200 && Array.isArray(response.data)
            ? response.data
            : [];
      },
      () => {
        // History is extra; the detail still shows without it.
      },
    );
  }

  typeLabel(type: string): string {
    return type === 'ASSETS' ? 'Assets' : 'Consumables / Medicines';
  }

  /** CSS class for a status badge, e.g. "Partially Approved" → partially-approved. */
  statusClass(status: string): string {
    return (status || '').toLowerCase().replace(/\s+/g, '-');
  }

  /** Line name: item, or "asset name - model" for assets. */
  lineName(line: any): string {
    if (line?.lineType === 'ASSET') {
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
