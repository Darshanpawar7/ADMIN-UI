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
import { Component, Input, OnChanges } from '@angular/core';
import { formatDate, formatNumber } from '@angular/common';
import { NgForm } from '@angular/forms';
import {
  DateAdapter,
  MAT_DATE_LOCALE,
  NativeDateAdapter,
} from '@angular/material/core';
import { forkJoin, Observable } from 'rxjs';
import { ConfirmationDialogsService } from 'src/app/core/services/dialog/confirmation.service';
import { dataService } from 'src/app/core/services/dataService/data.service';
import { CommonServices } from 'src/app/core/services/inventory-services/commonServices';
import { StockMovementService } from 'src/app/core/services/inventory-services/stock-movement.service';
import {
  ApiLevel,
  ApiResponse,
  DiscrepancyReason,
  ItemBatch,
  ItemClass,
  LocalPurchaseDetail,
  LocalPurchaseSummary,
  ReceiptUpload,
  StockItem,
  StoreContext,
  TransferReceipt,
} from 'src/app/core/services/inventory-services/stock-movement.model';
import {
  NEW_LOCAL_SUPPLIER,
  quantity,
  SelectOption,
  StockField,
  stockFields,
  StockLevel,
  StockScreen,
} from './stock-movement.config';

type FieldValue = string | number | boolean | Date | null;
type FormValues = Record<string, FieldValue>;

const DEFAULT_ERROR = 'Something went wrong. Please try again.';
const RECEIPT_MANUAL = 'Enter manually';
const RECEIPT_UPLOAD = 'Upload document';
/** Country is India, as on the Zone and Van Master screens. */
const COUNTRY_ID_INDIA = 1;

const SERVICE_SELECTION_SCREENS: string[] = ['stock-entry', 'transfer'];

type LocationKey = 'state' | 'district' | 'block';
const LOCATION_LEVEL: Record<LocationKey, string> = {
  state: 'State',
  district: 'District',
  block: 'Block / TU',
};

@Component({
  selector: 'app-stock-movement',
  templateUrl: './stock-movement.component.html',
  styleUrls: ['./stock-movement.component.css'],
  // Show and pick dates as dd/mm/yyyy, the format used across AMRIT.
  // Scoped to this screen so other screens keep their current date format.
  providers: [
    { provide: MAT_DATE_LOCALE, useValue: 'en-GB' },
    {
      provide: DateAdapter,
      useClass: NativeDateAdapter,
      deps: [MAT_DATE_LOCALE],
    },
  ],
})
export class StockMovementComponent implements OnChanges {
  @Input() screen!: StockScreen;

  readonly today = this.startOfDay(new Date());
  readonly discrepancyReasons: DiscrepancyReason[] = [
    'Short received',
    'Damaged in transit',
    'Expired',
    'Wrong item',
    'Other',
  ];
  readonly approvalActions = ['Approve', 'Reject'];

  context: StoreContext | null = null;
  contextLoaded = false;
  contextLoading = false;
  /** Which mapping the loaded context is for: 'default' or a providerServiceMapID. */
  private contextScope: number | 'default' | null = null;

  /** Serviceline → State selection (Stock Entry), as on the other inventory screens. */
  serviceLines: any[] = [];
  states: any[] = [];
  serviceline: any = null;
  providerServiceMapID: number | null = null;
  level: StockLevel | null = null;
  values: FormValues = {};
  lines: FormValues[] = [];
  saving = false;
  fileInputVersion = 0;

  /** Cached dropdown options, keyed by field key (or "batch-<itemID>"). */
  options: Record<string, SelectOption[]> = {};
  private items: StockItem[] = [];
  private batches: Record<number, ItemBatch[]> = {};
  private files: Record<string, File | null> = {};
  private loadVersion = 0;

  /** Transfer receipt of the last saved transfer, for printing (TR4). */
  transferReceipt: TransferReceipt | null = null;
  myPurchases: LocalPurchaseSummary[] = [];
  pendingApprovals: LocalPurchaseSummary[] = [];
  approval: LocalPurchaseDetail | null = null;
  approvalForm: FormValues = {};

  constructor(
    private alertService: ConfirmationDialogsService,
    private stockService: StockMovementService,
    public commonservice: CommonServices,
    public commonDataService: dataService,
  ) {}

  ngOnChanges(): void {
    this.loadVersion++;
    this.transferReceipt = null;
    this.approval = null;
    if (this.needsServiceSelection) {
      // Stock Entry starts from Serviceline → State, so the store comes from that mapping.
      this.clearContext();
      this.serviceline = null;
      this.providerServiceMapID = null;
      this.states = [];
      this.loadServiceLines();
    } else if (this.contextLoaded && this.contextScope === 'default') {
      this.startScreen();
    } else {
      this.clearContext();
      this.loadContext(null);
    }
  }

  /**
   * Screens where the user first chooses a Serviceline and a State. Stock is
   * kept per serviceline (e.g. MMU, StopTB), so the store and its stock come
   * from that mapping.
   */
  get needsServiceSelection(): boolean {
    return SERVICE_SELECTION_SCREENS.includes(this.screen.id);
  }

  // ---- Serviceline and State (same APIs as Manufacturer / Supplier Master) ----

  private loadServiceLines(): void {
    this.commonservice
      .getServiceLines(this.commonDataService.uid)
      .subscribe((response: any) => {
        if (response && response.data) {
          this.serviceLines = response.data;
        }
      });
  }

  selectServiceline(serviceline: any): void {
    this.confirmSelectionChange(() => {
      this.serviceline = serviceline;
      this.providerServiceMapID = null;
      this.states = [];
      this.clearContext();
      if (!serviceline) return;
      this.commonservice
        .getStatesOnServices(
          this.commonDataService.uid,
          serviceline.serviceID,
          false,
        )
        .subscribe((response: any) => {
          if (response && response.data) {
            this.states = response.data;
          }
        });
    });
  }

  selectState(providerServiceMapID: number | null): void {
    this.confirmSelectionChange(() => {
      this.providerServiceMapID = providerServiceMapID;
      this.clearContext();
      if (providerServiceMapID) this.loadContext(providerServiceMapID);
    });
  }

  /** The State chosen with the Serviceline (has stateID and stateName). */
  get selectedState(): any {
    return this.states.find(
      (state) => state.providerServiceMapID === this.providerServiceMapID,
    );
  }

  get stateName(): string {
    return this.selectedState?.stateName ?? '';
  }

  /** Changing Serviceline or State clears the form, so ask first if data was entered. */
  private confirmSelectionChange(change: () => void): void {
    const entered =
      !!this.context &&
      (['reference', 'invoice', 'invoiceCost'].some(
        (key) => !!this.values[key],
      ) ||
        this.lines.some((line) => !!line['item']));
    if (!entered) {
      change();
      return;
    }
    this.alertService
      .confirm(
        'Confirm',
        'Changing the serviceline or state clears the entered data. Do you want to continue?',
      )
      .subscribe((confirmed) => {
        if (confirmed) {
          change();
        } else {
          // Put the dropdowns back to the current selection.
          const serviceline = this.serviceline;
          const providerServiceMapID = this.providerServiceMapID;
          this.serviceline = null;
          this.providerServiceMapID = null;
          setTimeout(() => {
            this.serviceline = serviceline;
            this.providerServiceMapID = providerServiceMapID;
          });
        }
      });
  }

  // ---- User and store context (L1) ----

  private clearContext(): void {
    this.loadVersion++;
    this.context = null;
    this.level = null;
    this.contextLoaded = false;
    this.contextScope = null;
    this.stockService.setUsrMappingID(null);
  }

  private loadContext(providerServiceMapID: number | null): void {
    this.contextLoading = true;
    this.call(
      this.stockService.getUserStoreContext(providerServiceMapID),
      (context) => {
        this.context = context;
        this.level = this.toStockLevel(context.level);
        this.stockService.setUsrMappingID(context.usrMappingID ?? null);
        this.contextScope = providerServiceMapID ?? 'default';
        this.contextLoaded = true;
        this.startScreen();
      },
      () => {
        this.contextLoading = false;
        this.contextLoaded = true;
      },
    );
  }

  get canViewPrice(): boolean {
    return !!this.context?.canViewPrice;
  }

  /** The user's level may enter this screen's transaction. */
  get canEnter(): boolean {
    return (
      !!this.context?.storeID &&
      !!this.level &&
      (this.screen.levels as readonly StockLevel[]).includes(this.level)
    );
  }

  /** The user's level approves this screen's transactions (Local Purchase). */
  get canApprove(): boolean {
    return (
      !!this.context?.storeID &&
      !!this.level &&
      (this.screen.approverLevels as readonly StockLevel[]).includes(this.level)
    );
  }

  get blockedMessage(): string {
    if (!this.contextLoaded) return '';
    if (!this.context) {
      return 'Your Inventory store could not be loaded. Please try again.';
    }
    if (!this.context.storeID) {
      return 'Your user is not mapped to an Inventory store. Ask your admin to add a Work Location Mapping.';
    }
    if (!this.canEnter && !this.canApprove) {
      const levels = this.screen.levels.join(', ');
      return `${this.screen.title} is done by ${levels} store users. Your store is at ${this.level} level.`;
    }
    return '';
  }

  private startScreen(): void {
    this.reset();
    if (this.blockedMessage) return;
    switch (this.screen.id) {
      case 'stock-entry':
        this.loadInvoiceLookups(false);
        this.loadItems();
        break;
      case 'transfer':
        this.loadTransferInfo();
        this.loadFirstDestinations();
        this.loadItems();
        break;
      case 'receipt':
        this.loadPendingTransfers();
        break;
      case 'local-purchase':
        if (this.canEnter) {
          this.loadInvoiceLookups(true);
          this.loadItems();
          this.loadMyPurchases();
        }
        if (this.canApprove) this.loadPendingApprovals();
        break;
      case 'issue-to-camp':
        this.loadCamps();
        this.loadItems();
        break;
    }
  }

  // ---- Form state ----

  confirmReset(form: NgForm): void {
    this.alertService
      .confirm(
        'Confirm',
        'Do you really want to reset? Any unsaved data would be lost',
      )
      .subscribe((response) => {
        if (response) {
          form.resetForm();
          // resetForm clears the model on the next tick; restore defaults after it.
          setTimeout(() => this.startScreen());
        }
      });
  }

  reset(): void {
    this.values = {
      date: this.today,
      store: this.context?.storeName ?? '',
      parent: this.context?.parentStoreName ?? '',
      itemClass: 'Consumables',
      method: RECEIPT_MANUAL,
      screened: 0,
      tested: 0,
    };
    this.lines = this.screen.id === 'receipt' ? [] : [{}];
    this.files = {};
    this.fileInputVersion++;
    for (const field of stockFields[this.screen.id]) {
      if (field.options?.length) {
        this.options[field.key] = this.toOptions(field.options);
      }
    }
  }

  get fields(): readonly StockField[] {
    return stockFields[this.screen.id]
      .filter((field) => {
        switch (field.key) {
          case 'method':
            return this.level === 'State';
          case 'upload':
            return (
              this.level === 'State' && this.values['method'] === RECEIPT_UPLOAD
            );
          case 'transferDate':
            return !!this.values['transfer'];
          case 'localSupplier':
            return this.values['supplier'] === NEW_LOCAL_SUPPLIER;
          case 'state':
            // With a Serviceline → State selection, that state is the destination state.
            return this.level === 'National' && !this.needsServiceSelection;
          case 'district':
            return this.level === 'State' || !!this.values['state'];
          case 'block':
            return (
              this.level === 'District' ||
              (this.level === 'National' && !!this.values['district'])
            );
          case 'destination':
            return !!this.values['destination'];
          default:
            return !field.price || this.canViewPrice;
        }
      })
      .map((field) => ({
        ...field,
        required:
          field.required ||
          (field.key === 'district' && this.level === 'State') ||
          (field.key === 'block' && this.level === 'District'),
      }));
  }

  /** Read-only header values, shown in the info strip instead of inputs. */
  get infoFields(): readonly StockField[] {
    return this.fields.filter((field) => field.readOnly);
  }

  get inputFields(): readonly StockField[] {
    return this.fields.filter((field) => !field.readOnly);
  }

  get lineInfoFields(): StockField[] {
    return this.lineFields.filter((field) => field.readOnly);
  }

  get lineInputFields(): StockField[] {
    return this.lineFields.filter((field) => !field.readOnly);
  }

  trackField(_index: number, field: StockField): string {
    return field.key;
  }

  /** Item and batch dropdowns get a wider column for their longer labels. */
  lineColumn(field: StockField): string {
    return field.type === 'select'
      ? 'col-xs-12 col-sm-6 col-md-4 col-lg-3'
      : 'col-xs-12 col-sm-6 col-md-4 col-lg-2';
  }

  trackOption(_index: number, option: SelectOption): string | number {
    return option.value;
  }

  get lineFields(): StockField[] {
    const medicines = this.values['itemClass'] === 'Medicines';
    const item: StockField = {
      key: 'item',
      label: 'Item',
      type: 'select',
      required: true,
    };
    const batch: StockField = {
      key: 'batch',
      label: 'Batch No.',
      required: medicines,
    };
    const batchSelect: StockField = {
      ...batch,
      type: 'select',
      required: true,
    };
    const expiry: StockField = {
      key: 'expiry',
      label: 'Expiry Date',
      type: 'date',
      required: medicines,
    };
    const price = quantity('cost', 'Unit Cost', 0);
    const stock: StockField = {
      key: 'stock',
      label: 'Available Quantity',
      readOnly: true,
    };
    switch (this.screen.id) {
      case 'stock-entry':
        return [item, quantity('qty', 'Quantity'), price, batch, expiry];
      case 'transfer':
        return [
          item,
          batchSelect,
          quantity('qty', 'Transfer Quantity'),
          stock,
          { ...expiry, readOnly: true, required: false },
          ...(this.canViewPrice
            ? [{ ...price, readOnly: true, required: false }]
            : []),
        ];
      case 'local-purchase':
        return [
          item,
          quantity('qty', 'Quantity'),
          { key: 'perItemCost', label: 'Per Item Cost', readOnly: true },
          batch,
          expiry,
        ];
      case 'issue-to-camp':
        return [
          item,
          batchSelect,
          quantity('qty', 'Quantity Issued'),
          { ...quantity('returned', 'Returned Quantity', 0), required: false },
          stock,
        ];
      case 'receipt':
        return [];
    }
  }

  optionsFor(field: StockField, row: FormValues): SelectOption[] {
    if (field.key === 'batch') {
      return this.options['batch-' + row['item']] ?? [];
    }
    return this.options[field.key] ?? [];
  }

  setValue(key: string, value: FieldValue): void {
    this.values[key] = value;
    switch (key) {
      case 'itemClass':
        this.lines = [{}];
        this.loadItems();
        break;
      case 'state':
        this.values['district'] = null;
        this.values['block'] = null;
        this.options['district'] = [];
        this.options['block'] = [];
        if (value) this.loadDistricts(Number(value));
        break;
      case 'district':
        this.values['block'] = null;
        this.options['block'] = [];
        if (value && this.level === 'National') {
          this.loadBlocks(Number(value));
        }
        break;
      case 'supplier':
        if (value !== NEW_LOCAL_SUPPLIER) this.values['localSupplier'] = null;
        break;
      case 'transfer':
        this.loadTransferLines(value ? Number(value) : null);
        break;
      case 'method':
        this.clearFile('upload');
        break;
    }
    if (['state', 'district', 'block'].includes(key)) this.updateDestination();
  }

  changeSelection(
    row: FormValues,
    key: string,
    value: string | number | null,
  ): void {
    if (row === this.values) {
      this.setValue(key, value);
    } else if (key === 'item') {
      this.selectItem(row, value === null ? null : Number(value));
    } else if (key === 'batch') {
      this.selectBatch(row, value === null ? null : String(value));
    } else {
      row[key] = value;
    }
  }

  selectItem(line: FormValues, itemID: number | null): void {
    line['item'] = itemID;
    line['batch'] = null;
    line['expiry'] = null;
    line['stock'] = null;
    line['cost'] = null;
    line['nearExpiry'] = false;
    if (
      itemID &&
      (this.screen.id === 'transfer' || this.screen.id === 'issue-to-camp')
    ) {
      this.loadBatches(itemID);
    }
  }

  selectBatch(line: FormValues, batchNo: string | null): void {
    line['batch'] = batchNo;
    const batch = (this.batches[Number(line['item'])] ?? []).find(
      (candidate) => candidate.batchNo === batchNo,
    );
    line['expiry'] = batch ? this.fromApiDate(batch.expiryDate) : null;
    line['stock'] = batch ? batch.availableQty : null;
    line['cost'] = batch?.unitCost ?? null;
    line['nearExpiry'] = !!batch?.nearExpiry;
  }

  addLine(): void {
    this.lines.push({});
  }

  removeLine(index: number): void {
    this.lines.splice(index, 1);
  }

  // ---- Lookups (L2–L8, TR1, RC1, RC2) ----

  private loadInvoiceLookups(includeLocal: boolean): void {
    this.call(
      this.stockService.getManufacturers(this.selectedProviderServiceMapID),
      (manufacturers) =>
        (this.options['manufacturer'] = manufacturers.map((m) => ({
          value: m.manufacturerID,
          label: m.manufacturerName,
        }))),
    );
    this.call(
      this.stockService.getSuppliers(
        includeLocal,
        this.selectedProviderServiceMapID,
      ),
      (suppliers) => {
        const options: SelectOption[] = suppliers.map((s) => ({
          value: s.supplierID,
          label: s.isLocal ? `${s.supplierName} (local)` : s.supplierName,
        }));
        this.options['supplier'] = includeLocal
          ? [
              ...options,
              { value: NEW_LOCAL_SUPPLIER, label: 'Add local supplier' },
            ]
          : options;
      },
    );
  }

  /** The chosen Serviceline + State, else the one of the user's store. */
  private get selectedProviderServiceMapID(): number | null {
    return (
      this.providerServiceMapID ?? this.context?.providerServiceMapID ?? null
    );
  }

  /** L5. Issue to Camp has no item class, so it lists both classes. */
  private loadItems(): void {
    const onlyInStock =
      this.screen.id === 'transfer' || this.screen.id === 'issue-to-camp';
    const classes: ItemClass[] =
      this.screen.id === 'issue-to-camp'
        ? ['Consumables', 'Medicines']
        : [this.values['itemClass'] as ItemClass];
    this.options['item'] = [];
    const version = this.loadVersion;
    forkJoin(
      classes.map((itemClass) =>
        this.stockService.getItemsByClass(itemClass, onlyInStock),
      ),
    ).subscribe(
      (responses) => {
        if (version !== this.loadVersion) return;
        const failed = responses.find((r) => r?.statusCode !== 200);
        if (failed) {
          this.alertService.alert(
            failed?.errorMessage || DEFAULT_ERROR,
            'error',
          );
          return;
        }
        this.items = responses.flatMap((r) => r.data);
        this.options['item'] = this.items.map((item) => ({
          value: item.itemID,
          label: [item.itemName, item.strength, item.uomName]
            .filter((part) => !!part)
            .join(' · '),
        }));
      },
      () => undefined,
    );
  }

  private loadBatches(itemID: number): void {
    if (this.batches[itemID]) return;
    this.call(this.stockService.getItemBatches(itemID), (batches) => {
      this.batches[itemID] = batches;
      this.options['batch-' + itemID] = batches.map((batch) => ({
        value: batch.batchNo,
        label: `${batch.batchNo} · Exp ${this.formatApiDate(batch.expiryDate)} · Avl ${batch.availableQty}`,
      }));
    });
  }

  private loadTransferInfo(): void {
    this.call(this.stockService.getNewTransferInfo(), (info) => {
      this.values['number'] = info.transferNo;
      this.values['date'] = this.fromApiDate(info.transferDate);
      this.values['store'] = info.fromStoreName;
    });
  }

  /**
   * Destination dropdowns come from the location master: State → District
   * (by stateID) → Block / TU (by districtID). National may stop at any of
   * the three; State picks one of its districts; District one of its blocks.
   */
  private loadFirstDestinations(): void {
    const stateID: number | null =
      this.selectedState?.stateID ?? this.context?.stateID ?? null;
    if (this.level === 'National' && this.needsServiceSelection) {
      // The State chosen at the top is the destination state; National may
      // stop there or pick one of its districts and blocks / TUs.
      if (stateID) {
        this.options['state'] = [{ value: stateID, label: this.stateName }];
        this.values['state'] = stateID;
        this.loadDistricts(stateID);
        this.updateDestination();
      }
    } else if (this.level === 'National') {
      this.loadLocations(
        'state',
        this.stockService.getStatesByCountry(COUNTRY_ID_INDIA),
        'stateID',
        'stateName',
      );
    }
    if (this.level === 'State' && stateID) {
      this.loadDistricts(stateID);
    }
    if (this.level === 'District' && this.context?.districtID) {
      this.loadBlocks(this.context.districtID);
    }
  }

  private loadDistricts(stateID: number): void {
    this.loadLocations(
      'district',
      this.stockService.getDistricts(stateID),
      'districtID',
      'districtName',
    );
  }

  private loadBlocks(districtID: number): void {
    this.loadLocations(
      'block',
      this.stockService.getBlocks(districtID),
      'blockID',
      'blockName',
    );
  }

  private loadLocations(
    key: LocationKey,
    request: Observable<any>,
    idField: string,
    nameField: string,
  ): void {
    const version = this.loadVersion;
    request.subscribe(
      (response: any) => {
        if (version !== this.loadVersion) return;
        // The location APIs answer with { data: [...] } or with the list itself.
        const list: any[] = Array.isArray(response)
          ? response
          : Array.isArray(response?.data)
            ? response.data
            : [];
        // Blocks may come as blockID / blockName or districtBlockID / districtBlockName.
        const block = key === 'block';
        this.options[key] = list
          .map((item) => ({
            value:
              item[idField] ?? (block ? item['districtBlockID'] : undefined),
            label:
              item[nameField] ??
              (block ? item['districtBlockName'] : undefined),
          }))
          .filter(
            (option) => option.value !== null && option.value !== undefined,
          );
      },
      () => undefined,
    );
  }

  /** The deepest location chosen is where the stock goes. */
  private updateDestination(): void {
    const key = (['block', 'district', 'state'] as LocationKey[]).find(
      (k) => !!this.values[k],
    );
    const option = key
      ? (this.options[key] ?? []).find(
          (candidate) => candidate.value === this.values[key],
        )
      : undefined;
    this.values['destination'] =
      key && option ? `${option.label} (${LOCATION_LEVEL[key]})` : null;
  }

  private loadCamps(): void {
    this.call(
      this.stockService.getCamps(),
      (camps) =>
        (this.options['camp'] = camps.map((camp) => ({
          value: camp.campID,
          label: camp.campName,
        }))),
    );
  }

  private loadPendingTransfers(): void {
    this.call(
      this.stockService.getPendingTransfers(),
      (transfers) =>
        (this.options['transfer'] = transfers.map((t) => ({
          value: t.transferID,
          label: `${t.transferNo} · from ${t.fromStoreName}`,
        }))),
    );
  }

  private loadTransferLines(transferID: number | null): void {
    this.lines = [];
    this.values['transferDate'] = null;
    this.values['receiver'] = null;
    this.clearFile('upload');
    if (!transferID) return;
    this.call(this.stockService.getTransferLines(transferID), (transfer) => {
      this.values['transferDate'] = this.fromApiDate(transfer.transferDate);
      this.values['store'] = transfer.receivingStoreName;
      this.values['receiver'] = transfer.receivedBy;
      // A line already received has pendingQty 0 and cannot be sent again.
      this.lines = transfer.items
        .filter((line) => line.pendingQty > 0)
        .map((line) => ({
          transferItemID: line.transferItemID,
          item: line.itemName,
          batch: line.batchNo,
          expiry: this.fromApiDate(line.expiryDate),
          qty: line.transferredQty,
          actual: line.transferredQty,
          damaged: 0,
          reason: null,
          damageRemarks: null,
        }));
      if (!this.lines.length) {
        this.alertService.alert(
          'All items of this transfer are already received.',
          'info',
        );
      }
    });
  }

  // ---- Files (LP1, RC4, RC5, document download) ----

  selectFile(input: HTMLInputElement, field: StockField): void {
    const file = input.files?.[0] ?? null;
    const receipt = field.key === 'upload';
    const limit = receipt ? 10 : 5;
    const validType =
      !!file &&
      (receipt
        ? /\.(xlsx|pdf)$/i.test(file.name)
        : /\.(pdf|jpe?g|png)$/i.test(file.name));
    this.clearFile(field.key);
    if (!file) return;
    if (!validType || file.size > limit * 1024 * 1024) {
      input.value = '';
      this.alertService.alert(
        receipt
          ? 'Choose an .xlsx or PDF file of up to 10 MB.'
          : 'Choose a PDF, JPG or PNG file of up to 5 MB.',
        'error',
      );
      return;
    }
    if (receipt && !this.values['transfer']) {
      input.value = '';
      this.alertService.alert('Select a transfer reference first.', 'error');
      return;
    }
    this.files[field.key] = file;
    this.values[field.key] = file.name;
    if (receipt) {
      this.call(
        this.stockService.uploadReceiptDocument(
          Number(this.values['transfer']),
          file,
        ),
        (upload) => this.applyReceiptUpload(upload),
        undefined,
        () => this.clearFile(field.key),
      );
    } else {
      this.call(
        this.stockService.uploadLocalPurchaseInvoice(file),
        (document) => (this.values['invoiceDocumentID'] = document.documentID),
        undefined,
        () => this.clearFile(field.key),
      );
    }
  }

  private clearFile(key: string): void {
    this.files[key] = null;
    this.values[key] = null;
    if (key === 'upload') this.values['documentID'] = null;
    if (key === 'invoiceCopy') this.values['invoiceDocumentID'] = null;
  }

  /** RC5: .xlsx rows fill the lines for review; a PDF is kept as proof only. */
  private applyReceiptUpload(upload: ReceiptUpload): void {
    this.values['documentID'] = upload.documentID;
    for (const row of upload.lines ?? []) {
      const line = this.lines.find(
        (candidate) => candidate['transferItemID'] === row.transferItemID,
      );
      if (!line) continue;
      line['actual'] = row.actualQty ?? line['actual'];
      line['damaged'] = row.damagedQty ?? 0;
      line['reason'] = row.reason ?? null;
      line['damageRemarks'] = row.damageRemarks ?? null;
    }
    const errors = upload.errors ?? [];
    if (errors.length) {
      const shown = errors
        .slice(0, 5)
        .map((error) => `Row ${error.rowNo}: ${error.message}`)
        .join('\n');
      const more = errors.length > 5 ? `\n…and ${errors.length - 5} more.` : '';
      this.alertService.alert(
        `Some rows could not be read. Check the lines below.\n${shown}${more}`,
        'error',
      );
    }
  }

  downloadReceiptTemplate(): void {
    const transferID = Number(this.values['transfer']);
    this.stockService.downloadReceiptTemplate(transferID).subscribe(
      (blob) => this.saveBlob(blob, `Receipt_Template_${transferID}.xlsx`),
      () => undefined,
    );
  }

  downloadInvoice(purchase: LocalPurchaseDetail): void {
    const documentID =
      purchase.invoiceFile?.documentID ?? purchase.invoiceDocumentID;
    this.stockService.downloadDocument(documentID).subscribe(
      (blob) =>
        this.saveBlob(
          blob,
          purchase.invoiceFile?.fileName ||
            `Invoice_${purchase.localPurchaseNo}`,
        ),
      () => undefined,
    );
  }

  /** Saves a downloaded file, or shows the error when the API sent a JSON envelope. */
  private saveBlob(blob: Blob, fileName: string): void {
    if (blob.type.includes('json')) {
      blob.text().then((text) => {
        let message = DEFAULT_ERROR;
        try {
          message = JSON.parse(text).errorMessage || message;
        } catch {
          // Not a JSON envelope; keep the default message.
        }
        this.alertService.alert(message, 'error');
      });
      return;
    }
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.click();
    URL.revokeObjectURL(url);
  }

  get missingRequiredFile(): boolean {
    return this.fields.some((field) => {
      if (field.type !== 'file' || !field.required) return false;
      const documentKey =
        field.key === 'upload' ? 'documentID' : 'invoiceDocumentID';
      return !this.values[documentKey];
    });
  }

  // ---- Save ----

  submit(form: NgForm): void {
    if (form.invalid || this.missingRequiredFile || !this.lines.length) {
      form.control.markAllAsTouched();
      this.alertService.alert('Please fill all mandatory fields.', 'error');
      return;
    }
    const error = this.lineError();
    if (error) {
      this.alertService.alert(error, 'error');
      return;
    }
    this.alertService
      .confirm('Confirm', `Do you want to ${this.screen.action.toLowerCase()}?`)
      .subscribe((confirmed) => {
        if (!confirmed) return;
        switch (this.screen.id) {
          case 'stock-entry':
            return this.saveStockEntry(form);
          case 'transfer':
            return this.saveTransfer(form);
          case 'receipt':
            return this.saveReceipt(form);
          case 'local-purchase':
            return this.saveLocalPurchase(form);
          case 'issue-to-camp':
            return this.saveCampIssue(form);
        }
      });
  }

  private saveStockEntry(form: NgForm): void {
    const v = this.values;
    this.save(
      this.stockService.saveStockEntry({
        providerServiceMapID: this.providerServiceMapID,
        itemClass: v['itemClass'] as ItemClass,
        referenceNo: this.text(v['reference']) as string,
        entryDate: this.toApiDate(v['date']) as string,
        manufacturerID: Number(v['manufacturer']),
        supplierID: Number(v['supplier']),
        invoiceNo: this.text(v['invoice']) as string,
        invoiceDate: this.toApiDate(v['invoiceDate']) as string,
        invoiceCost: Number(v['invoiceCost']),
        poNo: this.text(v['po']),
        items: this.lines.map((line) => ({
          itemID: Number(line['item']),
          quantity: Number(line['qty']),
          unitCost: Number(line['cost']),
          batchNo: this.text(line['batch']),
          expiryDate: this.toApiDate(line['expiry']),
        })),
      }),
      form,
      (saved) =>
        `Stock entry ${saved.stockEntryNo} saved.` +
        (saved.invoiceCostMismatch
          ? ' Note: the invoice cost differs from the item total.'
          : ''),
    );
  }

  private saveTransfer(form: NgForm): void {
    const v = this.values;
    const id = (key: string) => (v[key] ? Number(v[key]) : null);
    this.save(
      this.stockService.saveTransfer({
        providerServiceMapID: this.providerServiceMapID,
        referenceNo: this.text(v['reference']) as string,
        itemClass: v['itemClass'] as ItemClass,
        // State sends only a district; District sends only a block / TU.
        toStateID: this.level === 'National' ? id('state') : null,
        toDistrictID: this.level === 'District' ? null : id('district'),
        toBlockID: id('block'),
        challanNo: this.text(v['challan']),
        indentID: null,
        remarks: this.text(v['remarks']),
        items: this.lines.map((line) => ({
          itemID: Number(line['item']),
          batchNo: String(line['batch']),
          quantity: Number(line['qty']),
          indentItemID: null,
          remarks: null,
        })),
      }),
      form,
      (saved) => {
        this.loadTransferReceipt(saved.transferID);
        return `Transfer ${saved.transferNo} saved and sent to ${saved.toStoreName}. Print the transfer receipt below.`;
      },
    );
  }

  private loadTransferReceipt(transferID: number): void {
    this.call(
      this.stockService.getTransferReceipt(transferID),
      (receipt) => (this.transferReceipt = receipt),
    );
  }

  private saveReceipt(form: NgForm): void {
    const v = this.values;
    const upload = this.level === 'State' && v['method'] === RECEIPT_UPLOAD;
    this.save(
      this.stockService.saveReceipt({
        transferID: Number(v['transfer']),
        receiptDate: this.toApiDate(v['date']) as string,
        entryMethod: upload ? 'Upload' : 'Manual',
        documentID: upload ? Number(v['documentID']) : null,
        items: this.lines.map((line) => ({
          transferItemID: Number(line['transferItemID']),
          actualQty: Number(line['actual'] ?? 0),
          damagedQty: Number(line['damaged'] ?? 0),
          reason: this.needsReason(line)
            ? (line['reason'] as DiscrepancyReason)
            : null,
          damageRemarks: this.hasDamage(line)
            ? this.text(line['damageRemarks'])
            : null,
        })),
      }),
      form,
      (saved) =>
        `Receipt ${saved.receiptNo} saved. Transfer is now ${saved.transferStatus}.` +
        (saved.discrepancyIDs?.length
          ? ` ${saved.discrepancyIDs.length} discrepancy record(s) sent to the sender.`
          : ''),
    );
  }

  private saveLocalPurchase(form: NgForm): void {
    if (this.values['supplier'] === NEW_LOCAL_SUPPLIER) {
      // L4 first; on success the new supplier is selected, so a failed
      // purchase save can be retried without adding the supplier twice.
      this.saving = true;
      this.call(
        this.stockService.saveLocalSupplier({
          supplierName: this.text(this.values['localSupplier']) as string,
        }),
        (supplier) => {
          const options = this.options['supplier'] ?? [];
          this.options['supplier'] = [
            ...options.slice(0, -1),
            {
              value: supplier.supplierID,
              label: `${supplier.supplierName} (local)`,
            },
            ...options.slice(-1),
          ];
          this.values['supplier'] = supplier.supplierID;
          this.values['localSupplier'] = null;
          this.saveLocalPurchase(form);
        },
        () => (this.saving = false),
      );
      return;
    }
    const v = this.values;
    this.save(
      this.stockService.saveLocalPurchase({
        itemClass: v['itemClass'] as ItemClass,
        manufacturerID: Number(v['manufacturer']),
        supplierID: Number(v['supplier']),
        invoiceNo: this.text(v['invoice']) as string,
        invoiceDate: this.toApiDate(v['invoiceDate']) as string,
        invoiceCost: Number(v['invoiceCost']),
        invoiceDocumentID: Number(v['invoiceDocumentID']),
        items: this.lines.map((line) => ({
          itemID: Number(line['item']),
          quantity: Number(line['qty']),
          batchNo: this.text(line['batch']),
          expiryDate: this.toApiDate(line['expiry']),
        })),
      }),
      form,
      (saved) => {
        this.loadMyPurchases();
        return `Local purchase ${saved.localPurchaseNo} sent to ${this.values['parent'] || 'the level above'} for approval. Per item cost ${this.formatAmount(saved.perItemCost)}.`;
      },
    );
  }

  private saveCampIssue(form: NgForm): void {
    const v = this.values;
    this.save(
      this.stockService.saveCampIssue({
        campID: Number(v['camp']),
        issueDate: this.toApiDate(v['date']) as string,
        personsScreened: this.number(v['screened']),
        testsDone: this.number(v['tested']),
        remarks: this.text(v['remarks']),
        items: this.lines.map((line) => ({
          itemID: Number(line['item']),
          batchNo: String(line['batch']),
          quantityIssued: Number(line['qty']),
          returnedQty: Number(line['returned'] ?? 0),
        })),
      }),
      form,
      (saved) => `Camp issue ${saved.campIssueNo} saved.`,
    );
  }

  /** Runs a save; on success shows the message, clears the form and reloads stock. */
  private save<T>(
    request: Observable<ApiResponse<T>>,
    form: NgForm,
    message: (saved: T) => string,
  ): void {
    this.saving = true;
    this.call(
      request,
      (saved) => {
        this.alertService.alert(message(saved), 'success');
        form.resetForm();
        // Stock changed, so cached batches are stale.
        this.batches = {};
        // resetForm clears the model on the next tick; reload the screen after it.
        // The transfer receipt (if any) stays on screen for printing.
        setTimeout(() => this.startScreen());
      },
      () => (this.saving = false),
    );
  }

  // ---- Local purchase lists and approval (LP3–LP5) ----

  private loadMyPurchases(): void {
    this.call(
      this.stockService.getLocalPurchaseList('Mine', {
        pageNo: 1,
        pageSize: 10,
      }),
      (list) => (this.myPurchases = list.items),
    );
  }

  private loadPendingApprovals(): void {
    this.call(
      this.stockService.getLocalPurchaseList('ForApproval', {
        status: 'Pending',
        pageNo: 1,
        pageSize: 50,
      }),
      (list) => (this.pendingApprovals = list.items),
    );
  }

  openApproval(purchase: LocalPurchaseSummary): void {
    this.approvalForm = {};
    this.call(
      this.stockService.getLocalPurchaseByID(purchase.localPurchaseID),
      (detail) => (this.approval = detail),
    );
  }

  closeApproval(): void {
    this.approval = null;
  }

  submitApproval(form: NgForm): void {
    const approval = this.approval;
    if (!approval || form.invalid) return;
    const action = this.approvalForm['action'] as 'Approve' | 'Reject';
    this.alertService
      .confirm(
        'Confirm',
        `Do you want to ${action.toLowerCase()} local purchase ${approval.localPurchaseNo}?`,
      )
      .subscribe((confirmed) => {
        if (!confirmed) return;
        this.saving = true;
        this.call(
          this.stockService.approveLocalPurchase(
            approval.localPurchaseID,
            action,
            action === 'Reject' ? this.text(this.approvalForm['reason']) : null,
          ),
          (result) => {
            this.alertService.alert(
              `Local purchase ${approval.localPurchaseNo} ${result.approvalStatus.toLowerCase()}.`,
              'success',
            );
            this.approval = null;
            this.loadPendingApprovals();
          },
          () => (this.saving = false),
        );
      });
  }

  // ---- Display helpers ----

  minDate(key: string): Date | null {
    if (key === 'expiry') return this.addDays(this.today, 1);
    if (this.screen.id === 'receipt' && key === 'date') {
      // BRD 3.5: receipt date is not before the transfer date.
      const transferDate = this.values['transferDate'];
      return transferDate instanceof Date ? transferDate : null;
    }
    return null;
  }

  maxDate(key: string): Date | null {
    return key === 'expiry' ? null : this.today;
  }

  preventTyping(event: KeyboardEvent): void {
    if (event.key !== 'Tab') event.preventDefault();
  }

  displayValue(row: FormValues, key: string): string {
    if (key === 'perItemCost') return this.perItemCost;
    const value = row[key];
    if (
      key === 'cost' &&
      value !== null &&
      value !== undefined &&
      value !== ''
    ) {
      return this.formatAmount(Number(value));
    }
    if (value instanceof Date) return formatDate(value, 'dd/MM/yyyy', 'en-US');
    return value === null || value === undefined ? '' : String(value);
  }

  /** Per Item Cost = Invoice Cost ÷ total quantity of all lines (as the API stores it). */
  get perItemCost(): string {
    const totalQuantity = this.lines.reduce(
      (total, line) => total + Number(line['qty'] ?? 0),
      0,
    );
    const invoiceCost = this.values['invoiceCost'];
    return totalQuantity > 0 &&
      invoiceCost !== null &&
      invoiceCost !== undefined &&
      invoiceCost !== ''
      ? this.formatAmount(Number(invoiceCost) / totalQuantity)
      : '';
  }

  formatAmount(amount: number | null | undefined): string {
    return amount === null || amount === undefined
      ? '–'
      : '₹ ' + formatNumber(amount, 'en-US', '1.2-2');
  }

  formatApiDate(value: string | null | undefined): string {
    const date = this.fromApiDate(value);
    return date ? formatDate(date, 'dd/MM/yyyy', 'en-US') : '';
  }

  storeLocation(store: TransferReceipt['toStore']): string {
    return [store.blockName, store.districtName, store.stateName]
      .filter((part) => !!part)
      .join(', ');
  }

  isNearExpiry(line: FormValues): boolean {
    return this.screen.id === 'transfer' && line['nearExpiry'] === true;
  }

  needsReason(line: FormValues): boolean {
    return Number(line['actual']) < Number(line['qty']);
  }

  hasDamage(line: FormValues): boolean {
    return Number(line['damaged']) > 0;
  }

  transferredQty(line: FormValues): number {
    return Number(line['qty'] ?? 0);
  }

  lineAmount(line: FormValues): number {
    return Number(line['qty'] ?? 0) * Number(line['cost'] ?? 0);
  }

  get lineTotal(): number {
    return this.lines.reduce((total, line) => total + this.lineAmount(line), 0);
  }

  get hasCompleteItemAmounts(): boolean {
    return (
      this.lines.length > 0 &&
      this.lines.every(
        (line) =>
          !!line['item'] &&
          Number(line['qty']) > 0 &&
          line['cost'] !== null &&
          line['cost'] !== undefined &&
          line['cost'] !== '' &&
          Number(line['cost']) >= 0,
      )
    );
  }

  get invoiceCostDiffers(): boolean {
    const invoiceCost = this.values['invoiceCost'];
    return (
      this.screen.id === 'stock-entry' &&
      this.hasCompleteItemAmounts &&
      invoiceCost !== null &&
      invoiceCost !== undefined &&
      invoiceCost !== '' &&
      Math.round(this.lineTotal * 100) !== Math.round(Number(invoiceCost) * 100)
    );
  }

  private lineError(): string {
    for (const line of this.lines) {
      const matchingQuantity = this.lines
        .filter(
          (other) =>
            other['item'] === line['item'] && other['batch'] === line['batch'],
        )
        .reduce((total, other) => total + Number(other['qty'] ?? 0), 0);
      if (
        line['stock'] !== null &&
        line['stock'] !== undefined &&
        ['transfer', 'issue-to-camp'].includes(this.screen.id) &&
        matchingQuantity > Number(line['stock'])
      ) {
        return `Total quantity for batch ${line['batch']} exceeds available stock (${line['stock']}).`;
      }
      if (Number(line['returned'] ?? 0) > Number(line['qty'])) {
        return 'Returned quantity cannot exceed issued quantity.';
      }
      if (
        Number(line['actual'] ?? 0) + Number(line['damaged'] ?? 0) >
        Number(line['qty'])
      ) {
        return 'Actual and damaged quantities combined cannot exceed transferred quantity.';
      }
    }
    return '';
  }

  printReceipt(): void {
    const receipt = window.document.querySelector('.stock-receipt');
    const printWindow = window.open('', '_blank', 'width=850,height=650');
    if (!receipt || !printWindow) {
      this.alertService.alert(
        'Allow pop-ups to print the transfer receipt.',
        'error',
      );
      return;
    }

    const printDocument = printWindow.document;
    printDocument.title = 'Transfer Receipt';
    const style = printDocument.createElement('style');
    style.textContent =
      'body { font: 14px sans-serif; padding: 24px; } button { display: none; } ' +
      'table { border-collapse: collapse; width: 100%; } td, th { border: 1px solid #aaa; padding: 8px; text-align: left; } ' +
      'dl { display: flex; gap: 24px; flex-wrap: wrap; } dt { font-weight: bold; } dd { margin: 0; } ' +
      '.signatures { display: flex; justify-content: space-between; margin-top: 60px; } .signatures span { border-top: 1px solid; }';
    printDocument.head.appendChild(style);
    printDocument.body.appendChild(printDocument.importNode(receipt, true));
    printWindow.addEventListener('afterprint', () => printWindow.close(), {
      once: true,
    });
    printWindow.focus();
    printWindow.print();
  }

  // ---- Helpers ----

  /**
   * Subscribes to an API call. statusCode 200 runs onSuccess; any other
   * statusCode (5000 validation, 403 not allowed) shows errorMessage. HTTP
   * errors are already shown by the HTTP interceptor. Responses that arrive
   * after the user moved to another stock screen are ignored.
   */
  private call<T>(
    request: Observable<ApiResponse<T>>,
    onSuccess: (data: T) => void,
    onDone?: () => void,
    onFailure?: () => void,
  ): void {
    const version = this.loadVersion;
    request.subscribe(
      (response) => {
        onDone?.();
        if (version !== this.loadVersion) return;
        if (response?.statusCode === 200) {
          onSuccess(response.data);
        } else {
          onFailure?.();
          this.alertService.alert(
            response?.errorMessage || DEFAULT_ERROR,
            'error',
          );
        }
      },
      () => {
        onDone?.();
        onFailure?.();
      },
    );
  }

  private toOptions(options: readonly string[]): SelectOption[] {
    return options.map((option) => ({ value: option, label: option }));
  }

  private toStockLevel(level: ApiLevel): StockLevel {
    return level === 'Block/TU' ? 'Block / TU' : level;
  }

  private text(value: FieldValue | undefined): string | null {
    const text = value === null || value === undefined ? '' : String(value);
    return text.trim() ? text.trim() : null;
  }

  private number(value: FieldValue | undefined): number | null {
    return value === null || value === undefined || value === ''
      ? null
      : Number(value);
  }

  private toApiDate(value: FieldValue | undefined): string | null {
    return value instanceof Date
      ? formatDate(value, 'yyyy-MM-dd', 'en-US')
      : null;
  }

  private fromApiDate(value: string | null | undefined): Date | null {
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value ?? '');
    return match
      ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
      : null;
  }

  private startOfDay(date: Date): Date {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate());
  }

  private addDays(date: Date, days: number): Date {
    const result = new Date(date);
    result.setDate(result.getDate() + days);
    return result;
  }
}
