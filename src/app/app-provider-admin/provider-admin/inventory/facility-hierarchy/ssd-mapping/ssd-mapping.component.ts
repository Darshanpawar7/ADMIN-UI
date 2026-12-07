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
import { Component, EventEmitter, OnInit, Output } from '@angular/core';
import { MatTableDataSource } from '@angular/material/table';
import { finalize, switchMap } from 'rxjs/operators';
import { FacilityMasterService } from 'src/app/core/services/inventory-services/facilitytypemaster.service';
import { ConfirmationDialogsService } from 'src/app/core/services/dialog/confirmation.service';
import { SessionStorageService } from 'Common-UI/src/registrar/services/session-storage.service';
import { SSD_DISTRICTS_SORTED } from 'src/app/core/constants/ssd-districts';

/**
 * SSD work location mapping: maps ASHAs to their SSD sub-centre and villages, and
 * ANMs / CHOs (ASHA Supervisor) to their sub-centre with its villages and ASHAs,
 * the same rows the manual Work Location Mapping screen saves.
 */
@Component({
  selector: 'app-ssd-mapping',
  templateUrl: './ssd-mapping.component.html',
  styleUrls: [
    '../../../activities/asha-ssd-sync/asha-ssd-sync.component.css',
    '../ssd-facility-sync/ssd-facility-sync.component.css',
    './ssd-mapping.component.css',
  ],
})
export class SsdMappingComponent implements OnInit {
  /** Ask the provider admin page to open another screen (e.g. '84' = SSD Facility Sync). */
  @Output() navigate = new EventEmitter<string>();

  source: 'ASHA' | 'ANM' = 'ASHA';
  readonly ssdDistricts = SSD_DISTRICTS_SORTED;
  distId = 6;
  anmDistricts: any[] = [];
  districtName = '';

  uid: any;
  services: any[] = [];
  service: any = null;
  states: any[] = [];
  providerServiceMapID: number | null = null;
  roles: any[] = [];
  ashaRoleID: number | null = null;
  anmRoleID: number | null = null;
  choRoleID: number | null = null;

  rows: any[] = [];
  summary: any = null;
  result: any = null;
  amritDistrict = '';
  dataSource = new MatTableDataSource<any>([]);
  filter = 'ALL';
  search = '';
  selected = new Set<string>();
  loading = false;
  applying = false;

  columns = [
    'select',
    'person',
    'facility',
    'villages',
    'ashas',
    'status',
    'action',
  ];

  readonly filters = [
    { key: 'ALL', label: 'All' },
    { key: 'READY', label: 'Ready to map' },
    { key: 'MAPPED', label: 'Already mapped' },
    { key: 'NO_USER', label: 'User missing' },
    { key: 'FACILITY', label: 'Sub-centre missing' },
    { key: 'NO_VILLAGES', label: 'No villages' },
    { key: 'EMP_ID', label: 'Employee ID update' },
    { key: 'INACTIVE', label: 'Inactive in SSD' },
    { key: 'OTHER', label: 'Other' },
  ];

  readonly statusLabels: { [k: string]: string } = {
    MAPPED: 'Mapped',
    READY: 'Ready to map',
    ADD_ASHAS: 'Add ASHAs',
    NO_USER: 'User not in AMRIT',
    NO_ROLE: 'Select role',
    NO_FACILITY: 'Sub-centre missing',
    AMBIGUOUS_FACILITY: 'Sub-centre ambiguous',
    NOT_SUB_CENTRE: 'Not a sub-centre',
    NO_VILLAGES: 'No villages',
    MAPPED_ELSEWHERE: 'Mapped elsewhere',
    INACTIVE: 'Inactive in SSD',
  };

  constructor(
    private facilityService: FacilityMasterService,
    private alertService: ConfirmationDialogsService,
    private sessionstorage: SessionStorageService,
  ) {}

  ngOnInit() {
    this.uid = this.sessionstorage.getItem('uid');
    this.facilityService.getSsdMapServices(this.uid).subscribe(
      (res: any) => {
        this.services = res?.data || [];
        const pref =
          this.services.find((s: any) =>
            /^flw$/i.test(String(s.serviceName)),
          ) ||
          this.services.find((s: any) => /^hwc$/i.test(String(s.serviceName)));
        if (pref) this.onService(pref);
      },
      () => this.alertService.alert('Unable to load service lines', 'error'),
    );
  }

  /* ---------------- setup ---------------- */

  setSource(src: 'ASHA' | 'ANM') {
    if (this.source === src) return;
    this.source = src;
    this.clear();
    if (src === 'ANM' && this.anmDistricts.length === 0) {
      this.facilityService.getSsdAnmDistricts().subscribe(
        (res: any) => (this.anmDistricts = res?.data?.districts || []),
        () => this.alertService.alert('Unable to load SSD districts', 'error'),
      );
    }
  }

  onService(s: any) {
    this.service = s;
    this.states = [];
    this.providerServiceMapID = null;
    this.roles = [];
    this.clear();
    if (!s) return;
    this.facilityService
      .getSsdMapStates(this.uid, s.serviceID, s.isNational)
      .subscribe((res: any) => {
        this.states = res?.data || [];
        const assam =
          this.states.find((x: any) => /assam/i.test(String(x.stateName))) ||
          (this.states.length === 1 ? this.states[0] : null);
        if (assam) this.onPsm(assam.providerServiceMapID);
      });
  }

  onPsm(psm: number | null) {
    this.providerServiceMapID = psm;
    this.roles = [];
    this.ashaRoleID = this.anmRoleID = this.choRoleID = null;
    this.clear();
    if (!psm) return;
    this.facilityService.getSsdMapRoles(psm).subscribe((res: any) => {
      this.roles = (res?.data || []).filter((r: any) => !r.deleted);
      const byName = (n: string) =>
        this.roles.find(
          (r: any) => String(r.roleName).trim().toLowerCase() === n,
        )?.roleID ?? null;
      this.ashaRoleID = byName('asha');
      this.anmRoleID = byName('asha supervisor');
      this.choRoleID = byName('asha supervisor') ?? byName('cho');
    });
  }

  get serviceID(): any {
    return this.service?.serviceID;
  }

  set serviceID(id: any) {
    this.onService(this.services.find((s: any) => s.serviceID === id) || null);
  }

  private clear() {
    this.rows = [];
    this.summary = null;
    this.result = null;
    this.selected.clear();
    this.dataSource.data = [];
  }

  private body(extra: any = {}) {
    return {
      source: this.source,
      distId: this.source === 'ASHA' ? this.distId : null,
      districtName: this.source === 'ANM' ? this.districtName : null,
      providerServiceMapID: this.providerServiceMapID,
      workingLocationID: null,
      ashaRoleID: this.ashaRoleID,
      anmRoleID: this.anmRoleID,
      choRoleID: this.choRoleID,
      ...extra,
    };
  }

  canPreview(): boolean {
    return (
      !!this.providerServiceMapID &&
      !!this.ashaRoleID &&
      (this.source === 'ASHA'
        ? !!this.distId
        : !!this.districtName && (!!this.anmRoleID || !!this.choRoleID))
    );
  }

  preview() {
    if (!this.canPreview()) {
      this.alertService.alert(
        'Select the district, service line and roles first',
        'info',
      );
      return;
    }
    this.loading = true;
    this.selected.clear();
    this.facilityService
      .previewSsdMapping(this.body())
      .pipe(finalize(() => (this.loading = false)))
      .subscribe(
        (res: any) => {
          if (res?.statusCode === 200 && res.data) {
            this.take(res.data);
          } else {
            this.alertService.alert(
              res?.errorMessage || 'Unable to load',
              'error',
            );
          }
        },
        () =>
          this.alertService.alert(
            'Unable to load the mapping preview',
            'error',
          ),
      );
  }

  private take(d: any) {
    this.rows = d.rows || [];
    this.summary = d.summary;
    this.amritDistrict = d.districtName || '';
    this.applyFilter();
  }

  /* ---------------- filters ---------------- */

  private matches(r: any, f: string): boolean {
    switch (f) {
      case 'READY':
        return r.mappable;
      case 'MAPPED':
        return r.status === 'MAPPED';
      case 'NO_USER':
        return r.status === 'NO_USER';
      case 'FACILITY':
        return (
          r.status === 'NO_FACILITY' ||
          r.status === 'AMBIGUOUS_FACILITY' ||
          r.status === 'NOT_SUB_CENTRE'
        );
      case 'NO_VILLAGES':
        return r.status === 'NO_VILLAGES';
      case 'EMP_ID':
        return r.employeeIdUpdatable;
      case 'INACTIVE':
        return r.status === 'INACTIVE';
      case 'OTHER':
        return r.status === 'MAPPED_ELSEWHERE' || r.status === 'NO_ROLE';
      default:
        return true;
    }
  }

  count(f: string): number {
    return this.rows.filter((r) => this.matches(r, f)).length;
  }

  setFilter(f: string) {
    this.filter = f;
    this.applyFilter();
  }

  applyFilter() {
    const q = (this.search || '').trim().toLowerCase();
    this.dataSource.data = this.rows.filter((r) => {
      if (!this.matches(r, this.filter)) return false;
      if (!q) return true;
      return [
        r.name,
        r.ssdId,
        r.mobile,
        r.userName,
        r.ssdFacility,
        r.facilityName,
        r.ssdBlock,
      ].some((v) => v && String(v).toLowerCase().includes(q));
    });
  }

  clearSearch() {
    this.search = '';
    this.applyFilter();
  }

  toggle(r: any, checked: boolean) {
    checked ? this.selected.add(r.ssdId) : this.selected.delete(r.ssdId);
  }

  toggleAll(checked: boolean) {
    this.dataSource.data
      .filter((r) => r.mappable)
      .forEach((r) => this.toggle(r, checked));
  }

  allSelected(): boolean {
    const m = this.dataSource.data.filter((r) => r.mappable);
    return m.length > 0 && m.every((r) => this.selected.has(r.ssdId));
  }

  get mappableCount(): number {
    return this.rows.filter((r) => r.mappable).length;
  }

  /* ---------------- apply ---------------- */

  mapOne(r: any) {
    this.apply(
      [r.ssdId],
      `Map ${r.name} (${r.kind}) to ${r.facilityName}` +
        (r.status === 'ADD_ASHAS'
          ? ` and put ${r.ashaToMap.length} ASHA(s) under her?`
          : '?'),
    );
  }

  mapSelected() {
    this.apply(
      Array.from(this.selected),
      `Map ${this.selected.size} selected?`,
    );
  }

  mapAll() {
    this.apply(
      [],
      `Map all ${this.mappableCount} ready ${this.source === 'ASHA' ? 'ASHAs' : 'ANMs / CHOs'} of ${this.amritDistrict}?`,
    );
  }

  private apply(ids: string[], question: string) {
    this.alertService.confirm('Confirm', question).subscribe((ok: boolean) => {
      if (!ok) return;
      this.applying = true;
      this.facilityService
        .applySsdMapping(this.body({ ssdIds: ids }))
        .pipe(finalize(() => (this.applying = false)))
        .subscribe(
          (res: any) => {
            if (res?.statusCode === 200 && res.data) {
              const r = res.data.result || {};
              this.alertService.alert(
                `Mapped: ${r.MAPPED || 0}, Not mapped: ${r.SKIPPED || 0}, Failed: ${r.FAILED || 0}`,
                r.FAILED > 0 ? 'warning' : 'success',
              );
              const failed = (res.data.rows || []).filter(
                (x: any) => x.result === 'FAILED',
              );
              this.preview();
              if (failed.length) {
                setTimeout(() => {
                  failed.forEach((f: any) => {
                    const row = this.rows.find((x) => x.ssdId === f.ssdId);
                    if (row) row.message = f.message;
                  });
                }, 1500);
              }
            } else {
              this.alertService.alert(
                res?.errorMessage || 'Mapping failed',
                'error',
              );
            }
          },
          () => this.alertService.alert('Mapping failed', 'error'),
        );
    });
  }

  /* ---------------- register missing users ---------------- */

  get missingUsers(): any[] {
    return this.rows.filter((r) => r.status === 'NO_USER');
  }

  registerOne(r: any, andMap: boolean) {
    this.register(
      [r],
      andMap,
      `Register ${r.kind} ${r.name} (${r.ssdId}) in AMRIT` +
        (andMap ? ' and map to the sub-centre?' : '?'),
    );
  }

  registerAllMissing() {
    const list = this.missingUsers;
    if (list.length === 0) return;
    this.register(
      list,
      false,
      `Register ${list.length} ${this.source === 'ASHA' ? 'ASHA(s)' : 'ANM / CHO(s)'} that are not in AMRIT? ` +
        'They are created like Sync ' +
        (this.source === 'ASHA' ? 'ASHA' : 'ANM / CHO') +
        ' does.',
    );
  }

  private register(list: any[], andMap: boolean, question: string) {
    this.alertService.confirm('Confirm', question).subscribe((ok: boolean) => {
      if (!ok) return;
      const ids = list.map((r) => r.ssdId);
      const sp = this.sessionstorage.getItem('service_providerID');
      const call =
        this.source === 'ASHA'
          ? this.facilityService.registerSsdAshas(this.distId, ids, sp)
          : this.facilityService.registerSsdAnms(this.districtName, ids, sp);
      this.applying = true;
      call.pipe(finalize(() => (this.applying = false))).subscribe(
        (res: any) => {
          if (res?.statusCode !== 200 || !res.data) {
            this.alertService.alert(
              res?.errorMessage || 'Registration failed',
              'error',
            );
            return;
          }
          const r = res.data.result || {};
          const done = (r.CREATED || 0) + (r.UPDATED || 0);
          const notDone = (res.data.rows || []).filter(
            (x: any) =>
              x.syncResult !== 'CREATED' && x.syncResult !== 'UPDATED',
          );
          // phone already registered as a username with another / no Employee ID
          const updatable = notDone.filter((x: any) => x.employeeIdUpdatable);
          if (updatable.length > 0) {
            this.offerEmployeeIdUpdate(updatable, andMap);
            return;
          }
          const why =
            list.length === 1 && notDone.length === 1
              ? `\n${notDone[0].message}`
              : '';
          if (andMap && done > 0) {
            this.mapAfterRegister(ids);
            return;
          }
          this.alertService.alert(
            `Registered: ${r.CREATED || 0}, Employee ID set: ${r.UPDATED || 0}, ` +
              `Not registered: ${r.SKIPPED || 0}, Failed: ${r.FAILED || 0}${why}`,
            done > 0 ? 'success' : 'warning',
          );
          this.preview();
        },
        () => this.alertService.alert('Registration failed', 'error'),
      );
    });
  }

  /** Rows whose phone is already a username: update their Employee ID instead. */
  private offerEmployeeIdUpdate(rows: any[], andMap: boolean) {
    const one = rows[0];
    const user = one.existingUserName || one.mobile;
    const q =
      rows.length === 1
        ? `Phone ${user} is already registered (Employee ID ${one.existingEmployeeId || 'blank'}). ` +
          `Update its Employee ID to ${this.idOf(one)}` +
          (andMap ? ' and map?' : '?')
        : `${rows.length} phone number(s) are already registered with another / no Employee ID. Update their Employee IDs?`;
    this.alertService
      .confirm('Already registered', q)
      .subscribe((ok: boolean) => {
        if (!ok) {
          this.preview();
          return;
        }
        this.updateIds(
          rows.map((x: any) => this.idOf(x)),
          andMap,
        );
      });
  }

  private idOf(x: any): string {
    return x.mctsId || x.empId || x.ssdId;
  }

  /** Mapping row found by phone: set the SSD id as its Employee ID. */
  updateEmployeeId(r: any) {
    this.alertService
      .confirm(
        'Confirm',
        `Set Employee ID of username ${r.userName} from ${r.employeeID || '(blank)'} to ${r.ssdId}?`,
      )
      .subscribe((ok: boolean) => {
        if (ok) this.updateIds([r.ssdId], false);
      });
  }

  private updateIds(ids: string[], andMap: boolean) {
    const sp = this.sessionstorage.getItem('service_providerID');
    const call =
      this.source === 'ASHA'
        ? this.facilityService.registerSsdAshas(this.distId, ids, sp, true)
        : this.facilityService.registerSsdAnms(
            this.districtName,
            ids,
            sp,
            true,
          );
    this.applying = true;
    call.pipe(finalize(() => (this.applying = false))).subscribe(
      (res: any) => {
        if (res?.statusCode !== 200 || !res.data) {
          this.alertService.alert(
            res?.errorMessage || 'Update failed',
            'error',
          );
          return;
        }
        const r = res.data.result || {};
        if (andMap && r.UPDATED > 0) {
          this.mapAfterRegister(ids);
          return;
        }
        const row = (res.data.rows || [])[0];
        this.alertService.alert(
          `Employee ID updated: ${r.UPDATED || 0}, Not updated: ${(r.SKIPPED || 0) + (r.FAILED || 0)}` +
            (ids.length === 1 && row && !r.UPDATED ? `\n${row.message}` : ''),
          r.UPDATED > 0 ? 'success' : 'warning',
        );
        this.preview();
      },
      () => this.alertService.alert('Update failed', 'error'),
    );
  }

  /** After registering: map the same rows right away. */
  private mapAfterRegister(ids: string[]) {
    this.applying = true;
    this.facilityService
      .previewSsdMapping(this.body())
      .pipe(
        switchMap(() =>
          this.facilityService.applySsdMapping(this.body({ ssdIds: ids })),
        ),
        finalize(() => (this.applying = false)),
      )
      .subscribe(
        (res: any) => {
          const row = (res?.data?.rows || [])[0];
          if (res?.statusCode === 200 && row?.result === 'MAPPED') {
            this.alertService.alert(
              `Registered and mapped: ${row.message}`,
              'success',
            );
          } else {
            this.alertService.alert(
              `Registered, but not mapped: ${row?.message || res?.errorMessage || ''}`,
              'warning',
            );
          }
          this.preview();
        },
        () => {
          this.alertService.alert('Registered, but mapping failed', 'warning');
          this.preview();
        },
      );
  }

  openFacilitySync() {
    this.navigate.emit('84');
  }

  /* ---------------- view helpers ---------------- */

  pillClass(s: string): string {
    switch (s) {
      case 'MAPPED':
        return 'pill-ok';
      case 'READY':
        return 'pill-info';
      case 'ADD_ASHAS':
        return 'pill-violet';
      case 'MAPPED_ELSEWHERE':
      case 'NO_ROLE':
      case 'INACTIVE':
        return 'pill-muted';
      default:
        return 'pill-warn';
    }
  }

  statusIcon(s: string): string {
    switch (s) {
      case 'MAPPED':
        return 'check_circle';
      case 'READY':
        return 'add_location_alt';
      case 'ADD_ASHAS':
        return 'group_add';
      case 'NO_USER':
        return 'person_off';
      case 'NO_VILLAGES':
        return 'wrong_location';
      case 'MAPPED_ELSEWHERE':
        return 'swap_horiz';
      case 'INACTIVE':
        return 'pause_circle';
      default:
        return 'domain_disabled';
    }
  }

  initials(name: string): string {
    const parts = String(name || '')
      .replace(/^(dr|mrs|ms|miss|mr|smt|shri)\.?\s+/i, '')
      .split(/\s+/)
      .filter((p) => p);
    return (
      (parts[0]?.[0] || '') +
      (parts.length > 1 ? parts[parts.length - 1][0] : '')
    ).toUpperCase();
  }
}
