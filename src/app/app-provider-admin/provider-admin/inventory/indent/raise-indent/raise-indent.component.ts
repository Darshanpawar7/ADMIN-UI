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
  OnDestroy,
  OnInit,
  Output,
  SimpleChanges,
} from '@angular/core';
import { Subject, Subscription } from 'rxjs';
import { debounceTime } from 'rxjs/operators';
import { IndentService } from 'src/app/core/services/inventory-services/indent.service';
import { ConfirmationDialogsService } from 'src/app/core/services/dialog/confirmation.service';

type IndentType = 'CONSUMABLES_MEDICINES' | 'ASSETS';

/** One row of "Items requested". Qty, date and remarks are typed in the row. */
interface IndentLine {
  lineType: 'ITEM' | 'ASSET';
  itemId?: any;
  assetCategoryId?: any;
  name: string;
  detail: string;
  currentStock: any;
  thresholdLevel: any;
  belowThreshold: boolean;
  requestedQty: number | null;
  requiredByDate: string;
  remarks: string;
  error?: string;
}

/** A store the indent can be sent to: an admin one level above + a store. */
interface ToStoreOption {
  facilityID: any;
  storeName: string;
  adminUserID: any;
  adminName: string;
}

/**
 * Raise Indent form. From store, To store and "Submit to <level>" come from
 * the Indent Admin Hierarchy API (indent/adminHierarchy) for the logged-in
 * admin and the chosen serviceline. Items, categories and save use the
 * Indent API v1.4. Picking an item (or an asset and its model) and clicking
 * Add puts it in "Items requested", where qty, date and remarks are entered.
 */
@Component({
  selector: 'app-raise-indent',
  templateUrl: './raise-indent.component.html',
  styleUrls: ['./raise-indent.component.css'],
})
export class RaiseIndentComponent implements OnInit, OnChanges, OnDestroy {
  /** Logged-in admin's user ID. */
  @Input() userID: any;
  /** Serviceline chosen on the Indent page. */
  @Input() serviceID: any;
  /** A Draft to edit (from My Indents); null raises a new indent. */
  @Input() draftId: any = null;
  /** Emitted after a Draft opened through draftId is saved or submitted. */
  @Output() saved = new EventEmitter<{ submitted: boolean }>();

  readonly itemClasses = ['Medicines', 'Consumables'];
  readonly indentTypes: IndentType[] = ['CONSUMABLES_MEDICINES', 'ASSETS'];
  indentDate = this.today();
  /** True while the Draft in draftId is loading. */
  draftLoading = false;
  /** Header remarks of the Draft, sent back unchanged on save. */
  private draftRemarks: string | null = null;

  /** True while indent/adminHierarchy is loading. */
  hierarchyLoading = false;
  /** Set when the admin cannot raise (National, nobody above): no form. */
  loadError = '';
  /** True when adminHierarchy failed: the form shows, but cannot be saved. */
  apiUnavailable = false;
  apiMessage = '';

  /** level of raiseIndentTo: district, state or national. */
  raiseToLevel = '';
  /** Logged-in admin's name (adminHierarchy data.firstName + lastName). */
  fromAdminName = '';
  fromStores: any[] = [];
  fromFacilityId: any = null;
  toStores: ToStoreOption[] = [];
  toStore: ToStoreOption | null = null;
  /** True when the API answered but nobody is mapped one level above. */
  noAdminAbove = false;
  /** True when adminHierarchy returned no store for the logged-in admin. */
  noFromStore = false;

  indentId: any = null;
  indentNumber: string | null = null;
  indentType: IndentType = 'CONSUMABLES_MEDICINES';
  lines: IndentLine[] = [];
  saving = false;

  // Item picker
  itemClass = '';
  categories: any[] = [];
  /** Item class the category list was fetched for. */
  private categoriesFor: string | undefined;
  itemCategoryId: any = null;
  itemSearch: any = '';
  items: any[] = [];
  selectedItem: any = null;

  // Asset picker
  assetTypes: any[] = [];
  private assetTypesLoading = false;
  assetType = '';
  assetSearch: any = '';
  assets: any[] = [];
  selectedAsset: any = null;

  readonly minRequiredByDate = this.tomorrow();

  private readonly itemSearch$ = new Subject<string>();
  private readonly assetSearch$ = new Subject<string>();
  private readonly subscriptions = new Subscription();

  constructor(
    private readonly indentService: IndentService,
    private readonly alertService: ConfirmationDialogsService,
  ) {}

  ngOnChanges(changes: SimpleChanges) {
    // Each serviceline can have its own store and its own admin above.
    if (changes['serviceID'] || changes['userID'] || changes['draftId']) {
      if (changes['draftId']) {
        this.resetForm();
      }
      this.loadAdminHierarchy();
    }
  }

  ngOnInit() {
    this.subscriptions.add(
      this.itemSearch$
        .pipe(debounceTime(300))
        .subscribe(() => this.loadItems()),
    );
    this.subscriptions.add(
      this.assetSearch$
        .pipe(debounceTime(300))
        .subscribe(() => this.loadAssets()),
    );
  }

  ngOnDestroy() {
    this.subscriptions.unsubscribe();
  }

  /** Not used by admin indents; the item APIs accept it as optional. */
  readonly usrMappingId = undefined;

  get isItems() {
    return this.indentType === 'CONSUMABLES_MEDICINES';
  }

  /** "District", "State" or "National", from raiseIndentTo.level. */
  get submitTo(): string {
    const level = this.raiseToLevel;
    return level ? level.charAt(0).toUpperCase() + level.slice(1) : '';
  }

  /** From: the logged-in admin's name, with the store if one is mapped. */
  get fromStoreName(): string {
    const store = this.fromStores.find(
      (item: any) => item.facilityID === this.fromFacilityId,
    );
    return this.joinName(this.fromAdminName, store?.storeName);
  }

  storeLabel(store: any): string {
    return this.joinName(this.fromAdminName, store?.storeName);
  }

  /** To: the admin above (raiseIndentTo), with the store if one is mapped. */
  toStoreLabel(option: ToStoreOption | null): string {
    return option ? this.joinName(option.adminName, option.storeName) : '';
  }

  private joinName(name: string, storeName?: string): string {
    if (name && storeName) {
      return `${name} (${storeName})`;
    }
    return name || storeName || '';
  }

  private fullName(user: any): string {
    return [user?.firstName, user?.lastName].filter(Boolean).join(' ');
  }

  /**
   * Fills From store, To store and the Submit label for the logged-in admin
   * and the chosen serviceline.
   */
  loadAdminHierarchy() {
    this.loadError = '';
    this.apiUnavailable = false;
    this.apiMessage = '';
    this.noAdminAbove = false;
    this.noFromStore = false;
    this.raiseToLevel = '';
    this.fromAdminName = '';
    this.fromStores = [];
    this.fromFacilityId = null;
    this.toStores = [];
    this.toStore = null;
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
        if (response?.statusCode !== 200 || !response.data) {
          this.showFormWithoutHierarchy(response?.errorMessage);
        } else {
          this.applyHierarchy(response.data);
        }
        // The Draft's To store is matched against the hierarchy's options.
        this.loadDraft();
      },
      () => {
        if (this.userID !== userID || this.serviceID !== serviceID) {
          return;
        }
        this.hierarchyLoading = false;
        this.showFormWithoutHierarchy();
        this.loadDraft();
      },
    );
  }

  /** Fills the form from the Draft in draftId (GET indent/{indentId}). */
  private loadDraft() {
    const draftId = this.draftId;
    if (draftId == null || this.loadError) {
      return;
    }
    this.draftLoading = true;
    this.indentService.getIndent(draftId).subscribe(
      (response: any) => {
        if (this.draftId !== draftId) {
          return;
        }
        this.draftLoading = false;
        if (response?.statusCode !== 200 || !response.data) {
          this.alertService.alert(
            response?.errorMessage || 'Could not load the draft',
            'error',
          );
          return;
        }
        this.applyDraft(response.data);
      },
      (err: any) => {
        if (this.draftId !== draftId) {
          return;
        }
        this.draftLoading = false;
        this.alertService.alert(
          err?.error?.errorMessage || 'Could not load the draft',
          'error',
        );
      },
    );
  }

  private applyDraft(indent: any) {
    if (indent.status && indent.status !== 'Draft') {
      this.alertService.alert(
        `Indent ${indent.indentNumber || ''} is ${indent.status}; only a Draft can be edited.`,
        'error',
      );
      return;
    }
    this.indentId = indent.indentId;
    this.indentNumber = indent.indentNumber || null;
    this.indentDate = indent.indentDate || this.indentDate;
    this.draftRemarks = indent.remarks ?? null;
    this.indentType =
      indent.indentType === 'ASSETS' ? 'ASSETS' : 'CONSUMABLES_MEDICINES';
    this.resetPicker();
    if (indent.fromFacilityId != null) {
      this.fromFacilityId = indent.fromFacilityId;
    }
    const toUserId = indent.toUserId ?? indent.toUserID;
    this.toStore =
      this.toStores.find(
        (option) =>
          String(option.facilityID) === String(indent.toFacilityId) &&
          (toUserId == null || String(option.adminUserID) === String(toUserId)),
      ) ||
      this.toStores.find(
        (option) => String(option.facilityID) === String(indent.toFacilityId),
      ) ||
      this.toStore;
    this.lines = (indent.items || []).map((item: any) => this.toLine(item));
  }

  /** One line of GET indent/{indentId} as a row of "Items requested". */
  private toLine(item: any): IndentLine {
    const common = {
      currentStock: item.currentStock,
      requestedQty: item.requestedQty ?? null,
      requiredByDate: item.requiredByDate
        ? String(item.requiredByDate).slice(0, 10)
        : '',
      remarks: item.remarks || '',
    };
    if (item.lineType === 'ASSET' || item.assetCategoryId != null) {
      return {
        lineType: 'ASSET',
        assetCategoryId: item.assetCategoryId,
        name: item.assetName || '',
        detail: item.assetType || '',
        thresholdLevel: null,
        belowThreshold: false,
        ...common,
      };
    }
    return {
      lineType: 'ITEM',
      itemId: item.itemId,
      name: item.itemName || '',
      detail: [item.itemCode, item.itemCategoryName]
        .filter(Boolean)
        .join(' · '),
      thresholdLevel: item.thresholdLevel,
      belowThreshold: !!item.belowThreshold,
      ...common,
    };
  }

  private applyHierarchy(data: any) {
    const raiseTo = data.raiseIndentTo;
    // National Admin: there is no level above, so nothing to raise to.
    if (!raiseTo) {
      this.loadError =
        'National level has no store above it, so it cannot raise an indent.';
      return;
    }
    this.raiseToLevel = raiseTo.level || '';
    this.fromAdminName = this.fullName(data);
    this.fromStores = data.stores || [];
    if (this.fromStores.length === 1) {
      this.fromFacilityId = this.fromStores[0].facilityID;
    }
    // /indent/save needs fromFacilityId for an admin; without a store the
    // backend answers 403 "No Inventory store is mapped to the logged-in user".
    this.noFromStore = this.fromStores.length === 0;
    this.toStores = [];
    (raiseTo.admins || []).forEach((admin: any) => {
      const adminName = this.fullName(admin);
      const stores = admin.stores || [];
      if (stores.length === 0) {
        // No store mapped to this admin yet: still show the admin as To.
        this.toStores.push({
          facilityID: null,
          storeName: '',
          adminUserID: admin.userID,
          adminName,
        });
      }
      stores.forEach((store: any) => {
        // The same store can come through two admins; list it once per admin.
        this.toStores.push({
          facilityID: store.facilityID,
          storeName: store.storeName,
          adminUserID: admin.userID,
          adminName,
        });
      });
    });
    if (this.toStores.length === 1) {
      this.toStore = this.toStores[0];
    }
    this.noAdminAbove = (raiseTo.admins || []).length === 0;
  }

  /**
   * adminHierarchy failed (for example not deployed yet). Still render the
   * form so it can be seen, with empty store details and Save / Submit off.
   */
  private showFormWithoutHierarchy(message?: string) {
    this.apiUnavailable = true;
    this.apiMessage = message || '';
  }

  // ---------- Indent type ----------

  onIndentTypeChange(newType: IndentType) {
    if (newType === this.indentType) {
      return;
    }
    if (this.lines.length === 0) {
      this.indentType = newType;
      this.resetPicker();
      return;
    }
    const previous = this.indentType;
    this.alertService
      .confirm(
        'confirm',
        'Changing the indent type removes the items already added. Continue?',
      )
      .subscribe((ok: any) => {
        if (ok) {
          this.indentType = newType;
          this.lines = [];
          this.resetPicker();
        } else {
          // Put the toggle back on the old type.
          this.indentType = newType;
          setTimeout(() => (this.indentType = previous));
        }
      });
  }

  // ---------- Item picker ----------
  // Category and asset type lists load when their dropdown opens; item and
  // asset lists load only while the user types in the search box.

  onItemClassChange() {
    this.itemCategoryId = null;
    this.categories = [];
    this.categoriesFor = undefined;
    this.clearItemSearch();
  }

  /** Category dropdown opened: fetch categories for the chosen item class. */
  onCategoryOpened(opened: boolean) {
    if (!opened || this.categoriesFor === this.itemClass) {
      return;
    }
    const itemClass = this.itemClass;
    this.categoriesFor = itemClass;
    this.indentService
      .getItemCategories(itemClass, this.usrMappingId)
      .subscribe(
        (response: any) => {
          if (this.itemClass === itemClass) {
            this.categories = response?.data || [];
          }
        },
        () => {
          this.categoriesFor = undefined;
          console.log('error in fetching item categories');
        },
      );
  }

  onCategoryChange() {
    this.clearItemSearch();
  }

  onItemSearch(text: any) {
    // The autocomplete writes the chosen item object into the input too.
    if (typeof text !== 'string') {
      return;
    }
    if (this.selectedItem && text !== this.selectedItem.itemName) {
      this.selectedItem = null;
    }
    this.itemSearch$.next(text);
  }

  /** Called while typing (debounced); an empty box just clears the list. */
  loadItems() {
    const search = typeof this.itemSearch === 'string' ? this.itemSearch : '';
    if (!search.trim()) {
      this.items = [];
      return;
    }
    this.indentService
      .getItems({
        itemClass: this.itemClass,
        itemCategoryId: this.itemCategoryId,
        search: search.trim(),
        usrMappingId: this.usrMappingId,
      })
      .subscribe(
        (response: any) => (this.items = response?.data || []),
        () => console.log('error in fetching items'),
      );
  }

  onItemSelected(item: any) {
    this.selectedItem = item;
  }

  itemLabel = (item: any) =>
    item && typeof item === 'object' ? item.itemName : item || '';

  /** Add clicked: the chosen item or asset becomes a row of the table. */
  addLine() {
    if (this.isItems) {
      this.addItemLine();
    } else {
      this.addAssetLine();
    }
  }

  get canAdd(): boolean {
    return this.isItems ? !!this.selectedItem : !!this.selectedAsset;
  }

  private addItemLine() {
    const item = this.selectedItem;
    if (!item) {
      return;
    }
    this.clearItemSearch();
    if (this.lines.some((line) => line.itemId === item.itemId)) {
      this.alertService.alert(`${item.itemName} is already added`);
      return;
    }
    this.lines = [
      ...this.lines,
      {
        lineType: 'ITEM',
        itemId: item.itemId,
        name: item.itemName,
        detail: [item.itemCode, item.itemCategoryName]
          .filter(Boolean)
          .join(' · '),
        currentStock: item.currentStock,
        thresholdLevel: item.thresholdLevel,
        belowThreshold: !!item.belowThreshold,
        requestedQty: null,
        requiredByDate: '',
        remarks: '',
      },
    ];
  }

  private clearItemSearch() {
    this.selectedItem = null;
    this.itemSearch = '';
    this.items = [];
  }

  // ---------- Asset picker ----------

  /** Type of asset dropdown opened: fetch the types once. */
  onAssetTypeOpened(opened: boolean) {
    if (!opened || this.assetTypes.length > 0 || this.assetTypesLoading) {
      return;
    }
    this.assetTypesLoading = true;
    this.indentService.getAssetTypes().subscribe(
      (response: any) => {
        this.assetTypesLoading = false;
        this.assetTypes = response?.data || [];
      },
      () => {
        this.assetTypesLoading = false;
        console.log('error in fetching asset types');
      },
    );
  }

  onAssetTypeChange() {
    this.clearAsset();
  }

  onAssetSearch(text: any) {
    if (typeof text !== 'string') {
      return;
    }
    if (this.selectedAsset && text !== this.selectedAsset.assetName) {
      this.selectedAsset = null;
    }
    this.assetSearch$.next(text);
  }

  /** Called while typing (debounced); an empty box just clears the list. */
  loadAssets() {
    const search = typeof this.assetSearch === 'string' ? this.assetSearch : '';
    if (!search.trim()) {
      this.assets = [];
      return;
    }
    this.indentService
      .getAssets({
        assetType: this.assetType,
        search: search.trim(),
        usrMappingId: this.usrMappingId,
      })
      .subscribe(
        (response: any) => (this.assets = response?.data || []),
        () => console.log('error in fetching assets'),
      );
  }

  onAssetSelected(asset: any) {
    this.selectedAsset = asset;
  }

  assetLabel = (asset: any) =>
    asset && typeof asset === 'object' ? asset.assetName : asset || '';

  private addAssetLine() {
    const asset = this.selectedAsset;
    if (!asset) {
      return;
    }
    // The model is not known when raising, so an asset is added only once.
    const duplicate = this.lines.some(
      (line) => line.assetCategoryId === asset.assetCategoryId,
    );
    this.clearAsset();
    if (duplicate) {
      this.alertService.alert(`${asset.assetName} is already added`);
      return;
    }
    this.lines = [
      ...this.lines,
      {
        lineType: 'ASSET',
        assetCategoryId: asset.assetCategoryId,
        name: asset.assetName,
        detail: asset.assetType || '',
        currentStock: asset.currentStock,
        thresholdLevel: null,
        belowThreshold: false,
        requestedQty: null,
        requiredByDate: '',
        remarks: '',
      },
    ];
  }

  private clearAsset() {
    this.selectedAsset = null;
    this.assetSearch = '';
    this.assets = [];
  }

  // ---------- Lines ----------

  /** Delete clicked on a row: drop that line (saved on the next Save). */
  removeLine(index: number) {
    this.lines = this.lines.filter((_, i) => i !== index);
  }

  isQtyValid(line: IndentLine): boolean {
    const qty = Number(line.requestedQty);
    return (
      line.requestedQty !== null &&
      (line.requestedQty as any) !== '' &&
      Number.isInteger(qty) &&
      qty > 0
    );
  }

  isDateValid(line: IndentLine): boolean {
    return (
      !line.requiredByDate || line.requiredByDate >= this.minRequiredByDate
    );
  }

  get canSave(): boolean {
    return (
      this.lines.length > 0 &&
      !this.saving &&
      !this.apiUnavailable &&
      this.fromFacilityId != null &&
      !!this.toStore &&
      this.lines.every(
        (line) => this.isQtyValid(line) && this.isDateValid(line),
      )
    );
  }

  private resetPicker() {
    this.itemClass = '';
    this.itemCategoryId = null;
    this.categories = [];
    this.categoriesFor = undefined;
    this.clearItemSearch();
    this.assetType = '';
    this.clearAsset();
  }

  // ---------- Save / submit ----------

  saveDraft() {
    this.save(false);
  }

  submit() {
    this.alertService
      .confirm(
        'confirm',
        `Submit this indent to ${this.toStoreLabel(this.toStore) || this.submitTo || 'the admin above'}?`,
      )
      .subscribe((ok: any) => {
        if (ok) {
          this.save(true);
        }
      });
  }

  private save(submit: boolean) {
    if (!this.canSave) {
      return;
    }
    this.lines.forEach((line) => (line.error = undefined));
    const request = {
      indentId: this.indentId,
      indentType: this.indentType,
      submit: submit,
      remarks: this.draftRemarks,
      // From / To come from indent/adminHierarchy; the backend checks them
      // against the same hierarchy (API Doc: Raise Indent (Admin)).
      serviceID: this.serviceID,
      fromFacilityId: this.fromFacilityId,
      toFacilityId: this.toStore?.facilityID ?? null,
      toUserID: this.toStore?.adminUserID ?? null,
      items: this.lines.map((line) => {
        const common = {
          requestedQty: Number(line.requestedQty),
          requiredByDate: line.requiredByDate || null,
          remarks: line.remarks.trim() || null,
        };
        return line.lineType === 'ITEM'
          ? { itemId: line.itemId, ...common }
          : {
              assetCategoryId: line.assetCategoryId,
              ...common,
            };
      }),
    };
    this.saving = true;
    this.indentService.saveIndent(request).subscribe(
      (response: any) => {
        this.saving = false;
        if (response?.statusCode !== 200) {
          this.showErrors(response);
          return;
        }
        const indent = response.data || {};
        const editingDraft = this.draftId != null;
        if (submit) {
          this.alertService.alert(
            `Indent ${indent.indentNumber || ''} submitted to ${indent.toStoreName || this.toStore?.storeName || 'the store above'}`,
            'success',
          );
          this.resetForm();
        } else {
          this.indentId = indent.indentId;
          this.indentNumber = indent.indentNumber || null;
          this.alertService.alert(
            `Draft ${indent.indentNumber || ''} saved`,
            'success',
          );
        }
        if (editingDraft) {
          this.saved.emit({ submitted: submit });
        }
      },
      (err: any) => {
        this.saving = false;
        this.showErrors(err?.error);
      },
    );
  }

  /** Shows line errors on their rows and everything else in one alert. */
  private showErrors(response: any) {
    const fieldErrors: any[] = response?.fieldErrors || [];
    const headerMessages: string[] = [];
    fieldErrors.forEach((fieldError) => {
      const line =
        fieldError.lineIndex !== null && fieldError.lineIndex !== undefined
          ? this.lines[fieldError.lineIndex]
          : undefined;
      if (line) {
        line.error = line.error
          ? `${line.error}; ${fieldError.message}`
          : fieldError.message;
      } else {
        headerMessages.push(fieldError.message);
      }
    });
    const message = [response?.errorMessage, ...headerMessages]
      .filter(Boolean)
      .join('\n');
    this.alertService.alert(message || 'Could not save the indent', 'error');
  }

  resetForm() {
    this.indentId = null;
    this.indentNumber = null;
    this.indentDate = this.today();
    this.draftRemarks = null;
    this.lines = [];
    this.resetPicker();
  }

  indentTypeLabel(type: string) {
    return type === 'ASSETS' ? 'Assets' : 'Consumables / Medicines';
  }

  private today(): string {
    return this.isoDate(new Date());
  }

  private tomorrow(): string {
    const date = new Date();
    date.setDate(date.getDate() + 1);
    return this.isoDate(date);
  }

  private isoDate(date: Date): string {
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${date.getFullYear()}-${month}-${day}`;
  }
}
