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
export type StockLevel = 'National' | 'State' | 'District' | 'Block / TU';

/** Dropdown options that the screen loads from the Stock Movement APIs. */
export const NEW_LOCAL_SUPPLIER = 'NEW_LOCAL_SUPPLIER';

export interface SelectOption {
  value: string | number;
  label: string;
}

export interface StockField {
  key: string;
  label: string;
  type?: 'date' | 'number' | 'select' | 'radio' | 'textarea' | 'file';
  options?: readonly string[];
  required?: boolean;
  readOnly?: boolean;
  price?: boolean;
  min?: number;
  accept?: string;
}

export const stockScreens = [
  {
    id: 'stock-entry',
    title: 'Stock Entry',
    section: 'Invoice Details',
    action: 'Save Stock Entry',
    levels: ['National'],
    approverLevels: [],
  },
  {
    id: 'transfer',
    title: 'Transfer',
    section: 'Transfer Details',
    action: 'Save Transfer',
    levels: ['National', 'State', 'District'],
    approverLevels: [],
  },
  {
    id: 'receipt',
    title: 'Receipt',
    section: 'Physical Stock Entry',
    action: 'Save Receipt',
    levels: ['State', 'District', 'Block / TU'],
    approverLevels: [],
  },
  {
    id: 'local-purchase',
    title: 'Local Purchase',
    section: 'Purchase Details',
    action: 'Submit for Approval',
    levels: ['District', 'Block / TU'],
    // BRD 3.6: State approves District purchases, District approves Block / TU.
    approverLevels: ['State', 'District'],
  },
  {
    id: 'issue-to-camp',
    title: 'Issue to Camp',
    section: 'Camp Issue Details',
    action: 'Save Camp Issue',
    levels: ['Block / TU'],
    approverLevels: [],
  },
] as const;

export type StockScreen = (typeof stockScreens)[number];

const select = (
  key: string,
  label: string,
  options: readonly string[] = [],
  required = true,
): StockField => ({ key, label, type: 'select', options, required });
const date = (key: string, label: string, required = true): StockField => ({
  key,
  label,
  type: 'date',
  required,
});
const text = (key: string, label: string, required = true): StockField => ({
  key,
  label,
  required,
});
const readOnly = (key: string, label: string): StockField => ({
  key,
  label,
  readOnly: true,
});

export const quantity = (key: string, label: string, min = 1): StockField => ({
  key,
  label,
  type: 'number',
  required: true,
  min,
});

const itemClass: StockField = {
  ...select('itemClass', 'Item Class', ['Consumables', 'Medicines']),
  type: 'radio',
};
const invoice = [
  select('manufacturer', 'Manufacturer'),
  select('supplier', 'Distributor / Supplier'),
  text('invoice', 'Invoice Number'),
  date('invoiceDate', 'Invoice Date'),
  { ...quantity('invoiceCost', 'Invoice Cost incl. GST', 0), price: true },
];
const remarks: StockField = {
  key: 'remarks',
  label: 'Remarks',
  type: 'textarea',
};

export const stockFields: Record<StockScreen['id'], readonly StockField[]> = {
  'stock-entry': [
    readOnly('store', 'Store'),
    itemClass,
    text('reference', 'Reference Number'),
    date('date', 'Entry Date'),
    ...invoice,
    text('po', 'Purchase Order No.', false),
  ],
  transfer: [
    readOnly('number', 'Transfer No.'),
    readOnly('date', 'Transfer Date'),
    text('reference', 'Reference Number'),
    readOnly('store', 'From Store'),
    select('state', 'Destination State'),
    select('district', 'Destination District', [], false),
    select('block', 'Destination Block / TU', [], false),
    readOnly('destination', 'Transfer To'),
    itemClass,
    // "Against Approved Indent" is added once the /indent/* endpoint for
    // approved indents of a destination store is confirmed by the backend.
    text('challan', 'Vehicle / Challan No.', false),
    remarks,
  ],
  receipt: [
    select('transfer', 'Transfer Reference'),
    readOnly('transferDate', 'Transfer Date'),
    date('date', 'Receipt Date'),
    readOnly('store', 'Receiving Store'),
    readOnly('receiver', 'Received By'),
    {
      ...select('method', 'Entry Method', [
        'Enter manually',
        'Upload document',
      ]),
      type: 'radio',
    },
    {
      key: 'upload',
      label: 'Receipt Document (.xlsx or PDF, up to 10 MB)',
      type: 'file',
      accept: '.xlsx,.pdf',
      required: true,
    },
  ],
  'local-purchase': [
    readOnly('store', 'Purchasing Store'),
    itemClass,
    // BRD 3.6: Invoice Cost is mandatory for District and Block / TU, so it is
    // not treated as a National-only price field on this screen (see BRD Q17).
    ...invoice.map((field) =>
      field.key === 'invoiceCost' ? { ...field, price: false } : field,
    ),
    text('localSupplier', 'Local Supplier Name'),
    readOnly('parent', 'Approver Store'),
    {
      key: 'invoiceCopy',
      label: 'Invoice Copy (PDF, JPG or PNG, up to 5 MB)',
      type: 'file',
      accept: '.pdf,.jpg,.jpeg,.png',
      required: true,
    },
  ],
  'issue-to-camp': [
    readOnly('store', 'Issuing Store'),
    select('camp', 'Camp'),
    date('date', 'Issue Date'),
    { ...quantity('screened', 'Persons Screened', 0), required: false },
    { ...quantity('tested', 'Tests Done', 0), required: false },
    remarks,
  ],
};
