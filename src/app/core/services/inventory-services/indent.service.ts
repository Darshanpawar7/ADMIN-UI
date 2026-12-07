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
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { ConfigService } from '../config/config.service';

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
}
