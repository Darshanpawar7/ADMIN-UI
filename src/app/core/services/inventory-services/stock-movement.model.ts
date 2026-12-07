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

/** Request and response shapes of the Admin-API /inventory/* Stock Movement endpoints. */

export interface ApiResponse<T> {
  data: T;
  statusCode: number;
  errorMessage: string;
  status: string;
}

export interface PagedList<T> {
  items: T[];
  totalCount: number;
}

export type ApiLevel = 'National' | 'State' | 'District' | 'Block/TU';
export type ItemClass = 'Consumables' | 'Medicines';

/** L1 */
export interface StoreContext {
  userID: number;
  userName: string;
  userFullName?: string;
  usrMappingID: number | null;
  roleName: string;
  level: ApiLevel;
  storeID: number | null;
  storeName: string | null;
  parentStoreID: number | null;
  parentStoreName: string | null;
  stateID: number | null;
  districtID: number | null;
  blockID: number | null;
  providerServiceMapID: number | null;
  canViewPrice: boolean;
}

/** L2 */
export interface Manufacturer {
  manufacturerID: number;
  manufacturerCode: string;
  manufacturerName: string;
}

/** L3, L4 */
export interface Supplier {
  supplierID: number;
  supplierCode?: string;
  supplierName: string;
  gstin?: string | null;
  isLocal?: boolean;
}

export interface LocalSupplierRequest {
  supplierName: string;
  contactPerson?: string;
  phoneNo?: string;
  address?: string;
  gstin?: string;
}

/** L5 */
export interface StockItem {
  itemID: number;
  itemCode: string;
  itemName: string;
  itemClass: ItemClass;
  uomName: string;
  strength?: string | null;
  itemForm?: string | null;
}

/** L6 */
export interface ItemBatch {
  batchNo: string;
  expiryDate: string;
  availableQty: number;
  unitCost?: number;
  nearExpiry: boolean;
}

/** L7 */
export interface TransferDestination {
  id: number;
  name: string;
  storeID: number;
  storeName: string;
}

/** L8 */
export interface Camp {
  campID: number;
  campName: string;
}

/** SE1 */
export interface StockEntryRequest {
  /** Serviceline + State chosen on the screen (not yet in the backend doc). */
  providerServiceMapID: number | null;
  itemClass: ItemClass;
  referenceNo: string;
  entryDate: string;
  manufacturerID: number;
  supplierID: number;
  invoiceNo: string;
  invoiceDate: string;
  invoiceCost: number;
  poNo: string | null;
  items: {
    itemID: number;
    quantity: number;
    unitCost: number;
    batchNo: string | null;
    expiryDate: string | null;
  }[];
}

export interface StockEntrySaved {
  stockEntryID: number;
  stockEntryNo: string;
  totalLineAmount?: number;
  invoiceCostMismatch?: boolean;
}

/** TR1 */
export interface NewTransferInfo {
  transferNo: string;
  transferDate: string;
  fromStoreID: number;
  fromStoreName: string;
}

/** TR2 */
export interface TransferRequest {
  /** Serviceline + State chosen on the screen (not yet in the backend doc). */
  providerServiceMapID: number | null;
  referenceNo: string;
  itemClass: ItemClass;
  toStateID: number | null;
  toDistrictID: number | null;
  toBlockID: number | null;
  challanNo: string | null;
  indentID: number | null;
  remarks: string | null;
  items: {
    itemID: number;
    batchNo: string;
    quantity: number;
    indentItemID: number | null;
    remarks: string | null;
  }[];
}

export interface TransferSaved {
  transferID: number;
  transferNo: string;
  transferDate: string;
  toStoreID: number;
  toStoreName: string;
  status: string;
  indentID?: number;
  indentStatus?: string;
}

/** TR4 */
export interface ReceiptStore {
  storeID: number;
  storeName: string;
  stateName?: string | null;
  districtName?: string | null;
  blockName?: string | null;
}

export interface TransferReceipt {
  transferNo: string;
  transferDate: string;
  referenceNo: string;
  status: string;
  challanNo?: string | null;
  itemClass: ItemClass;
  remarks?: string | null;
  fromStore: ReceiptStore;
  toStore: ReceiptStore;
  items: {
    transferItemID: number;
    itemID: number;
    itemName: string;
    batchNo: string;
    expiryDate: string;
    quantity: number;
    unitPrice?: number;
  }[];
}

/** RC1 */
export interface PendingTransfer {
  transferID: number;
  transferNo: string;
  transferDate: string;
  fromStoreID: number;
  fromStoreName: string;
  status: string;
}

/** RC2 */
export interface TransferLine {
  transferItemID: number;
  itemID: number;
  itemName: string;
  batchNo: string;
  expiryDate: string;
  transferredQty: number;
  pendingQty: number;
  unitPrice?: number;
}

export interface TransferLines {
  transferID: number;
  transferNo: string;
  transferDate: string;
  receivingStoreName: string;
  receivedBy: string;
  items: TransferLine[];
}

/** RC3 */
export type DiscrepancyReason =
  | 'Short received'
  | 'Damaged in transit'
  | 'Expired'
  | 'Wrong item'
  | 'Other';

export interface ReceiptLineRequest {
  transferItemID: number;
  actualQty: number;
  damagedQty: number;
  reason: DiscrepancyReason | null;
  damageRemarks: string | null;
}

export interface ReceiptRequest {
  transferID: number;
  receiptDate: string;
  entryMethod: 'Manual' | 'Upload';
  documentID: number | null;
  items: ReceiptLineRequest[];
}

export interface ReceiptSaved {
  receiptID: number;
  receiptNo: string;
  transferStatus: string;
  discrepancyIDs: number[];
}

/** RC5 */
export interface ReceiptUpload {
  documentID: number;
  lines?: Partial<ReceiptLineRequest>[];
  errors?: { rowNo: number; message: string }[];
}

/** LP1 */
export interface UploadedDocument {
  documentID: number;
}

/** LP2 */
export interface LocalPurchaseRequest {
  itemClass: ItemClass;
  manufacturerID: number;
  supplierID: number;
  invoiceNo: string;
  invoiceDate: string;
  invoiceCost: number;
  invoiceDocumentID: number;
  items: {
    itemID: number;
    quantity: number;
    batchNo: string | null;
    expiryDate: string | null;
  }[];
}

export interface LocalPurchaseSaved {
  localPurchaseID: number;
  localPurchaseNo: string;
  approvalStatus: string;
  perItemCost: number;
}

/** LP3 */
export interface LocalPurchaseSummary {
  localPurchaseID: number;
  localPurchaseNo: string;
  purchasingStoreID: number;
  purchasingStoreName: string;
  approverStoreID: number;
  itemClass: ItemClass;
  manufacturerName: string;
  supplierName: string;
  invoiceNo: string;
  invoiceDate: string;
  invoiceDocumentID: number;
  approvalStatus: 'Pending' | 'Approved' | 'Rejected';
  invoiceCost?: number;
  perItemCost?: number;
  reason?: string | null;
  createdBy: string;
  createdDate: string;
  lineCount: number;
  totalQuantity: number;
}

/** LP4 */
export interface LocalPurchaseDetail extends LocalPurchaseSummary {
  items: {
    localPurchaseLineID: number;
    itemID: number;
    itemCode: string;
    itemName: string;
    quantity: number;
    batchNo: string | null;
    expiryDate: string | null;
    perItemCost?: number;
  }[];
  invoiceFile?: { documentID: number; fileName: string; downloadUrl?: string };
  approvalHistory?: {
    action: string;
    fromStatus: string;
    toStatus: string;
    by: string;
    date: string;
  }[];
}

/** IC1 */
export interface CampIssueRequest {
  campID: number;
  issueDate: string;
  personsScreened: number | null;
  testsDone: number | null;
  remarks: string | null;
  items: {
    itemID: number;
    batchNo: string;
    quantityIssued: number;
    returnedQty: number;
  }[];
}

export interface CampIssueSaved {
  campIssueID: number;
  campIssueNo: string;
  items: { itemID: number; batchNo: string; consumedQty: number }[];
}
