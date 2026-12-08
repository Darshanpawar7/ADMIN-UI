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
import { Injectable } from '@angular/core';
import { HttpClient, HttpParams, HttpResponse } from '@angular/common/http';
import { Observable } from 'rxjs';
import { ConfigService } from '../config/config.service';

/** Filters of the Indent Register (API 20 / 21). */
export interface RegisterFilter {
  stateId?: any;
  districtId?: any;
  blockId?: any;
  fromFacilityId?: any;
  toFacilityId?: any;
  indentType?: string;
  status?: string;
  fromDate: string;
  toDate: string;
  minPendingDays?: any;
  pageNo?: number;
  pageSize?: number;
  sortBy?: string;
  sortDir?: string;
}

/**
 * Indent APIs of Admin-API (base path /indent), as in
 * "AMRIT Inventory – Indent API (Technical Document)" v1.4.
 */
@Injectable({ providedIn: 'root' })
export class IndentService {
  private readonly indentUrl: string;

  constructor(
    private readonly http: HttpClient,
    private readonly basepaths: ConfigService,
  ) {
    this.indentUrl = this.basepaths.getAdminBaseUrl() + 'indent/';
  }

  /** Builds query params, leaving out empty values. */
  private params(values: Record<string, any>): HttpParams {
    let params = new HttpParams();
    Object.keys(values).forEach((key) => {
      const value = values[key];
      if (value !== undefined && value !== null && value !== '') {
        params = params.set(key, String(value));
      }
    });
    return params;
  }

  /**
   * The admin's own stores and the admin(s) one level above who receive the
   * indent, with their stores (Indent Admin Hierarchy API).
   */
  getAdminHierarchy(userID: any, serviceID?: any): Observable<any> {
    return this.http.get(this.indentUrl + 'adminHierarchy', {
      params: this.params({ userID, serviceID }),
    });
  }

  /** API 1: indent date, from / to store, store manager and role flags. */
  getFormDefaults(usrMappingId?: any): Observable<any> {
    return this.http.get(this.indentUrl + 'formDefaults', {
      params: this.params({ usrMappingId }),
    });
  }

  /** API 2: item categories of the caller's store, optionally by item class. */
  getItemCategories(itemClass?: string, usrMappingId?: any): Observable<any> {
    return this.http.get(this.indentUrl + 'itemCategories', {
      params: this.params({ itemClass, usrMappingId }),
    });
  }

  /** API 3: asset types from Asset Category Master. */
  getAssetTypes(): Observable<any> {
    return this.http.get(this.indentUrl + 'assetTypes');
  }

  /** API 4: items with current stock and threshold, below-threshold first. */
  getItems(filter: {
    itemClass?: string;
    itemCategoryId?: any;
    search?: string;
    usrMappingId?: any;
  }): Observable<any> {
    return this.http.get(this.indentUrl + 'items', {
      params: this.params(filter),
    });
  }

  /** API 5: assets with current stock and their models. */
  getAssets(filter: {
    assetType?: string;
    search?: string;
    usrMappingId?: any;
  }): Observable<any> {
    return this.http.get(this.indentUrl + 'assets', {
      params: this.params(filter),
    });
  }

  /** API 6: create or update a draft; submit: true also submits it. */
  saveIndent(request: any): Observable<any> {
    return this.http.post(this.indentUrl + 'save', request);
  }

  /** API 7: submit a saved Draft. */
  submitIndent(indentId: any): Observable<any> {
    return this.http.post(this.indentUrl + 'submit/' + indentId, {});
  }

  /** API 8: soft-delete a Draft. */
  deleteDraft(indentId: any): Observable<any> {
    return this.http.post(this.indentUrl + 'deleteDraft/' + indentId, {});
  }

  /** API 9: cancel a Submitted indent whose lines are all still Pending. */
  cancelIndent(indentId: any, reason: string): Observable<any> {
    return this.http.post(this.indentUrl + 'cancel/' + indentId, {
      indentId,
      reason,
    });
  }

  /**
   * API 10: indents raised by the caller's stores, newest first, headers
   * only. For an admin these are the adminHierarchy stores: serviceID
   * narrows them to a serviceline and fromFacilityId to one store.
   * usrMappingId picks a mapping when the user has several. status is a
   * comma-separated list.
   */
  getRaised(filter: {
    status?: string;
    indentType?: string;
    fromDate?: string;
    toDate?: string;
    search?: string;
    pageNo?: number;
    pageSize?: number;
    fromFacilityId?: any;
    serviceID?: any;
    usrMappingId?: any;
  }): Observable<any> {
    return this.http.get(this.indentUrl + 'raised', {
      params: this.params(filter),
    });
  }

  /**
   * API 13: indents raised to the caller's store, waiting for a decision
   * (default status Submitted,Hold). Headers only; pending alerts first,
   * then oldest submitted.
   */
  getForApproval(filter: {
    status?: string;
    fromFacilityId?: any;
    indentType?: string;
    onlyDuplicates?: boolean;
    onlyAlerts?: boolean;
    fromDate?: string;
    toDate?: string;
    search?: string;
    pageNo?: number;
    pageSize?: number;
  }): Observable<any> {
    return this.http.get(this.indentUrl + 'forApproval', {
      params: this.params(filter),
    });
  }

  /**
   * API 14: Approve / Reject / Hold lines of an indent raised to the
   * caller's store. Returns { indent, warnings }; a validation problem
   * returns 400 with fieldErrors keyed by indentItemId, nothing saved.
   */
  actionIndent(request: {
    indentId: any;
    items: {
      indentItemId: any;
      action: 'Approve' | 'Reject' | 'Hold';
      approvedQty?: number | null;
      reason?: string;
    }[];
  }): Observable<any> {
    return this.http.post(this.indentUrl + 'action', request);
  }

  /**
   * API 20: Indent Register, indents of the caller's store and every store
   * under it (Drafts never). fromDate and toDate are mandatory, at most one
   * year apart. Returns { totalRecords, pageNo, pageSize, rows, summary }.
   */
  getRegister(filter: RegisterFilter): Observable<any> {
    return this.http.get(this.indentUrl + 'register', {
      params: this.params(filter),
    });
  }

  /**
   * API 21: the register as an xlsx or pdf file, same filters, no paging.
   * Over the line limit the server answers JSON 400 instead of a file.
   */
  exportRegister(
    filter: RegisterFilter,
    format: 'xlsx' | 'pdf',
  ): Observable<HttpResponse<Blob>> {
    const { pageNo, pageSize, ...rest } = filter;
    return this.http.get(this.indentUrl + 'register/export', {
      params: this.params({ ...rest, format }),
      responseType: 'blob',
      observe: 'response',
    });
  }

  /** API 11: one indent with its lines. */
  getIndent(indentId: any): Observable<any> {
    return this.http.get(this.indentUrl + indentId);
  }

  /** API 12: status history of an indent, oldest first. */
  getHistory(indentId: any): Observable<any> {
    return this.http.get(this.indentUrl + indentId + '/history');
  }
}
