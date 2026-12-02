import { Component, Input, OnInit, ViewChild } from '@angular/core';
import { MatTableDataSource } from '@angular/material/table';
import { MatPaginator } from '@angular/material/paginator';
import { ItemService } from '../../services/item.service';
import { ConfirmationDialogsService } from 'src/app/core/services/dialog/confirmation.service';
import { CommonServices } from 'src/app/core/services/inventory-services/commonServices';
import { dataService } from 'src/app/core/services/dataService/data.service';

export interface AssetRecord {
  assetCategoryId?: number;
  assetType: string;
  assetCode: string;
  assetName: string;
  assetDescription: string;
  status: string;
  deleted?: boolean;
}

@Component({
  selector: 'app-asset-list',
  templateUrl: './asset-list.component.html',
  styleUrls: ['./asset-list.component.css'],
})
export class AssetListComponent implements OnInit {
  @Input() createdBy: any;
  /** Optional: when item-master passes it, the Serviceline/State selectors are not needed */
  @Input() providerServiceMapID: any;

  assetType: string | null = null;
  assetCode: string | null = null;
  assetName: string | null = null;
  assetDescription: string | null = null;

  service: any;
  state: any;
  userID: any;
  states: any = [];
  services: any = [];
  showTableFlag = false;
  standaloneMode = true;

  assetTypes = [
    { value: 'IT_EQUIPMENT', label: 'IT Assets' },
    { value: 'FURNITURE', label: 'General Assets' },
    { value: 'MEDICAL_EQUIPMENT', label: 'Medical Assets' },
    { value: 'ELECTRICAL_EQUIPMENT', label: 'Electrical Assets' },
  ];
  assetTypeFilters = [
    { value: 'All types', label: 'All types' },
    ...this.assetTypes,
  ];

  /* ---------- Table state (mirrors item-master tableMode) ---------- */
  assetRecords: AssetRecord[] = [];
  filteredAssets = new MatTableDataSource<AssetRecord>([]);
  displayedColumns: string[] = [
    'sno',
    'assetType',
    'assetCode',
    'assetName',
    'status',
    'edit',
    'action',
  ];
  filterTerm = '';
  assetTypeFilter = 'All types';
  editingAssetId: number | null = null;

  private paginator!: MatPaginator;
  @ViewChild('assetPaginator') set assetPaginator(mp: MatPaginator) {
    this.paginator = mp;
    this.filteredAssets.paginator = mp;
  }

  constructor(
    private itemService: ItemService,
    private dialogService: ConfirmationDialogsService,
    public commonServices: CommonServices,
    private commonDataService: dataService,
  ) {
    // search across code, name, type label and status
    this.filteredAssets.filterPredicate = (a: AssetRecord, term: string) =>
      [
        a.assetCode,
        a.assetName,
        this.getAssetTypeLabel(a.assetType),
        this.getStatusLabel(a),
      ]
        .join(' ')
        .toLowerCase()
        .includes(term);
  }

  ngOnInit(): void {
    this.userID = this.commonDataService.uid;
    this.createdBy = this.createdBy ?? this.commonDataService.uname;

    if (this.providerServiceMapID) {
      // parent already selected service line + state
      this.standaloneMode = false;
      this.showTableFlag = true;
      this.loadAssets();
    } else {
      this.standaloneMode = true;
      this.getAllServices();
    }
  }

  get canSaveAsset() {
    return Boolean(
      this.assetType && this.assetCode?.trim() && this.assetName?.trim(),
    );
  }

  getAssetTypeLabel(value: string) {
    return this.assetTypes.find((t) => t.value === value)?.label ?? value;
  }

  getStatusLabel(asset: AssetRecord) {
    return asset.deleted ? 'Blocked' : 'Active';
  }

  /* ---------- Serviceline / State ---------- */
  getAllServices() {
    this.commonServices.getServiceLines(this.userID).subscribe({
      next: (response: any) => {
        this.services = (response?.data ?? []).filter((item: any) =>
          [2, 4, 9, 12].includes(item.serviceID),
        );
      },
      error: () => console.log('ERROR in fetching serviceline'),
    });
  }

  getStates(service: any) {
    // reset dependent selections when the service line changes
    this.state = null;
    this.states = [];
    this.showTableFlag = false;
    this.providerServiceMapID = null;

    this.commonServices
      .getStatesOnServices(this.userID, service.serviceID, false)
      .subscribe({
        next: (response: any) =>
          this.getStatesSuccessHandeler(response, service),
        error: () => console.log('error in fetching states'),
      });
  }

  getStatesSuccessHandeler(response: any, service: any) {
    this.states = response?.data ?? [];
  }

  setProviderServiceMapID(providerServiceMapID: any) {
    this.providerServiceMapID = providerServiceMapID;
    this.assetTypeFilter = 'All types';
    this.filterTerm = '';
    this.clearAssetForm();
    this.showTableFlag = true;
    this.loadAssets();
  }

  /* ---------- Load / filter ---------- */
  loadAssets() {
    const assetType =
      this.assetTypeFilter === 'All types' ? undefined : this.assetTypeFilter;

    this.itemService.getAsset(assetType).subscribe({
      next: (res: any) => {
        // keep blocked rows so they can be unblocked
        this.assetRecords = res?.data ?? [];
        this.applyData();
      },
      error: (err: any) => {
        console.log('Error fetching assets', err);
        this.assetRecords = [];
        this.applyData();
      },
    });
  }

  private applyData() {
    this.filteredAssets.data = this.assetRecords;
    this.filteredAssets.paginator = this.paginator;
    // re-apply any active search term
    this.filteredAssets.filter = this.filterTerm.trim().toLowerCase();
    this.paginator?.firstPage();
  }

  onAssetFilterChange(value: string) {
    this.assetTypeFilter = value;
    this.loadAssets();
  }

  filterAssetFromList(searchTerm?: string) {
    this.filterTerm = searchTerm ?? '';
    this.filteredAssets.filter = this.filterTerm.trim().toLowerCase();
    this.filteredAssets.paginator = this.paginator;
    this.paginator?.firstPage();
  }

  /* ---------- Save / edit ---------- */
  saveAsset() {
    if (
      !this.canSaveAsset ||
      !this.assetType ||
      !this.assetCode ||
      !this.assetName
    )
      return;

    const assetCode = this.assetCode.trim();
    const assetName = this.assetName.trim();

    const duplicateCode = this.assetRecords.some(
      (a) =>
        a.assetCategoryId !== this.editingAssetId &&
        a.assetCode.toLowerCase() === assetCode.toLowerCase(),
    );
    if (duplicateCode) {
      this.dialogService.alert('Asset code must be unique.', 'error');
      return;
    }

    const duplicateName = this.assetRecords.some(
      (a) =>
        a.assetCategoryId !== this.editingAssetId &&
        a.assetType === this.assetType &&
        a.assetName.toLowerCase() === assetName.toLowerCase(),
    );
    if (duplicateName) {
      this.dialogService.alert(
        'Asset name must be unique within its type.',
        'error',
      );
      return;
    }

    const payload: any = {
      assetType: this.assetType,
      assetCode,
      assetName,
      assetDescription: this.assetDescription?.trim() ?? '',
      status: 'ACTIVE',
      deleted: false,
    };

    const isEdit = this.editingAssetId !== null;
    if (isEdit) {
      payload.assetCategoryId = this.editingAssetId;
      payload.modifiedBy = this.createdBy;
    } else {
      payload.createdBy = this.createdBy;
    }

    this.itemService.createAssetItem(payload).subscribe({
      next: () => {
        this.dialogService.alert(
          isEdit ? 'Updated successfully' : 'Saved successfully',
          'success',
        );
        this.clearAssetForm();
        this.loadAssets();
      },
      error: (err: any) => {
        console.log('Error saving asset', err);
        this.dialogService.alert('Unable to save asset', 'error');
      },
    });
  }

  editAsset(asset: AssetRecord) {
    this.editingAssetId = asset.assetCategoryId ?? null;
    this.assetType = asset.assetType;
    this.assetCode = asset.assetCode;
    this.assetName = asset.assetName;
    this.assetDescription = asset.assetDescription;
  }

  clearAssetForm() {
    this.editingAssetId = null;
    this.assetType = null;
    this.assetCode = null;
    this.assetName = null;
    this.assetDescription = null;
  }

  /* ---------- Block / Unblock ---------- */
  activateDeactivate(asset: AssetRecord, flag: boolean) {
    const action = flag ? 'Block' : 'Unblock';

    this.dialogService
      .confirm('Confirm', `Are you sure you want to ${action}?`)
      .subscribe((res) => {
        if (!res) return;

        // Reuses the existing save endpoint with the `deleted` flag.
        // Swap for a dedicated activation endpoint if your backend has one.
        const payload: any = {
          ...asset,
          deleted: flag,
          status: flag ? 'BLOCKED' : 'ACTIVE',
          modifiedBy: this.createdBy,
        };

        this.itemService.createAssetItem(payload).subscribe({
          next: () => {
            this.dialogService.alert(`${action}ed successfully`, 'success');
            if (this.editingAssetId === asset.assetCategoryId) {
              this.clearAssetForm();
            }
            this.loadAssets();
          },
          error: (err: any) => {
            console.log('Error changing asset state', err);
            this.dialogService.alert(
              `Unable to ${action.toLowerCase()} asset`,
              'error',
            );
          },
        });
      });
  }
}
