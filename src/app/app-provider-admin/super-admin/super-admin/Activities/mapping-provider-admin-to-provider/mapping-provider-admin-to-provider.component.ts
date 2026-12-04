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
import {
  AfterViewInit,
  ChangeDetectorRef,
  Component,
  OnInit,
  ViewChild,
} from '@angular/core';
import { NgForm } from '@angular/forms';
import { ConfirmationDialogsService } from 'src/app/core/services/dialog/confirmation.service';
import { dataService } from 'src/app/core/services/dataService/data.service';
import { SuperAdmin_ServiceProvider_Service } from 'src/app/core/services/adminServices/AdminServiceProvider/superadmin_serviceprovider.service';
import { MatPaginator } from '@angular/material/paginator';
import { MatTableDataSource } from '@angular/material/table';
import { forkJoin, Observable } from 'rxjs';
@Component({
  selector: 'app-mapping-provider-admin-to-provider',
  templateUrl: './mapping-provider-admin-to-provider.component.html',
  styleUrls: ['./mapping-provider-admin-to-provider.component.css'],
})
export class MappingProviderAdminToProviderComponent
  implements OnInit, AfterViewInit
{
  displayedColumns = [
    'sno',
    'ProviderName',
    'ProviderAdminName',
    'Serviceline',
    'State',
    'District',
    'Block',
    'edit',
    'action',
  ];

  displayAddedColumns = [
    'sno',
    'ProviderAdminName',
    'ProviderName',
    'Serviceline',
    'State',
    'action',
  ];

  @ViewChild('paginatorFirst') paginatorFirst!: MatPaginator;
  @ViewChild('paginatorSecond') paginatorSecond!: MatPaginator;

  ngAfterViewInit() {
    this.filteredproviderAdminList.paginator = this.paginatorFirst;
    this.bufferArray.paginator = this.paginatorSecond;
  }
  filteredproviderAdminList = new MatTableDataSource<any>();
  bufferArray = new MatTableDataSource<any>();

  setDataSourceAttributes() {
    this.filteredproviderAdminList.paginator = this.paginatorFirst;
  }

  service_provider_array: any = [];
  service_provider_admin_array: any = [];
  states_array: any = [];
  services_array: any = [];

  isNational = false;
  providerServiceMapID_for1097: any;

  providerNameBeforeEdit: any;
  service_provider_admin: any;
  service_provider: any;
  provider: any;
  serviceline: any;
  state: any;
  serviceProviderMapID: any;
  edit_Details: any;
  uSRMappingID: any;
  serviceProviderID: any;
  providermapID: any;

  // arrays
  providers: any = [];
  servicelines: any = [];
  states: any = [];
  providerAdminList: any = [];
  filteredStates: any = [];
  edit_state: any;

  // Location level allowed for the selected provider admin, derived from adminPermissionType
  // National / State / null -> state, District Admin -> district, Block Admin -> block
  adminLevel: 'state' | 'district' | 'block' = 'state';
  // Block selection: multiple for District Admin, single for Block Admin
  blockMultiple = true;
  district: any;
  block: any;
  filteredDistricts: any = [];
  filteredBlocks: any = [];

  // edit mode location
  editAdminLevel: 'state' | 'district' | 'block' = 'state';
  edit_district: any;
  edit_block: any;
  edit_districts_array: any = [];
  edit_blocks_array: any = [];
  // edit mode multi-select (National: states, State Admin: districts, District Admin: blocks)
  editBlockMultiple = true;
  edit_states: any = [];
  edit_districts: any = [];
  edit_blocks: any = [];
  editGroupRows: any = [];
  // main table: one row per admin + provider + serviceline
  groupedAdminList: any = [];

  // flags
  formMode = false;
  tableMode = true;
  editMode = false;
  disableUsername = false;
  // variables
  createdBy: any;
  toBeEditedObject: any;

  @ViewChild('form')
  form!: NgForm;

  @ViewChild('myForm')
  myForm!: NgForm;

  constructor(
    public superadminService: SuperAdmin_ServiceProvider_Service,
    public commonDataService: dataService,
    public dialogService: ConfirmationDialogsService,
    private changeDetectorRefs: ChangeDetectorRef,
  ) {}

  ngOnInit() {
    this.createdBy = this.commonDataService.uname;
    this.serviceProviderID = this.commonDataService.service_providerID;
    this.getAllMappedProviders();
    this.getAllProviders();
    this.getAllProviderAdmins();
  }
  //--start ** Populating Drop downs data from services
  getAllMappedProviders() {
    this.superadminService.getAllMappedProviders().subscribe(
      (response: any) => {
        if (response) {
          console.log('All Provider Admins Mapping Success Handeler', response);
          this.providerAdminList = response.data || [];
          this.groupedAdminList = this.buildGroupedList(this.providerAdminList);
          this.filteredproviderAdminList.data = this.groupedAdminList;
        }
      },
      (err: any) => {
        console.log('Error', err);
      },
    );
  }
  getAllProviders() {
    this.superadminService.getAllProvider().subscribe(
      (response: any) => {
        if (response) {
          console.log('All Providers Success Handeler', response);
          this.service_provider_array = response.data;
        }
      },
      (err: any) => {
        console.log('Error', err);
      },
    );
  }
  getAllProviderAdmins() {
    this.superadminService.getAllProviderAdmins().subscribe(
      (response: any) => {
        if (response) {
          console.log('All Provider Admins Success Handeler', response.data);
          this.service_provider_admin_array = response.data;
          this.filteredStates = [];
        }
      },
      (err) => {
        console.log('Error', err);
      },
    );
  }

  getProviderServices(serviceProvider: any) {
    this.superadminService
      .getProviderServices(
        serviceProvider.serviceProviderId || serviceProvider.serviceProviderID,
      )
      .subscribe(
        (response: any) => this.getServiceSuccessHandeler(response),
        (err) => {
          console.log('Error', err);
        },
      );
  }
  getProviderServices_Edit(serviceProvider: any) {
    this.superadminService.getProviderServices(serviceProvider).subscribe(
      (response: any) => this.getServiceSuccessHandeler(response),
      (err: any) => {
        console.log('Error', err);
      },
    );
  }
  getServiceSuccessHandeler(response: any) {
    if (response.data) {
      console.log(response.data, 'Provider States');
      this.services_array = response.data;
    }
  }

  getProviderStatesInService(
    providerAdmin: any,
    serviceProvider: any,
    service: any,
    national: any,
  ) {
    this.superadminService
      .getProviderStatesInService(
        serviceProvider.serviceProviderId || serviceProvider.serviceProviderID,
        service.serviceID,
      )
      .subscribe((response: any) => {
        if (response) {
          console.log('Provider states in service', response.data);
          this.states_array = response.data;
          if (response.data.stateID === undefined) {
            this.providerServiceMapID_for1097 =
              this.states_array[0].providerServiceMapID;
          }
        }
        this.getAvailableStates(
          providerAdmin,
          serviceProvider.serviceProviderId ||
            serviceProvider.serviceProviderID,
          service,
          national,
        );
      });
  }
  getProviderStatesInService_edit(
    providerAdmin: any,
    serviceProvider: any,
    service: any,
    national: any,
  ) {
    if (national === 1) {
      national = true;
      this.edit_Details.stateID = undefined;
    } else {
      national = false;
    }
    this.superadminService
      .getProviderStatesInService(
        serviceProvider.serviceProviderId || serviceProvider.serviceProviderID,
        service,
      )
      .subscribe(
        (response: any) => {
          if (response) {
            console.log('Provider states in service', response.data);
            this.states_array = response.data;
            if (response.data.stateID === undefined) {
              this.providerServiceMapID_for1097 =
                this.states_array.providerServiceMapID;
            }
          }
          this.getAvailableStates_edit(
            providerAdmin,
            serviceProvider.serviceProviderId ||
              serviceProvider.serviceProviderID,
            service,
            national,
          );
          this.setIsNational(national);
        },
        (err: any) => {
          console.log('Error', err);
        },
      );
  }

  setIsNational(value: any) {
    this.isNational = value;
    if (value) {
      // District / Block admins still need to pick a state even for national servicelines
      if (this.adminLevel === 'state') {
        this.state = undefined;
      }
      if (this.editAdminLevel === 'state') {
        this.edit_state = undefined;
      }
    }
  }

  //--start ** Admin permission based State / District / Block selection
  /* Deepest location level the admin is mapped to:
     National Admin / no permission -> multiple states
     State Admin    -> single state, multiple districts
     District Admin -> single state, single district, multiple blocks
     Block Admin    -> single state, single district, single block */
  getAdminLevel(admin: any): 'state' | 'district' | 'block' {
    const permission = this.getAdminPermission(admin);
    if (permission.includes('block') || permission.includes('district')) {
      return 'block';
    }
    if (permission.includes('state')) {
      return 'district';
    }
    return 'state';
  }

  getAdminPermission(admin: any): string {
    return String(admin?.adminPermissionType ?? '').toLowerCase();
  }

  isBlockAdmin(admin: any): boolean {
    return this.getAdminPermission(admin).includes('block');
  }

  onProviderAdminChange(admin: any) {
    this.adminLevel = this.getAdminLevel(admin);
    this.blockMultiple = !this.isBlockAdmin(admin);
    this.serviceline = undefined;
    this.state = undefined;
    this.isNational = false;
    this.filteredStates = [];
    this.clearDistrictAndBlock();
  }

  clearDistrictAndBlock() {
    this.district = undefined;
    this.block = undefined;
    this.filteredDistricts = [];
    this.filteredBlocks = [];
  }

  getSelectedProviderID() {
    return (
      this.service_provider?.serviceProviderId ||
      this.service_provider?.serviceProviderID
    );
  }

  /* IDs (districtID / blockID) already mapped for selected admin + provider + serviceline */
  getAlreadyMappedLocationIDs(key: 'districtID' | 'blockID') {
    const userID = this.service_provider_admin?.userID;
    const providerID = this.getSelectedProviderID();
    const serviceID = this.serviceline?.serviceID;
    return (this.providerAdminList || [])
      .filter(
        (item: any) =>
          item.userID === userID &&
          item.serviceProviderID === providerID &&
          item.serviceID === serviceID &&
          item[key] !== undefined &&
          item[key] !== null,
      )
      .map((item: any) => item[key]);
  }

  /* States list for District / Block admins (no filtering of already mapped states,
     as other districts / blocks of the same state can still be mapped) */
  loadStatesForLocationAdmin(national: any, nationalMapID: any) {
    this.filteredStates = [];
    if (!national) {
      this.filteredStates = this.states_array || [];
      return;
    }
    this.superadminService.getStatesByCountry(1).subscribe(
      (response: any) => {
        this.filteredStates = (response?.data || []).map((item: any) => ({
          ...item,
          providerServiceMapID: nationalMapID,
        }));
      },
      (err: any) => {
        console.log('Error', err);
      },
    );
  }

  onStateChange(selectedState: any) {
    this.clearDistrictAndBlock();
    if (!selectedState?.stateID) {
      return;
    }
    this.superadminService.getDistrictsByState(selectedState.stateID).subscribe(
      (response: any) => {
        const districts = response?.data || [];
        if (this.adminLevel === 'district') {
          const mapped = this.getAlreadyMappedLocationIDs('districtID');
          this.filteredDistricts = districts.filter(
            (item: any) => !mapped.includes(item.districtID),
          );
          if (districts.length > 0 && this.filteredDistricts.length === 0) {
            this.dialogService.alert(
              'All districts of this state have been mapped',
            );
          }
        } else {
          this.filteredDistricts = districts;
        }
      },
      (err: any) => {
        console.log('Error', err);
      },
    );
  }

  onDistrictChange(selectedDistrict: any) {
    this.block = undefined;
    this.filteredBlocks = [];
    if (!selectedDistrict?.districtID) {
      return;
    }
    this.superadminService
      .getBlocksByDistrict(selectedDistrict.districtID)
      .subscribe(
        (response: any) => {
          const blocks = response?.data || [];
          const mapped = this.getAlreadyMappedLocationIDs('blockID');
          this.filteredBlocks = blocks.filter(
            (item: any) => !mapped.includes(item.blockID),
          );
          if (blocks.length > 0 && this.filteredBlocks.length === 0) {
            this.dialogService.alert(
              'All blocks of this district have been mapped',
            );
          }
        },
        (err: any) => {
          console.log('Error', err);
        },
      );
  }

  /* Same admin + provider + serviceline already in the list to be saved:
     State Admin must stay in one state, District Admin in one district,
     Block Admin can have only one block */
  getSingleSelectionError(
    object: any,
    locations: any,
    level: 'state' | 'district' | 'block',
    blockMultiple: boolean,
  ): string | null {
    const existingRow = this.bufferArray.data.find(
      (row: any) =>
        row.userID === object.userID &&
        row.serviceProviderName === object.serviceProviderName &&
        row.serviceName === object.serviceName,
    );
    if (!existingRow || locations.length === 0) {
      return null;
    }
    const existing = existingRow.serviceProviderMapID1 || [];
    const newLocation = locations[0];
    if (level === 'block' && !blockMultiple) {
      return 'Block Admin can be mapped to only one block';
    }
    if (
      level === 'block' &&
      existing.some((loc: any) => loc.districtID !== newLocation.districtID)
    ) {
      return 'District Admin can be mapped to only one district';
    }
    if (
      level === 'district' &&
      existing.some((loc: any) => loc.stateID !== newLocation.stateID)
    ) {
      return 'State Admin can be mapped to only one state';
    }
    return null;
  }

  getLocationKey(location: any) {
    return [
      location?.serviceProviderMapID1,
      location?.districtID ?? '',
      location?.blockID ?? '',
    ].join('-');
  }

  // edit mode
  loadEditDistricts(stateID: any) {
    this.edit_districts_array = [];
    if (!stateID || this.editAdminLevel === 'state') {
      return;
    }
    this.superadminService.getDistrictsByState(stateID).subscribe(
      (response: any) => {
        this.edit_districts_array = response?.data || [];
      },
      (err: any) => {
        console.log('Error', err);
      },
    );
  }

  loadEditBlocks(districtID: any) {
    this.edit_blocks_array = [];
    if (!districtID || this.editAdminLevel !== 'block') {
      return;
    }
    this.superadminService.getBlocksByDistrict(districtID).subscribe(
      (response: any) => {
        this.edit_blocks_array = response?.data || [];
      },
      (err: any) => {
        console.log('Error', err);
      },
    );
  }

  onEditStateChange(stateID: any) {
    if (this.editAdminLevel === 'state') {
      return;
    }
    this.edit_district = undefined;
    this.edit_block = undefined;
    this.edit_districts = [];
    this.edit_blocks = [];
    this.edit_blocks_array = [];
    this.loadEditDistricts(stateID);
  }

  onEditDistrictChange(districtID: any) {
    this.edit_block = undefined;
    this.edit_blocks = [];
    this.loadEditBlocks(districtID);
  }

  /* Main table shows one row per admin + provider + serviceline.
     Active group  -> its active locations, comma separated.
     Inactive group (no active row left) -> its locations, with Activate. */
  buildGroupedList(rows: any[]) {
    const groups = new Map<string, any[]>();
    (rows || []).forEach((row: any) => {
      const key =
        row.userID + '-' + row.serviceProviderID + '-' + row.serviceID;
      if (!groups.has(key)) {
        groups.set(key, []);
      }
      groups.get(key)?.push(row);
    });
    const result: any[] = [];
    groups.forEach((groupRows: any[]) => {
      const active = groupRows.filter((r: any) => !r.uSRMDeleted);
      const shown = active.length > 0 ? active : groupRows;
      result.push({
        ...shown[0],
        uSRMDeleted: active.length === 0,
        rows: shown,
        stateNames: this.joinNames(shown.map((r: any) => r.stateName)),
        districtNames: this.joinNames(shown.map((r: any) => r.districtName)),
        blockNames: this.joinNames(shown.map((r: any) => r.blockName)),
      });
    });
    return result;
  }

  joinNames(values: any[]) {
    return this.uniqueValues(values).join(', ');
  }

  activateGroup(group: any) {
    if (group.serviceProviderDeleted) {
      this.dialogService.alert('Provider is inactive');
      return;
    }
    if (group.userDeleted) {
      this.dialogService.alert('Provider Admin is inactive');
      return;
    }
    // one row per location, so old duplicates are not re-activated
    const seen = new Set<string>();
    const rows = (group.rows || []).filter((r: any) => {
      const key = this.getRowLocationKey(r);
      if (seen.has(key)) {
        return false;
      }
      seen.add(key);
      return true;
    });
    this.changeGroupStatus(rows, false, 'Activate', 'Activated successfully');
  }

  deactivateGroup(group: any) {
    const rows = (group.rows || []).filter((r: any) => !r.uSRMDeleted);
    this.changeGroupStatus(
      rows,
      true,
      'Deactivate',
      'Deactivated successfully',
    );
  }

  changeGroupStatus(
    rows: any[],
    deleted: boolean,
    action: string,
    successMessage: string,
  ) {
    if (rows.length === 0) {
      return;
    }
    this.dialogService
      .confirm('Confirm', 'Are you sure want to ' + action + '?')
      .subscribe((confirmed: any) => {
        if (!confirmed) {
          return;
        }
        const calls = rows.map((r: any) =>
          deleted
            ? this.superadminService.deactivateProviderAdmin({
                uSRMappingID: r.uSRMappingID,
                deleted: true,
              })
            : this.superadminService.activateProviderAdmin({
                uSRMappingID: r.uSRMappingID,
                deleted: false,
              }),
        );
        forkJoin(calls).subscribe(
          () => {
            this.dialogService.alert(successMessage, 'success');
            this.getAllMappedProviders();
          },
          (err: any) => {
            console.log('error', err);
          },
        );
      });
  }

  /* all mapping rows (active + inactive) of the same admin + provider + serviceline */
  getMappingGroup(row: any) {
    return (this.providerAdminList || []).filter(
      (item: any) =>
        item.userID === row.userID &&
        item.serviceProviderID === row.serviceProviderID &&
        item.serviceID === row.serviceID,
    );
  }

  uniqueValues(values: any[]) {
    return Array.from(
      new Set(values.filter((v: any) => v !== undefined && v !== null)),
    );
  }

  /* Edit saves the whole selection for admin + provider + serviceline (removed rows are
     deactivated). Only a national serviceline (all states) keeps the single-row update. */
  isMultiEdit() {
    return !(this.editAdminLevel === 'state' && this.isNational);
  }

  getRowLocationKey(row: any) {
    return this.getLocationKey({
      serviceProviderMapID1: row.providerServiceMapID,
      districtID: row.districtID,
      blockID: row.blockID,
    });
  }

  /* Update for multi-select edit: deactivate removed locations, activate / create added ones */
  updateMultiple() {
    const desired: any[] = [];
    if (this.editAdminLevel === 'state') {
      (this.edit_states || []).forEach((stateID: any) => {
        const st = (this.filteredStates || []).find(
          (s: any) => s.stateID === stateID,
        );
        if (st) {
          desired.push({
            serviceProviderMapID1: st.providerServiceMapID,
            stateID: st.stateID,
            stateName: st.stateName,
          });
        }
      });
    } else {
      const st = (this.filteredStates || []).find(
        (s: any) => s.stateID === this.edit_state,
      );
      if (!st) {
        this.dialogService.alert('Please select a state');
        return;
      }
      if (this.editAdminLevel === 'district') {
        (this.edit_districts || []).forEach((districtID: any) => {
          const d = this.edit_districts_array.find(
            (x: any) => x.districtID === districtID,
          );
          desired.push({
            serviceProviderMapID1: st.providerServiceMapID,
            stateID: st.stateID,
            stateName: st.stateName,
            districtID: districtID,
            districtName: d?.districtName,
          });
        });
      } else {
        const d = this.edit_districts_array.find(
          (x: any) => x.districtID === this.edit_district,
        );
        // District Admin: many blocks; Block Admin: exactly one block
        const blockIDs = this.editBlockMultiple
          ? this.edit_blocks || []
          : this.edit_block
            ? [this.edit_block]
            : [];
        blockIDs.forEach((blockID: any) => {
          const b = this.edit_blocks_array.find(
            (x: any) => x.blockID === blockID,
          );
          desired.push({
            serviceProviderMapID1: st.providerServiceMapID,
            stateID: st.stateID,
            stateName: st.stateName,
            districtID: this.edit_district,
            districtName: d?.districtName,
            blockID: blockID,
            blockName: b?.blockName,
          });
        });
      }
    }
    if (desired.length === 0) {
      this.dialogService.alert('Please select at least one location');
      return;
    }

    const desiredKeys = new Set(
      desired.map((l: any) => this.getLocationKey(l)),
    );
    const active = this.editGroupRows.filter((r: any) => !r.uSRMDeleted);
    const inactive = this.editGroupRows.filter((r: any) => r.uSRMDeleted);
    const activeKeys = new Set(
      active.map((r: any) => this.getRowLocationKey(r)),
    );
    const calls: Observable<any>[] = [];

    active
      .filter((r: any) => !desiredKeys.has(this.getRowLocationKey(r)))
      .forEach((r: any) =>
        calls.push(
          this.superadminService.deactivateProviderAdmin({
            uSRMappingID: r.uSRMappingID,
            deleted: true,
          }),
        ),
      );

    const toCreate: any[] = [];
    desired
      .filter((l: any) => !activeKeys.has(this.getLocationKey(l)))
      .forEach((l: any) => {
        const old = inactive.find(
          (r: any) => this.getRowLocationKey(r) === this.getLocationKey(l),
        );
        if (old) {
          calls.push(
            this.superadminService.activateProviderAdmin({
              uSRMappingID: old.uSRMappingID,
              deleted: false,
            }),
          );
        } else {
          toCreate.push(l);
        }
      });

    if (toCreate.length > 0) {
      calls.push(
        this.superadminService.createMappingProviderAdmin([
          {
            userID: this.edit_Details.userID,
            createdBy: this.createdBy,
            serviceProviderMapID1: toCreate.map(
              (l: any) => l.serviceProviderMapID1,
            ),
            locationDetails: toCreate.map((l: any) => ({
              providerServiceMapID: l.serviceProviderMapID1,
              stateID: l.stateID ?? null,
              districtID: l.districtID ?? null,
              districtName: l.districtName ?? null,
              blockID: l.blockID ?? null,
              blockName: l.blockName ?? null,
            })),
          },
        ]),
      );
    }

    if (calls.length === 0) {
      this.dialogService.alert('No changes to update');
      return;
    }

    forkJoin(calls).subscribe(
      (results: any[]) => {
        const failed = results.find(
          (r: any) => r?.statusCode !== undefined && r.statusCode !== 200,
        );
        if (failed) {
          this.dialogService.alert(
            failed.errorMessage || 'Mapping update failed',
            'error',
          );
        } else {
          this.dialogService.alert('Mapping updated successfully', 'success');
        }
        this.resetDropdowns();
        this.getAllMappedProviders();
        this.showTable();
        this.edit_Details = '';
        this.uSRMappingID = '';
        this.providermapID = '';
      },
      (err: any) => {
        console.log('error', err);
      },
    );
  }
  //--end ** Admin permission based State / District / Block selection

  getServicesSuccessHandeler(response: any) {
    if (response) {
      console.log('Provider Services in State', response.data);
      this.services_array = response.data;
    }
  }

  getAvailableStates(
    providerAdmin: any,
    serviceProviderId: any,
    service: any,
    national: any,
  ) {
    if (this.adminLevel !== 'state') {
      this.clearDistrictAndBlock();
      this.loadStatesForLocationAdmin(
        national,
        this.providerServiceMapID_for1097,
      );
      return;
    }
    console.log(providerAdmin, service, national);
    const alreadyMappedStates: any = [];
    if (!national) {
      for (let i = 0; i < this.providerAdminList.length; i++) {
        if (
          this.providerAdminList[i].userID ===
            (providerAdmin.userID || providerAdmin) &&
          this.providerAdminList[i].serviceProviderID === serviceProviderId &&
          this.providerAdminList[i].serviceID === (service.serviceID || service)
        ) {
          if (this.providerAdminList[i].stateID !== undefined) {
            const obj = {
              stateID: this.providerAdminList[i].stateID,
              stateName: this.providerAdminList[i].stateName,
            };
            alreadyMappedStates.push(obj);
          }
        }
      }
      console.log('alredy ampped states', alreadyMappedStates);
      const filteredStates = this.states_array.filter(function (
        statesFromAllStates: any,
      ) {
        return !alreadyMappedStates.find(function (stateFromMappedstates: any) {
          return statesFromAllStates.stateID === stateFromMappedstates.stateID;
        });
      });
      console.log(this.filteredStates, 'Filtered states');
      console.log(filteredStates, 'const services');
      this.filteredStates = [];
      if (filteredStates.length === 0) {
        this.dialogService.alert(
          'All states for this serviceline have been mapped',
        );
      } else {
        this.filteredStates = filteredStates;
      }
    }
  }
  getAvailableStates_edit(
    providerAdmin: any,
    serviceProviderId: any,
    service: any,
    national: any,
  ) {
    if (this.editAdminLevel !== 'state') {
      this.loadStatesForLocationAdmin(national, this.providermapID);
      this.loadEditDistricts(this.edit_state);
      this.loadEditBlocks(this.edit_district);
      return;
    }
    if (!national) {
      // National Admin multi-select edit: all states of the serviceline, mapped ones pre-selected
      this.filteredStates = this.states_array || [];
      return;
    }
    console.log(providerAdmin, service, national);
    const alreadyMappedStates: any = [];
    if (!national) {
      for (let i = 0; i < this.providerAdminList.length; i++) {
        if (
          this.providerAdminList[i].userID === providerAdmin &&
          this.providerAdminList[i].serviceProviderID === serviceProviderId &&
          this.providerAdminList[i].serviceID === service
        ) {
          if (this.providerAdminList[i].stateID !== undefined) {
            const obj = {
              stateID: this.providerAdminList[i].stateID,
              stateName: this.providerAdminList[i].stateName,
            };
            alreadyMappedStates.push(obj);
          }
        }
      }
      console.log('alredy ampped states', alreadyMappedStates);
      const filteredStates = this.states_array.filter(function (
        statesFromAllStates: any,
      ) {
        return !alreadyMappedStates.find(function (stateFromMappedstates: any) {
          return statesFromAllStates.stateID === stateFromMappedstates.stateID;
        });
      });
      console.log(this.filteredStates, 'Filtered states');
      console.log(filteredStates, 'const services');
      this.filteredStates = [];
      if (filteredStates.length === 0) {
        this.dialogService.alert(
          'All states for this serviceline have been mapped',
        );
      } else {
        this.filteredStates = filteredStates;
      }
    }
  }
  showTable() {
    if (this.editMode) {
      this.tableMode = true;
      this.formMode = false;
      this.editMode = false;
      this.bufferArray.data = [];
      this.resetDropdowns();
    } else {
      this.tableMode = true;
      this.formMode = false;
      this.editMode = false;
      this.bufferArray.data = [];
      this.resetDropdowns();
    }
  }
  showForm() {
    this.tableMode = false;
    this.formMode = true;
    this.editMode = false;
  }
  showEditForm() {
    this.tableMode = false;
    this.formMode = false;
    this.editMode = true;
  }
  add2bufferArray(form_values: any) {
    const level = this.adminLevel;
    const blockMultiple = this.blockMultiple;
    this.resetDropdowns();

    /* District / Block admin -> one entry per selected district / block */
    if (
      level !== 'state' &&
      form_values.state &&
      !Array.isArray(form_values.state)
    ) {
      const selectedState = form_values.state;
      const locationObject: any = {
        serviceProviderMapID1: [],
        userID: form_values.ProviderAdmin.userID,
        createdBy: this.createdBy,
        serviceName: form_values.Services.serviceName,
        serviceProviderName: form_values.serviceProvider.serviceProviderName,
        userName: form_values.ProviderAdmin.userName,
      };
      const locations: any = [];
      if (level === 'district') {
        (form_values.district || []).forEach((district: any) => {
          locations.push({
            serviceProviderMapID1: selectedState.providerServiceMapID,
            stateID: selectedState.stateID,
            stateName: selectedState.stateName,
            districtID: district.districtID,
            districtName: district.districtName,
            label: selectedState.stateName + ' / ' + district.districtName,
          });
        });
      } else {
        const selectedDistrict = form_values.district;
        // multiple blocks for District Admin, single block for Block Admin
        const selectedBlocks = Array.isArray(form_values.block)
          ? form_values.block
          : form_values.block
            ? [form_values.block]
            : [];
        selectedBlocks.forEach((block: any) => {
          locations.push({
            serviceProviderMapID1: selectedState.providerServiceMapID,
            stateID: selectedState.stateID,
            stateName: selectedState.stateName,
            districtID: selectedDistrict?.districtID,
            districtName: selectedDistrict?.districtName,
            blockID: block.blockID,
            blockName: block.blockName,
            label:
              selectedState.stateName +
              ' / ' +
              selectedDistrict?.districtName +
              ' / ' +
              block.blockName,
          });
        });
      }
      const singleSelectionError = this.getSingleSelectionError(
        locationObject,
        locations,
        level,
        blockMultiple,
      );
      if (singleSelectionError) {
        this.dialogService.alert(singleSelectionError);
      } else if (locations.length > 0) {
        locationObject['serviceProviderMapID1'] = locations;
        this.checkDuplicates(locationObject);
      }
      this.filteredStates = [];
      this.services_array = [];
      this.clearDistrictAndBlock();
      return;
    }

    console.log(form_values, 'form values after adding');
    const object: any = {
      serviceProviderMapID1: [],
      userID: form_values.ProviderAdmin.userID,
      createdBy: this.createdBy,
      serviceName: form_values.Services.serviceName,
      serviceProviderName: form_values.serviceProvider.serviceProviderName,
      userName: form_values.ProviderAdmin.userName,
    };

    const providerServiceMapIDs = [];
    if (form_values.state !== undefined) {
      if (form_values.state.length > 0) {
        for (let a = 0; a < form_values.state.length; a++) {
          const obj = {
            serviceProviderMapID1: form_values.state[a].providerServiceMapID,
            stateName: form_values.state[a].stateName,
          };

          providerServiceMapIDs.push(obj);
        }

        object['serviceProviderMapID1'] = providerServiceMapIDs;
        this.checkDuplicates(object);
        this.filteredStates = [];
        this.services_array = [];
      }
    } else if (form_values.state === undefined) {
      const obj = {
        serviceProviderMapID1: this.providerServiceMapID_for1097,
        stateName: 'All states',
      };

      providerServiceMapIDs.push(obj);
      object['serviceProviderMapID1'] = providerServiceMapIDs;
      this.filteredStates = [];
      this.services_array = [];
      this.checkDuplicates(object);
      this.filteredStates = [];
      this.services_array = [];
    }
  }
  checkDuplicates(object: any) {
    console.log(object, 'BEFORE TESTING THE OBJECT SENT');
    /* case:1 If the buffer array is empty */
    if (this.bufferArray.data.length === 0) {
      this.bufferArray.data.push(object);
      this.bufferArray.paginator = this.paginatorSecond;
      console.log('bufferArray', this.bufferArray.data);
      this.resetForm();
    } else if (this.bufferArray.data.length > 0) {
      /* case:2 If the buffer array is not empty */
      let servicesMatched = false;
      let providerCount = 0;
      for (let a = 0; a < this.bufferArray.data.length; a++) {
        /* if the ProviderID of object in BufferArray is same as that of new object */
        if (
          this.bufferArray.data[a].serviceProviderName ===
            object.serviceProviderName &&
          this.bufferArray.data[a].userID === object.userID
        ) {
          providerCount = providerCount + 1;
          console.log(
            'this.bufferArray[a].userID',
            this.bufferArray.data[a].userID,
          );

          /* if the serviceID of object in BufferArray is same as that of new object */
          if (this.bufferArray.data[a].serviceName === object.serviceName) {
            servicesMatched = true;
            /* the loop will run i times , where i= no of objects in States Array
               of OBJECT sent for verification */
            for (let i = 0; i < object.serviceProviderMapID1.length; i++) {
              let count = 0; // counter to check if duplicate state comes for a 'Existing Provider and Existing Service'

              /* running second loop which will run j times , where j= no of objects in States Array
               of an OBJECT in buffer array */
              for (
                let j = 0;
                j < this.bufferArray.data[a].serviceProviderMapID1.length;
                j++
              ) {
                if (
                  this.getLocationKey(
                    this.bufferArray.data[a].serviceProviderMapID1[j],
                  ) === this.getLocationKey(object.serviceProviderMapID1[i])
                ) {
                  count = count + 1;
                  console.log('Duplicate Combo Exists', count);
                }
              }
              if (count === 0) {
                this.bufferArray.data[a].serviceProviderMapID1.push(
                  object.serviceProviderMapID1[i],
                );
                this.resetForm();
              } else if (count > 0) {
                console.log(
                  'Duplicate Entry Already exists for ' +
                    object.serviceProviderMapID1[i].serviceName,
                );
                this.dialogService.alert('Already exists');
                this.resetForm();
              }
            }
          } else {
            continue;
          }
        }
      }
      if (servicesMatched === false) {
        this.bufferArray.data.push(object);
        this.bufferArray.paginator = this.paginatorSecond;
        console.log(this.bufferArray.data);
        this.changeDetectorRefs.detectChanges();
        this.resetForm();
      }
    }
  }
  mapServicelineState() {
    console.log(this.bufferArray.data, 'Request Object');
    const requestArray: any = Object.assign([], this.bufferArray.data);
    for (let i = 0; i < this.bufferArray.data.length; i++) {
      /* index aligned with serviceProviderMapID1 -> district / block details for each row */
      requestArray[i].locationDetails = requestArray[
        i
      ].serviceProviderMapID1.map((loc: any) => ({
        providerServiceMapID: loc.serviceProviderMapID1,
        stateID: loc.stateID ?? null,
        districtID: loc.districtID ?? null,
        districtName: loc.districtName ?? null,
        blockID: loc.blockID ?? null,
        blockName: loc.blockName ?? null,
      }));
      const array_set = [];
      for (let j = 0; j < requestArray[i].serviceProviderMapID1.length; j++) {
        array_set.push(
          requestArray[i].serviceProviderMapID1[j].serviceProviderMapID1,
        );
      }
      requestArray[i].serviceProviderMapID1 = array_set;
    }

    console.log('After modification', requestArray);
    this.bufferArray.data = [];

    this.superadminService.createMappingProviderAdmin(requestArray).subscribe(
      (response: any) => {
        console.log(
          response,
          'after successful mapping of provider to service and state',
        );
        this.dialogService.alert('Mapping saved successfully', 'success');
        this.showTable();
        this.getAllMappedProviders();
        this.resetDropdowns();
        this.filteredStates = [];
        this.services_array = [];
        this.states_array = [];
        this.bufferArray.data = [];
      },
      (err: any) => {
        console.log(err, 'ERROR');
      },
    );
  }
  resetForm() {
    if (this.form !== undefined && this.form !== null) {
      this.form.reset();
      this.provider = undefined;
      this.serviceline = undefined;
      this.state = undefined;
      this.uSRMappingID = undefined;
      this.edit_Details = undefined;
      this.changeDetectorRefs.detectChanges();
    }
  }
  removeService(rowIndex: any, serviceIndex: any) {
    this.bufferArray.data[rowIndex].serviceProviderMapID1.splice(
      serviceIndex,
      1,
    );
    if (this.bufferArray.data[rowIndex].serviceProviderMapID1.length === 0) {
      this.bufferArray.data.splice(rowIndex, 1);
    }
  }
  removeRow(index: any) {
    this.bufferArray.data.splice(index, 1);
  }
  back() {
    this.dialogService
      .confirm(
        'Confirm',
        'Do you really want to cancel? Any unsaved data would be lost',
      )
      .subscribe((res: any) => {
        if (res) {
          this.showTable();
          this.resetForm();
          this.isNational = false;
        }
      });
  }
  activate(userID: any, providerexists: any, userexist: any) {
    if (providerexists) {
      this.dialogService.alert('Provider is inactive');
    } else if (userexist) {
      this.dialogService.alert('Provider Admin is inactive');
    } else {
      this.dialogService
        .confirm('Confirm', 'Are you sure want to Activate?')
        .subscribe((response: any) => {
          if (response) {
            const object = {
              uSRMappingID: userID,
              deleted: false,
            };

            this.superadminService.activateProviderAdmin(object).subscribe(
              (activatedresponse: any) => {
                if (activatedresponse) {
                  this.dialogService.alert('Activated successfully', 'success');
                  /* refresh table */
                  this.getAllMappedProviders();
                }
              },
              (err: any) => {
                console.log('error', err);
              },
            );
          }
        });
    }
  }
  deactivate(userID: any) {
    this.dialogService
      .confirm('Confirm', 'Are you sure want to Deactivate?')
      .subscribe((response: any) => {
        if (response) {
          const object = { uSRMappingID: userID, deleted: true };

          this.superadminService.deactivateProviderAdmin(object).subscribe(
            (deactivatedresponse: any) => {
              if (deactivatedresponse) {
                this.dialogService.alert('Deactivated successfully', 'success');
                /* refresh table */
                this.getAllMappedProviders();
              }
            },
            (err: any) => {
              console.log('error', err);
            },
          );
        }
      });
  }
  editRow(rowObject: any) {
    this.showEditForm();
    this.disableUsername = true;
    this.uSRMappingID = rowObject.uSRMappingID;
    this.providermapID = rowObject.providerServiceMapID;
    this.edit_Details = rowObject;
    this.edit_state = rowObject.stateID;
    const mappedAdmin = (this.service_provider_admin_array || []).find(
      (admin: any) => admin.userID === rowObject.userID,
    );
    this.editAdminLevel = this.getAdminLevel(mappedAdmin);
    this.edit_district = rowObject.districtID;
    this.edit_block = rowObject.blockID;
    this.edit_districts_array = [];
    this.edit_blocks_array = [];
    this.editBlockMultiple = !this.isBlockAdmin(mappedAdmin);
    this.editGroupRows = this.getMappingGroup(rowObject);
    const activeRows = this.editGroupRows.filter((r: any) => !r.uSRMDeleted);
    this.edit_states = this.uniqueValues(activeRows.map((r: any) => r.stateID));
    this.edit_districts = this.uniqueValues(
      activeRows
        .filter((r: any) => r.stateID === rowObject.stateID)
        .map((r: any) => r.districtID),
    );
    this.edit_blocks = this.uniqueValues(
      activeRows
        .filter((r: any) => r.districtID === rowObject.districtID)
        .map((r: any) => r.blockID),
    );
    this.getProviderServices(rowObject);
    if (rowObject.serviceName === '1097') {
      this.getProviderStatesInService_edit(
        this.edit_Details.userID,
        this.edit_Details,
        this.edit_Details.serviceID,
        this.edit_Details.serviceID,
      );
    } else {
      this.getProviderStatesInService_edit(
        this.edit_Details.userID,
        this.edit_Details,
        this.edit_Details.serviceID,
        this.edit_Details.serviceID,
      );
    }
  }
  getPrividerMapID(value: any) {
    this.providermapID = value;
  }
  update(editedDetails: any) {
    if (this.isMultiEdit()) {
      this.updateMultiple();
      return;
    }
    const duplicatecount = 0;
    const object: any = {
      uSRMappingID: this.uSRMappingID,
      providerServiceMapID: this.providermapID,
      userID: editedDetails.ProviderAdmin,
      modifiedBy: this.createdBy,
    };
    if (this.editAdminLevel !== 'state') {
      const district = this.edit_districts_array.find(
        (item: any) => item.districtID === this.edit_district,
      );
      object.stateID = this.edit_state;
      object.districtID = this.edit_district;
      object.districtName = district?.districtName;
      if (this.editAdminLevel === 'block') {
        const block = this.edit_blocks_array.find(
          (item: any) => item.blockID === this.edit_block,
        );
        object.blockID = this.edit_block;
        object.blockName = block?.blockName;
      }
    }

    console.log('edited request object', object);
    this.superadminService.updateProviderAdminDetails(object).subscribe(
      (response: any) => {
        console.log('Edit success callback', response);
        this.dialogService.alert('Mapping updated successfully', 'success');
        /* resetting form and ngModels used in editing */
        this.resetDropdowns();
        this.getAllMappedProviders();
        this.showTable();
        this.edit_Details = '';
        this.uSRMappingID = '';
        this.providermapID = '';
      },
      (err: any) => {
        console.log('error', err);
      },
    );
  }
  filterComponentList(searchTerm?: string) {
    if (!searchTerm) {
      this.filteredproviderAdminList.data = this.groupedAdminList;
      this.filteredproviderAdminList.paginator = this.paginatorFirst;
    } else {
      this.filteredproviderAdminList.data = [];
      this.filteredproviderAdminList.paginator = this.paginatorFirst;
      this.groupedAdminList.forEach((item: any) => {
        for (const key in item) {
          if (
            key === 'serviceProviderName' ||
            key === 'firstName' ||
            key === 'serviceName' ||
            key === 'stateNames' ||
            key === 'districtNames' ||
            key === 'blockNames'
          ) {
            const value: string = '' + item[key];
            if (value.toLowerCase().indexOf(searchTerm.toLowerCase()) >= 0) {
              this.filteredproviderAdminList.data.push(item);
              break;
            }
          }
        }
        this.filteredproviderAdminList.paginator = this.paginatorFirst;
      });
    }
  }
  resetDropdowns() {
    this.service_provider_admin = undefined;
    this.service_provider = undefined;
    this.provider = undefined;
    this.serviceline = undefined;
    this.adminLevel = 'state';
    this.blockMultiple = true;
    this.clearDistrictAndBlock();
    this.editAdminLevel = 'state';
    this.edit_district = undefined;
    this.edit_block = undefined;
    this.edit_districts_array = [];
    this.edit_blocks_array = [];
    this.editBlockMultiple = true;
    this.edit_states = [];
    this.edit_districts = [];
    this.edit_blocks = [];
    this.editGroupRows = [];
  }
}
