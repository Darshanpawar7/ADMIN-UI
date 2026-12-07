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
import { Component, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { MatPaginator } from '@angular/material/paginator';
import { MatTableDataSource } from '@angular/material/table';
import { forkJoin, of, Subject } from 'rxjs';
import { switchMap, takeUntil } from 'rxjs/operators';
import { SessionStorageService } from 'Common-UI/src/registrar/services/session-storage.service';
import { ConfirmationDialogsService } from 'src/app/core/services/dialog/confirmation.service';
import { WorkLocationMapping } from '../services/work-location-mapping.service';
import {
  Camp,
  campLabel,
  replyList,
} from '../employee-master-new/clinical-specialist.model';

/** Block and TU come from Nikshay, which only Stop TB uses. */
const STOP_TB = 'Stop TB';

/**
 * AMRIT's m_state spells this "Chattisgarh"; Nikshay spells it
 * "Chhattisgarh". Same alias as Work Location Mapping.
 */
const STATE_NAME_ALIASES: Record<string, string> = {
  chattisgarh: 'chhattisgarh',
};

function normaliseStateName(name: string): string {
  const n = (name || '').trim().toLowerCase();
  return STATE_NAME_ALIASES[n] || n;
}

/** Splits a saved comma-joined ID list ("101,102") into numbers. */
function splitIDs(value: any): number[] {
  return String(value ?? '')
    .split(',')
    .map((id) => parseInt(id, 10))
    .filter((id) => !isNaN(id));
}

/** One active mapping of a clinical specialist, as listed. */
export interface ClinicalSpecialistMapping {
  uSRMappingID: any;
  userID: any;
  userName: string;
  realName: string;
  serviceID: any;
  serviceName: string;
  stateID: any;
  stateName: string;
  districtName: string;
  blockID: any;
  blockName: string;
  providerServiceMapID: any;
  roleID: any;
  roleName: string;
  /** The saved camps (vans). */
  camps: Camp[];
}

/**
 * "Clinical Specialist Work Location Mapping": lists clinical specialists'
 * mappings; Create and Edit use Work Location Mapping's User, Serviceline,
 * State, District, Block and TU, then Camps and Role, and save through the
 * same work-location save and update APIs.
 */
@Component({
  selector: 'app-clinical-specialist-work-location-mapping',
  templateUrl: './clinical-specialist-work-location-mapping.component.html',
  styleUrls: ['./clinical-specialist-work-location-mapping.component.css'],
})
export class ClinicalSpecialistWorkLocationMappingComponent
  implements OnInit, OnDestroy
{
  readonly campLabel = campLabel;
  readonly displayedColumns = [
    'sno',
    'userName',
    'serviceline',
    'state',
    'district',
    'block',
    'role',
    'edit',
  ];

  /** The listing, or the create/edit form. */
  mode: 'list' | 'form' = 'list';
  /** The mapping being edited; null when creating. */
  editing: ClinicalSpecialistMapping | null = null;
  mappings = new MatTableDataSource<ClinicalSpecialistMapping>([]);
  private mappedRows: any[] = [];

  @ViewChild(MatPaginator) set paginator(paginator: MatPaginator) {
    if (paginator) {
      this.mappings.paginator = paginator;
    }
  }

  serviceProviderID: any;
  userID: any;
  createdBy: any;

  users: any[] = [];
  services: any[] = [];
  states: any[] = [];
  districts: any[] = [];
  tus: any[] = [];
  camps: Camp[] = [];
  roles: any[] = [];

  userSearch = '';
  saving = false;

  form!: FormGroup;

  private nikshayStates: any[] | null = null;
  private readonly destroy$ = new Subject<void>();

  constructor(
    private fb: FormBuilder,
    private sessionstorage: SessionStorageService,
    private alertService: ConfirmationDialogsService,
    private workLocationService: WorkLocationMapping,
  ) {}

  get filteredUsers(): any[] {
    const term = this.userSearch.trim().toLowerCase();
    if (!term) {
      return this.users;
    }
    return this.users.filter((user) =>
      this.userLabel(user).toLowerCase().includes(term),
    );
  }

  ngOnInit() {
    this.serviceProviderID = this.sessionstorage.getItem('service_providerID');
    this.userID = this.sessionstorage.getItem('uid');
    this.createdBy = this.sessionstorage.getItem('uname');
    this.form = this.fb.group({
      user: [null, Validators.required],
      service: [null, Validators.required],
      state: [null, Validators.required],
      district: [null, Validators.required],
      block: [null],
      tus: [[], Validators.required],
      // Camps: the picked Stop TB teams (vans).
      vanIDs: [[], Validators.required],
      role: [null, Validators.required],
    });
    this.loadUsers();
    this.loadServices();
    this.loadMappings();
  }

  ngOnDestroy() {
    this.destroy$.next();
    this.destroy$.complete();
  }

  userLabel(user: any): string {
    const name = `${user.firstName || ''} ${user.lastName || ''}`.trim();
    return `${name} [${user.userName}]`;
  }

  private loadUsers() {
    this.workLocationService
      .getUserName(this.serviceProviderID)
      .pipe(takeUntil(this.destroy$))
      .subscribe(
        // Only clinical specialists are mapped here.
        (res: any) => {
          this.users = (res?.data ?? []).filter(
            (user: any) => user.isClinicianSpecialist === true,
          );
          this.refreshList();
        },
        () => this.alertService.alert('Failed to load users', 'error'),
      );
  }

  private loadMappings() {
    this.workLocationService
      .getMappedWorkLocationList(this.serviceProviderID)
      .pipe(takeUntil(this.destroy$))
      .subscribe(
        (res: any) => {
          this.mappedRows = res?.data ?? [];
          this.refreshList();
        },
        () => this.alertService.alert('Failed to load work locations', 'error'),
      );
  }

  /** The clinical specialists' active mappings, one row per mapping. */
  private refreshList() {
    const specialists = new Map<any, any>(
      this.users.map((user) => [user.userID, user]),
    );
    this.mappings.data = this.mappedRows
      .filter(
        (row: any) =>
          (specialists.has(row.userID) || row.isClinicianSpecialist === true) &&
          !row.userServciceRoleDeleted &&
          !row.userDeleted &&
          !row.providerServiceMappingDeleted,
      )
      .map((row: any) => {
        const user = specialists.get(row.userID) ?? row;
        return {
          uSRMappingID: row.uSRMappingID,
          userID: row.userID,
          userName: row.userName,
          realName:
            `${user.firstName || ''} ${user.lastName || ''}`.trim() ||
            (row.name || '').replace(/\s+/g, ' ').trim(),
          serviceID: row.serviceID,
          serviceName: row.serviceName,
          stateID: row.stateID,
          stateName: row.stateName,
          districtName: row.workingDistrictName,
          blockID: row.blockID,
          blockName: row.blockName,
          providerServiceMapID: row.providerServiceMapID,
          roleID: row.roleID,
          roleName: row.roleName,
          camps: Array.isArray(row.camps) ? row.camps : [],
        };
      });
  }

  filterList(term: string) {
    this.mappings.filter = term.trim().toLowerCase();
  }

  createNew() {
    this.clear();
    this.editing = null;
    this.setCampsRequired(true);
    this.mode = 'form';
  }

  /** Camps are required on Create, optional on Edit. */
  private setCampsRequired(required: boolean) {
    const camps = this.form.get('vanIDs');
    camps?.setValidators(required ? Validators.required : null);
    camps?.updateValueAndValidity();
  }

  showList() {
    this.clear();
    this.editing = null;
    // The search box is recreated empty, so drop its old filter too.
    this.mappings.filter = '';
    this.mode = 'list';
  }

  /** Opens the create form, filled with the mapping's saved values. */
  edit(mapping: ClinicalSpecialistMapping) {
    this.createNew();
    this.editing = mapping;
    this.setCampsRequired(false);
    const user = this.users.find((u) => u.userID === mapping.userID);
    const service = this.services.find(
      (item) => item.serviceID === mapping.serviceID,
    );
    if (!user || !service) {
      this.alertService.alert('Could not load this mapping for edit', 'error');
      this.showList();
      return;
    }
    this.form.patchValue({ user, service });
    this.form.get('user')?.disable();

    forkJoin({
      states: this.workLocationService.getStates(
        this.userID,
        service.serviceID,
        service.isNational,
      ),
      saved: this.workLocationService.getNikshayUserMappingData(
        mapping.uSRMappingID,
      ),
      nikshayStates: this.nikshayStates
        ? of({ data: this.nikshayStates })
        : this.workLocationService.getNikshayStates(),
    })
      .pipe(
        switchMap(({ states, saved, nikshayStates }: any) => {
          this.states = states?.data ?? [];
          this.nikshayStates = nikshayStates?.data ?? [];
          const state = this.states.find(
            (item) => item.stateID === mapping.stateID,
          );
          const name = normaliseStateName(state?.stateName);
          const nikshayState = (this.nikshayStates ?? []).find(
            (item: any) => normaliseStateName(item.stateName) === name,
          );
          // Stop TB keeps the Nikshay district ID in DistrictID.
          const districtID = parseInt(saved?.data?.districtID, 10);
          return forkJoin({
            state: of(state),
            districts: nikshayState
              ? this.workLocationService.getNikshayDistricts(
                  nikshayState.nikshayStateID,
                )
              : of({ data: [] }),
            tus: isNaN(districtID)
              ? of({ data: [] })
              : this.workLocationService.getNikshayTUs(districtID),
            roles: state
              ? this.workLocationService.getAllRoles(state.providerServiceMapID)
              : of({ data: [] }),
            camps: state
              ? this.workLocationService.getStopTBTeams(
                  state.stateID,
                  this.serviceProviderID,
                )
              : of({ data: [] }),
            districtID: of(districtID),
            tuIDs: of(splitIDs(saved?.data?.nikshayTUID)),
          });
        }),
        takeUntil(this.destroy$),
      )
      .subscribe(
        (loaded: any) => {
          if (this.editing !== mapping) {
            return;
          }
          this.districts = loaded.districts?.data ?? [];
          this.tus = loaded.tus?.data ?? [];
          this.roles = loaded.roles?.data ?? [];
          // The saved camps come with the mapping (getUserRoleMapped's
          // "camps"); keep any the state's team list no longer offers.
          const savedCamps = mapping.camps;
          this.camps = [...replyList<Camp>(loaded.camps), ...savedCamps].filter(
            (camp, i, all) =>
              all.findIndex((other) => other.vanID === camp.vanID) === i,
          );
          const vanIDs = savedCamps.map((camp) => camp.vanID);
          this.form.patchValue({
            state: loaded.state ?? null,
            district:
              this.districts.find(
                (item) => item.nikshayDistrictID === loaded.districtID,
              ) ?? null,
            block:
              this.tus.find(
                (tu) => tu.nikshayTUID === Number(mapping.blockID),
              ) ?? null,
            tus: this.tus.filter((tu) => loaded.tuIDs.includes(tu.nikshayTUID)),
            vanIDs,
            role:
              this.roles.find((item) => item.roleID === mapping.roleID) ?? null,
          });
        },
        () =>
          this.alertService.alert(
            'Could not load this mapping for edit',
            'error',
          ),
      );
  }

  private loadServices() {
    this.workLocationService
      .getServices(this.userID)
      .pipe(takeUntil(this.destroy$))
      .subscribe(
        (res: any) =>
          (this.services = (res?.data ?? []).filter(
            (service: any) => service.serviceName === STOP_TB,
          )),
        () => this.alertService.alert('Failed to load services', 'error'),
      );
  }

  onServiceChange() {
    this.resetFrom('state');
    this.states = [];
    const service = this.form.value.service;
    if (!service) {
      return;
    }
    this.workLocationService
      .getStates(this.userID, service.serviceID, service.isNational)
      .pipe(takeUntil(this.destroy$))
      .subscribe(
        (res: any) => {
          if (this.form.value.service === service) {
            this.states = res?.data ?? [];
          }
        },
        () => this.alertService.alert('Failed to load states', 'error'),
      );
  }

  onStateChange() {
    this.resetFrom('district');
    this.districts = [];
    this.camps = [];
    this.roles = [];
    const state = this.form.value.state;
    if (!state) {
      return;
    }
    this.loadNikshayDistricts(state);
    this.loadCamps(state);
    this.loadRoles(state);
  }

  /** Nikshay's districts for the AMRIT state, matched by name. */
  private loadNikshayDistricts(state: any) {
    const resolve = (nikshayStates: any[]) => {
      const name = normaliseStateName(state.stateName);
      const nikshayState = nikshayStates.find(
        (s: any) => normaliseStateName(s.stateName) === name,
      );
      if (!nikshayState) {
        this.alertService.alert(
          `"${state.stateName}" is not yet in Nikshay's location master — districts unavailable until it's imported.`,
          'error',
        );
        return;
      }
      this.workLocationService
        .getNikshayDistricts(nikshayState.nikshayStateID)
        .pipe(takeUntil(this.destroy$))
        .subscribe(
          (res: any) => {
            if (this.form.value.state === state) {
              this.districts = res?.data ?? [];
            }
          },
          () =>
            this.alertService.alert(
              'Failed to load Nikshay districts',
              'error',
            ),
        );
    };

    if (this.nikshayStates) {
      resolve(this.nikshayStates);
      return;
    }
    this.workLocationService
      .getNikshayStates()
      .pipe(takeUntil(this.destroy$))
      .subscribe(
        (res: any) => {
          this.nikshayStates = res?.data ?? [];
          resolve(this.nikshayStates ?? []);
        },
        () => this.alertService.alert('Failed to load Nikshay states', 'error'),
      );
  }

  /** The state's camps: its Stop TB teams (MMU vans), stoptb/team/vans. */
  private loadCamps(state: any) {
    this.workLocationService
      .getStopTBTeams(state.stateID, this.serviceProviderID)
      .pipe(takeUntil(this.destroy$))
      .subscribe(
        (res: any) => {
          if (this.form.value.state === state) {
            this.camps = replyList<Camp>(res);
          }
        },
        () => this.alertService.alert('Failed to load camps', 'error'),
      );
  }

  private loadRoles(state: any) {
    this.workLocationService
      .getAllRoles(state.providerServiceMapID)
      .pipe(takeUntil(this.destroy$))
      .subscribe(
        (res: any) => {
          if (this.form.value.state === state) {
            this.roles = res?.data ?? [];
          }
        },
        () => this.alertService.alert('Failed to load roles', 'error'),
      );
  }

  onDistrictChange() {
    this.form.patchValue({ block: null, tus: [] });
    this.tus = [];
    const district = this.form.value.district;
    if (!district) {
      return;
    }
    this.workLocationService
      .getNikshayTUs(district.nikshayDistrictID)
      .pipe(takeUntil(this.destroy$))
      .subscribe(
        (res: any) => {
          if (this.form.value.district === district) {
            this.tus = res?.data ?? [];
          }
        },
        () => this.alertService.alert('Failed to load Nikshay TUs', 'error'),
      );
  }

  /** As in Work Location Mapping, picking a Block also ticks it under TU. */
  onBlockChange() {
    const block = this.form.value.block;
    const tus: any[] = this.form.value.tus ?? [];
    if (block && !tus.some((tu) => tu.nikshayTUID === block.nikshayTUID)) {
      this.form.patchValue({ tus: [...tus, block] });
    }
  }

  /** Clears the given control and every control after it. */
  private resetFrom(control: 'state' | 'district') {
    const order = ['state', 'district', 'block', 'tus', 'vanIDs', 'role'];
    const empty: Record<string, any> = {
      state: null,
      district: null,
      block: null,
      tus: [],
      vanIDs: [],
      role: null,
    };
    const patch: Record<string, any> = {};
    for (const name of order.slice(order.indexOf(control))) {
      patch[name] = empty[name];
    }
    this.form.patchValue(patch);
    this.tus = [];
  }

  private selection() {
    const { user, state, district, block, tus, vanIDs, role } =
      this.form.getRawValue();
    const tuList: any[] = tus ?? [];
    // Block is a single legacy field: the TU picked under Block, else the first TU.
    const blockTU = block ?? tuList[0] ?? null;
    return { user, state, district, role, tuList, blockTU, vanIDs };
  }

  /** Edit: the in-place update Work Location Mapping sends for Stop TB. */
  private buildUpdate(mapping: ClinicalSpecialistMapping) {
    const { state, district, role, tuList, blockTU, vanIDs } = this.selection();
    return {
      uSRMappingID: mapping.uSRMappingID,
      userID: mapping.userID,
      roleID: role.roleID,
      providerServiceMapID: state.providerServiceMapID,
      workingLocationID: null,
      stateID: state.stateID ?? null,
      districtID: district.nikshayDistrictID ?? null,
      blockID: blockTU?.nikshayTUID ?? null,
      blockName: blockTU?.tUName ?? null,
      villageID: null,
      villageName: null,
      nikshayTUID: tuList.map((tu) => tu.nikshayTUID).join(',') || null,
      nikshayFacilityID: null,
      vanIDs: vanIDs ?? [],
      modifiedBy: this.createdBy,
    };
  }

  /** The work-location save request, as Work Location Mapping sends for Stop TB. */
  private buildRequest() {
    const { user, state, district, role, tuList, blockTU, vanIDs } =
      this.selection();
    return [
      {
        previleges: [
          {
            ID: [
              {
                roleID: role.roleID,
                teleConsultation: null,
                inbound: null,
                outbound: null,
              },
            ],
            providerServiceMapID: state.providerServiceMapID,
            workingLocationID: null,
            stateID: state.stateID ?? null,
            // Holds the Nikshay district ID for Stop TB.
            districtID: district.nikshayDistrictID ?? null,
            blockID: blockTU?.nikshayTUID ?? null,
            blockName: blockTU?.tUName ?? null,
            villageID: null,
            villageName: null,
            facilityID: null,
            nikshayTUID: tuList.map((tu) => tu.nikshayTUID).join(',') || null,
            nikshayFacilityID: null,
            vanIDs: vanIDs ?? [],
          },
        ],
        userID: user.userID,
        createdBy: this.createdBy,
        serviceProviderID: this.serviceProviderID,
      },
    ];
  }

  save() {
    if (this.form.invalid || this.saving) {
      this.form.markAllAsTouched();
      return;
    }
    this.saving = true;
    const request = this.editing
      ? this.workLocationService.UpdateWorkLocationMapping(
          this.buildUpdate(this.editing),
        )
      : this.workLocationService.SaveWorkLocationMapping(this.buildRequest());
    const message = this.editing
      ? 'Mapping updated successfully'
      : 'Mapping saved successfully';
    request.pipe(takeUntil(this.destroy$)).subscribe(
      (res: any) => {
        this.saving = false;
        // The Admin API reports some failures as HTTP 200 with another
        // statusCode in the body.
        if (typeof res?.statusCode === 'number' && res.statusCode !== 200) {
          this.alertService.alert(
            res.errorMessage || 'Failed to save work location mapping',
            'error',
          );
          return;
        }
        this.alertService.alert(message, 'success');
        this.showList();
        this.loadMappings();
      },
      () => {
        this.saving = false;
        this.alertService.alert(
          'Failed to save work location mapping',
          'error',
        );
      },
    );
  }

  private clear() {
    this.form.get('user')?.enable();
    this.form.reset({ tus: [], vanIDs: [] });
    this.states = [];
    this.districts = [];
    this.tus = [];
    this.camps = [];
    this.roles = [];
  }
}
