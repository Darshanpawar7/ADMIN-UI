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
import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { ConfigService } from '../config/config.service';
import {
  ApiLevel,
  ApiResponse,
  Camp,
  CampIssueRequest,
  CampIssueSaved,
  ItemBatch,
  ItemClass,
  LocalPurchaseDetail,
  LocalPurchaseRequest,
  LocalPurchaseSaved,
  LocalPurchaseSummary,
  LocalSupplierRequest,
  Manufacturer,
  NewTransferInfo,
  PagedList,
  PendingTransfer,
  ReceiptRequest,
  ReceiptSaved,
  ReceiptUpload,
  StockEntryRequest,
  StockEntrySaved,
  StockItem,
  StoreContext,
  Supplier,
  TransferDestination,
  TransferLines,
  TransferReceipt,
  TransferRequest,
  TransferSaved,
  UploadedDocument,
} from './stock-movement.model';

export interface ListFilter {
  fromDate?: string;
  toDate?: string;
  status?: string;
  pageNo?: number;
  pageSize?: number;
}

/**
 * Stock Movement APIs (BRD section 3), served by Admin-API under /inventory/*.
 * The user's store comes from the token. When the user has a store mapping,
 * its usrMappingID is sent with every call so all calls use the same store.
 */
@Injectable()
export class StockMovementService {
  admin_Base_Url: any;
  common_Base_Url: any;
  private usrMappingID: number | null = null;

  constructor(
    private http: HttpClient,
    public basepaths: ConfigService,
  ) {
    this.admin_Base_Url = this.basepaths.getAdminBaseUrl() + 'inventory/';
    this.common_Base_Url = this.basepaths.getCommonBaseURL();
  }

  setUsrMappingID(usrMappingID: number | null) {
    this.usrMappingID = usrMappingID;
  }

  // Lookups (L1–L8)
  /**
   * L1. With a providerServiceMapID (the Serviceline + State chosen on the
   * screen), the API returns the user's store for that mapping.
   */
  getUserStoreContext(
    providerServiceMapID?: number | null,
  ): Observable<ApiResponse<StoreContext>> {
    return this.post(
      'getUserStoreContext',
      providerServiceMapID ? { providerServiceMapID } : {},
      false,
    );
  }

  getManufacturers(
    providerServiceMapID?: number | null,
  ): Observable<ApiResponse<Manufacturer[]>> {
    return this.post('getManufacturers', { providerServiceMapID });
  }

  getSuppliers(
    includeLocal: boolean,
    providerServiceMapID?: number | null,
  ): Observable<ApiResponse<Supplier[]>> {
    return this.post('getSuppliers', { providerServiceMapID, includeLocal });
  }

  saveLocalSupplier(
    supplier: LocalSupplierRequest,
  ): Observable<ApiResponse<Supplier>> {
    return this.post('saveLocalSupplier', supplier);
  }

  getItemsByClass(
    itemClass: ItemClass,
    onlyInStock: boolean,
    searchText?: string,
  ): Observable<ApiResponse<StockItem[]>> {
    return this.post('getItemsByClass', { itemClass, onlyInStock, searchText });
  }

  getItemBatches(itemID: number): Observable<ApiResponse<ItemBatch[]>> {
    return this.post('getItemBatches', { itemID });
  }

  getTransferDestinations(
    level: Exclude<ApiLevel, 'National'>,
    parentID?: number | null,
  ): Observable<ApiResponse<TransferDestination[]>> {
    return this.post('getTransferDestinations', { level, parentID });
  }

  // Location master (Common-API), the same lists the Zone and Van Master screens use.
  getStatesByCountry(countryID: number): Observable<any> {
    return this.http.get(this.common_Base_Url + 'location/states/' + countryID);
  }

  getDistricts(stateID: number): Observable<any> {
    return this.http.get(
      this.common_Base_Url + 'location/districts/' + stateID,
    );
  }

  /** Blocks / TUs of a district (m_districtblock). */
  getBlocks(districtID: number): Observable<any> {
    return this.http.get(
      this.common_Base_Url + 'location/taluks/' + districtID,
    );
  }

  getCamps(): Observable<ApiResponse<Camp[]>> {
    return this.post('getCamps', {});
  }

  // Stock Entry against Invoice (SE1–SE3)
  saveStockEntry(
    stockEntry: StockEntryRequest,
  ): Observable<ApiResponse<StockEntrySaved>> {
    return this.post('stockEntry/save', stockEntry);
  }

  getStockEntryList(
    filter: ListFilter,
  ): Observable<ApiResponse<PagedList<any>>> {
    return this.post('stockEntry/list', filter);
  }

  getStockEntryByID(stockEntryID: number): Observable<ApiResponse<any>> {
    return this.post('stockEntry/getByID', { stockEntryID });
  }

  // Stock Transfer (TR1–TR5)
  getNewTransferInfo(): Observable<ApiResponse<NewTransferInfo>> {
    return this.post('transfer/getNewTransferInfo', {});
  }

  saveTransfer(
    transfer: TransferRequest,
  ): Observable<ApiResponse<TransferSaved>> {
    return this.post('transfer/save', transfer);
  }

  getTransferList(
    direction: 'Sent' | 'Incoming',
    filter: ListFilter,
  ): Observable<ApiResponse<PagedList<any>>> {
    return this.post('transfer/list', { direction, ...filter });
  }

  getTransferReceipt(
    transferID: number,
  ): Observable<ApiResponse<TransferReceipt>> {
    return this.post('transfer/getReceipt', { transferID });
  }

  cancelTransfer(
    transferID: number,
    reason: string,
  ): Observable<ApiResponse<any>> {
    return this.post('transfer/cancel', { transferID, reason });
  }

  // Physical Stock Entry against Receipt (RC1–RC5)
  getPendingTransfers(): Observable<ApiResponse<PendingTransfer[]>> {
    return this.post('receipt/getPendingTransfers', {});
  }

  getTransferLines(transferID: number): Observable<ApiResponse<TransferLines>> {
    return this.post('receipt/getTransferLines', { transferID });
  }

  saveReceipt(receipt: ReceiptRequest): Observable<ApiResponse<ReceiptSaved>> {
    return this.post('receipt/save', receipt);
  }

  /** Returns the .xlsx file, or a JSON envelope (as a Blob) when there is an error. */
  downloadReceiptTemplate(transferID: number): Observable<Blob> {
    return this.http.post(
      this.admin_Base_Url + 'receipt/downloadTemplate',
      this.withMapping({ transferID }),
      { responseType: 'blob' },
    );
  }

  uploadReceiptDocument(
    transferID: number,
    file: File,
  ): Observable<ApiResponse<ReceiptUpload>> {
    const formData = this.formData(file);
    formData.append('transferID', String(transferID));
    return this.http.post<ApiResponse<ReceiptUpload>>(
      this.admin_Base_Url + 'receipt/uploadDocument',
      formData,
    );
  }

  // Local Purchase (LP1–LP5)
  uploadLocalPurchaseInvoice(
    file: File,
  ): Observable<ApiResponse<UploadedDocument>> {
    return this.http.post<ApiResponse<UploadedDocument>>(
      this.admin_Base_Url + 'localPurchase/uploadInvoice',
      this.formData(file),
    );
  }

  saveLocalPurchase(
    purchase: LocalPurchaseRequest,
  ): Observable<ApiResponse<LocalPurchaseSaved>> {
    return this.post('localPurchase/save', purchase);
  }

  getLocalPurchaseList(
    direction: 'Mine' | 'ForApproval',
    filter: ListFilter,
  ): Observable<ApiResponse<PagedList<LocalPurchaseSummary>>> {
    return this.post('localPurchase/list', { direction, ...filter });
  }

  getLocalPurchaseByID(
    localPurchaseID: number,
  ): Observable<ApiResponse<LocalPurchaseDetail>> {
    return this.post('localPurchase/getByID', { localPurchaseID });
  }

  approveLocalPurchase(
    localPurchaseID: number,
    action: 'Approve' | 'Reject',
    reason: string | null,
  ): Observable<
    ApiResponse<{ localPurchaseID: number; approvalStatus: string }>
  > {
    return this.post('localPurchase/approve', {
      localPurchaseID,
      action,
      reason,
    });
  }

  /** Invoice copy or receipt upload. Errors come back as a JSON envelope Blob. */
  downloadDocument(documentID: number): Observable<Blob> {
    return this.http.post(
      this.admin_Base_Url + 'document/download',
      this.withMapping({ documentID }),
      { responseType: 'blob' },
    );
  }

  // Issue to Camp (IC1–IC3)
  saveCampIssue(
    campIssue: CampIssueRequest,
  ): Observable<ApiResponse<CampIssueSaved>> {
    return this.post('campIssue/save', campIssue);
  }

  updateCampIssueReturn(
    campIssueID: number,
    items: { campIssueItemID: number; returnedQty: number }[],
  ): Observable<ApiResponse<any>> {
    return this.post('campIssue/updateReturn', { campIssueID, items });
  }

  getCampIssueList(
    filter: ListFilter & { campID?: number },
  ): Observable<ApiResponse<PagedList<any>>> {
    return this.post('campIssue/list', filter);
  }

  private post<T>(
    path: string,
    body: object,
    sendMapping = true,
  ): Observable<ApiResponse<T>> {
    return this.http.post<ApiResponse<T>>(
      this.admin_Base_Url + path,
      sendMapping ? this.withMapping(body) : body,
    );
  }

  private withMapping(body: object): object {
    return this.usrMappingID === null
      ? body
      : { ...body, usrMappingID: this.usrMappingID };
  }

  private formData(file: File): FormData {
    const formData = new FormData();
    formData.append('file', file, file.name);
    if (this.usrMappingID !== null) {
      formData.append('usrMappingID', String(this.usrMappingID));
    }
    return formData;
  }
}
