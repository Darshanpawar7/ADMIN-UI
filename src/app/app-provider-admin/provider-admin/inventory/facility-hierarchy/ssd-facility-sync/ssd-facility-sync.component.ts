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
import { Component, OnInit } from '@angular/core';
import { MatTableDataSource } from '@angular/material/table';
import { Observable, forkJoin, from, of } from 'rxjs';
import {
  catchError,
  concatMap,
  finalize,
  map,
  switchMap,
  toArray,
} from 'rxjs/operators';
import { FacilityMasterService } from 'src/app/core/services/inventory-services/facilitytypemaster.service';
import { dataService } from 'src/app/core/services/dataService/data.service';
import { ConfirmationDialogsService } from 'src/app/core/services/dialog/confirmation.service';

/** Words that name a facility type, ignored when comparing names loosely. */
/** SSD spellings of a sub-centre. */
const TYPE_ALIASES: { [k: string]: string } = {
  shc: 'sc',
  msc: 'sc',
  hsc: 'sc',
};

const TYPE_WORDS = new Set([
  'shc',
  'msc',
  'sc',
  'hsc',
  'phc',
  'mphc',
  'bphc',
  'chc',
  'uphc',
  'uchc',
  'sd',
  'sdch',
  'fru',
  'dh',
  'aam',
  'hwc',
  'sub',
  'centre',
  'center',
  'health',
  'notional',
]);

const SSD_PAGE_SIZE = 500;

interface BlockGroup {
  ssdBlock: string;
  blockID: number | null;
  facilities: any[];
}

interface FacilityRow {
  key: string;
  level: 'FACILITY' | 'SUB';
  ssdBlock: string;
  ssdName: string;
  parentKey: string | null;
  ashaCount: number;
  facilityTypeID: number | null;
  matchedFacilityID: number | null;
  matchType: 'EXACT' | 'POSSIBLE' | 'CREATED' | 'NONE';
  /** Facility rows only: optional parent picked by the user. */
  parentFacilityID: number | null;
  message: string;
}

/**
 * SSD Facility Sync: reads the ASHA list of a district from the SSD portal,
 * takes its Block → Health Facility → Sub-facility combinations, compares them
 * with the AMRIT facility master (state → district → block) and creates the
 * missing ones with the existing createFacilityWithHierarchy API.
 */
@Component({
  selector: 'app-ssd-facility-sync',
  templateUrl: './ssd-facility-sync.component.html',
  styleUrls: [
    '../../../activities/asha-ssd-sync/asha-ssd-sync.component.css',
    './ssd-facility-sync.component.css',
  ],
})
export class SsdFacilitySyncComponent implements OnInit {
  /** Where the facility names come from: SSD ASHA list or SSD ANM / CHO list. */
  source: 'ASHA' | 'ANM' = 'ASHA';
  distId = 6;
  anmDistricts: any[] = [];
  anmDistrictName = '';
  stateName = 'Assam';
  state: any = null;
  districts: any[] = [];
  districtID: number | null = null;
  ssdDistrictName = '';
  blocks: any[] = [];
  facilityTypes: any[] = [];
  maxLevel = 5;

  groups: BlockGroup[] = [];
  rows: FacilityRow[] = [];
  dataSource = new MatTableDataSource<FacilityRow>([]);
  filter = 'ALL';
  search = '';
  showBlocks = false;
  onlyUnmapped = false;

  readonly filters = [
    { key: 'ALL', label: 'All' },
    { key: 'MISSING', label: 'Not in system' },
    { key: 'IN_SYSTEM', label: 'In system' },
    { key: 'POSSIBLE', label: 'Possible match' },
    { key: 'BLOCK_NOT_MAPPED', label: 'Block not mapped' },
  ];
  selected = new Set<string>();

  /** SSD rows: { block, facility, subFacility } with ASHA counts. */
  private ssdUnits: { block: string; facility: string; sub: string }[] = [];

  loading = false;
  creating = false;
  progress = '';

  /** Table columns. */
  columns = [
    'select',
    'facility',
    'block',
    'count',
    'existing',
    'type',
    'status',
    'action',
  ];

  displayedColumns = [
    'select',
    'level',
    'block',
    'ssdName',
    'ashaCount',
    'existing',
    'facilityType',
    'status',
    'action',
  ];

  constructor(
    private facilityService: FacilityMasterService,
    private dataSvc: dataService,
    private alertService: ConfirmationDialogsService,
  ) {}

  ngOnInit() {
    this.facilityService.getAllStates(1).subscribe((res: any) => {
      const states = res?.data || [];
      this.state =
        states.find(
          (s: any) => this.norm(s.stateName) === this.norm(this.stateName),
        ) || null;
      if (!this.state) {
        this.alertService.alert(`State ${this.stateName} not found`, 'error');
        return;
      }
      this.facilityService
        .getDistricts(this.state.stateID)
        .subscribe((r: any) => (this.districts = r?.data || []));
      this.facilityService
        .getFacilityTypesByState(this.state.stateID)
        .subscribe((r: any) => {
          this.facilityTypes = (r?.data || []).filter((t: any) => !t.deleted);
          const levels = this.facilityTypes
            .map((t: any) => t.levelValue)
            .filter((v: any) => v !== null && v !== undefined);
          this.maxLevel = levels.length ? Math.max(...levels) : 5;
        });
    });
  }

  /* ------------------------------------------------------------------ */
  /* Fetch SSD + match                                                    */
  /* ------------------------------------------------------------------ */

  fetch() {
    if (!this.state) {
      this.alertService.alert('State master not loaded yet', 'info');
      return;
    }
    if (this.source === 'ANM') {
      this.fetchAnm();
      return;
    }
    if (!this.distId || this.distId < 1) {
      this.alertService.alert('Enter the SSD district ID', 'info');
      return;
    }
    this.loading = true;
    this.progress = 'Reading SSD page 1…';
    this.selected.clear();
    this.facilityService
      .getSsdAshaList(this.distId, 1, SSD_PAGE_SIZE)
      .pipe(
        switchMap((first: any) => {
          if (first?.statusCode !== 200 || !first.data) {
            throw new Error(first?.errorMessage || 'Unable to fetch SSD data');
          }
          const total = first.data.totalPages || 1;
          const rest = [];
          for (let p = 2; p <= total; p++) rest.push(p);
          return from(rest).pipe(
            concatMap((p) => {
              this.progress = `Reading SSD page ${p} of ${total}…`;
              return this.facilityService.getSsdAshaList(
                this.distId,
                p,
                SSD_PAGE_SIZE,
              );
            }),
            toArray(),
            map((others: any[]) => [first, ...others]),
          );
        }),
        finalize(() => {
          this.loading = false;
          this.progress = '';
        }),
      )
      .subscribe(
        (pages: any[]) => {
          const units: { block: string; facility: string; sub: string }[] = [];
          for (const pg of pages) {
            if (pg?.statusCode !== 200 || !pg.data) continue;
            this.ssdDistrictName = pg.data.districtName || this.ssdDistrictName;
            for (const r of pg.data.rows || []) {
              units.push({
                block: this.clean(r.bphcName),
                facility: this.clean(r.healthFacility),
                sub: this.clean(r.healthSubfacility),
              });
            }
          }
          this.useUnits(units);
        },
        (err: any) =>
          this.alertService.alert(
            err?.message || 'Unable to fetch SSD data',
            'error',
          ),
      );
  }

  /** SSD units loaded: match the district, then blocks and facilities. */
  private useUnits(units: { block: string; facility: string; sub: string }[]) {
    this.ssdUnits = units;
    const n = this.norm(this.ssdDistrictName);
    const d =
      this.districts.find((x: any) => this.norm(x.districtName) === n) ||
      this.districts.find(
        (x: any) =>
          n &&
          (this.norm(x.districtName).startsWith(n) ||
            n.startsWith(this.norm(x.districtName))),
      );
    this.districtID = d ? d.districtID : null;
    if (this.districtID) {
      this.loadBlocks();
    } else {
      this.blocks = [];
      this.groups = [];
      this.buildRows();
      this.alertService.alert(
        `District "${this.ssdDistrictName}" from SSD is not in the district master. Select the district.`,
        'info',
      );
    }
  }

  /** Source switched: reset, and load the ANM / CHO district list once. */
  setSource(src: 'ASHA' | 'ANM') {
    if (this.source === src) return;
    this.source = src;
    this.ssdUnits = [];
    this.groups = [];
    this.rows = [];
    this.selected.clear();
    this.ssdDistrictName = '';
    this.applyFilter();
    if (src === 'ANM' && this.anmDistricts.length === 0) {
      this.loading = true;
      this.facilityService
        .getSsdAnmDistricts()
        .pipe(finalize(() => (this.loading = false)))
        .subscribe(
          (res: any) => (this.anmDistricts = res?.data?.districts || []),
          () =>
            this.alertService.alert('Unable to load SSD districts', 'error'),
        );
    }
  }

  /** ANM / CHO list of the district: its block + facility (no sub-facility level). */
  private fetchAnm() {
    if (!this.anmDistrictName) {
      this.alertService.alert('Select the district', 'info');
      return;
    }
    this.loading = true;
    this.progress = 'Reading SSD ANM / CHO list…';
    this.selected.clear();
    const name = this.anmDistrictName;
    this.facilityService
      .getSsdAnmList(name, 1, SSD_PAGE_SIZE)
      .pipe(
        switchMap((first: any) => {
          if (first?.statusCode !== 200 || !first.data) {
            throw new Error(first?.errorMessage || 'Unable to fetch SSD data');
          }
          const total = first.data.totalPages || 1;
          const rest = [];
          for (let p = 2; p <= total; p++) rest.push(p);
          return from(rest).pipe(
            concatMap((p) =>
              this.facilityService.getSsdAnmList(name, p, SSD_PAGE_SIZE),
            ),
            toArray(),
            map((others: any[]) => [first, ...others]),
          );
        }),
        finalize(() => {
          this.loading = false;
          this.progress = '';
        }),
      )
      .subscribe(
        (pages: any[]) => {
          const units: { block: string; facility: string; sub: string }[] = [];
          for (const pg of pages) {
            if (pg?.statusCode !== 200 || !pg.data) continue;
            for (const r of pg.data.rows || []) {
              units.push({
                block: this.clean(r.bphcName),
                facility: this.clean(r.facilityName),
                sub: '',
              });
            }
          }
          this.ssdDistrictName = name;
          this.useUnits(units);
        },
        (err: any) =>
          this.alertService.alert(
            err?.message || 'Unable to fetch SSD data',
            'error',
          ),
      );
  }

  /** Possible parents for a facility row: facilities of its block (not itself). */
  parentOptions(r: FacilityRow): any[] {
    return (this.group(r)?.facilities || []).filter(
      (f: any) => f.facilityID !== r.matchedFacilityID,
    );
  }

  /** District chosen (or auto-matched): load its blocks and map SSD blocks. */
  loadBlocks() {
    if (!this.districtID) return;
    this.loading = true;
    this.facilityService
      .getTaluks(this.districtID)
      .pipe(finalize(() => (this.loading = false)))
      .subscribe((res: any) => {
        this.blocks = res?.data || [];
        const names = Array.from(new Set(this.ssdUnits.map((u) => u.block)));
        this.groups = names
          .filter((n) => !!n)
          .sort()
          .map((n) => {
            const b = this.blocks.find(
              (x: any) => this.blockKey(x.blockName) === this.blockKey(n),
            );
            return {
              ssdBlock: n,
              blockID: b ? b.blockID : null,
              facilities: [],
            };
          });
        this.showBlocks = this.groups.some((g) => !g.blockID);
        this.onlyUnmapped = this.showBlocks;
        this.loadFacilities(this.groups.filter((g) => g.blockID));
      });
  }

  /** Block mapping changed for one SSD block. */
  onBlockChange(g: BlockGroup) {
    g.facilities = [];
    this.loadFacilities(g.blockID ? [g] : []);
  }

  private loadFacilities(groups: BlockGroup[]) {
    if (groups.length === 0) {
      this.buildRows();
      return;
    }
    this.loading = true;
    forkJoin(
      groups.map((g) =>
        this.facilityService.getAllFacilitiesByBlock(g.blockID as number).pipe(
          map((r: any) => (r?.data || []).filter((f: any) => !f.deleted)),
          catchError(() => of([])),
        ),
      ),
    )
      .pipe(finalize(() => (this.loading = false)))
      .subscribe((lists: any[]) => {
        groups.forEach((g, i) => (g.facilities = lists[i]));
        this.buildRows();
      });
  }

  private buildRows() {
    const old = new Map(this.rows.map((r) => [r.key, r]));
    const rows: FacilityRow[] = [];
    const counts = new Map<string, number>();
    for (const u of this.ssdUnits) {
      if (!u.block || !u.facility) continue;
      const fKey = this.key(u.block, u.facility);
      counts.set(fKey, (counts.get(fKey) || 0) + 1);
      if (u.sub && this.norm(u.sub) !== this.norm(u.facility)) {
        const sKey = fKey + '|' + this.norm(u.sub);
        counts.set(sKey, (counts.get(sKey) || 0) + 1);
      }
    }
    const seen = new Set<string>();
    const units = [...this.ssdUnits].sort((a, b) =>
      (a.block + a.facility + a.sub).localeCompare(
        b.block + b.facility + b.sub,
      ),
    );
    for (const u of units) {
      if (!u.block || !u.facility) continue;
      const g = this.groups.find((x) => x.ssdBlock === u.block);
      const fKey = this.key(u.block, u.facility);
      if (!seen.has(fKey)) {
        seen.add(fKey);
        rows.push(
          this.makeRow(
            fKey,
            'FACILITY',
            u.block,
            u.facility,
            null,
            counts,
            g,
            old,
          ),
        );
      }
      if (u.sub && this.norm(u.sub) !== this.norm(u.facility)) {
        const sKey = fKey + '|' + this.norm(u.sub);
        if (!seen.has(sKey)) {
          seen.add(sKey);
          rows.push(
            this.makeRow(sKey, 'SUB', u.block, u.sub, fKey, counts, g, old),
          );
        }
      }
    }
    this.rows = rows;
    this.selected.clear();
    this.applyFilter();
  }

  private makeRow(
    key: string,
    level: 'FACILITY' | 'SUB',
    block: string,
    name: string,
    parentKey: string | null,
    counts: Map<string, number>,
    g: BlockGroup | undefined,
    old: Map<string, FacilityRow>,
  ): FacilityRow {
    const prev = old.get(key);
    const facilities = g?.blockID ? g.facilities : [];
    const exact = facilities.find(
      (f: any) => this.norm(f.facilityName) === this.norm(name),
    );
    let matchType: FacilityRow['matchType'] = 'NONE';
    let matched: any = exact;
    if (exact) {
      matchType = 'EXACT';
    } else {
      const core = this.core(name);
      const loose = core
        ? facilities.filter((f: any) => this.core(f.facilityName) === core)
        : [];
      if (loose.length === 1) {
        matched = loose[0];
        matchType = 'POSSIBLE';
      }
    }
    return {
      key,
      level,
      ssdBlock: block,
      ssdName: name,
      parentKey,
      ashaCount: counts.get(key) || 0,
      facilityTypeID:
        prev?.facilityTypeID ??
        (matched ? matched.facilityTypeID : this.guessType(name, level)),
      matchedFacilityID: matched ? matched.facilityID : null,
      matchType,
      parentFacilityID: prev?.parentFacilityID ?? null,
      message: '',
    };
  }

  /* ------------------------------------------------------------------ */
  /* Table helpers                                                        */
  /* ------------------------------------------------------------------ */

  group(r: FacilityRow): BlockGroup | undefined {
    return this.groups.find((g) => g.ssdBlock === r.ssdBlock);
  }

  blockName(r: FacilityRow): string {
    const g = this.group(r);
    const b = g?.blockID
      ? this.blocks.find((x: any) => x.blockID === g.blockID)
      : null;
    return b ? b.blockName : '';
  }

  parentRow(r: FacilityRow): FacilityRow | undefined {
    return r.parentKey
      ? this.rows.find((x) => x.key === r.parentKey)
      : undefined;
  }

  status(r: FacilityRow): string {
    if (!this.group(r)?.blockID) return 'BLOCK_NOT_MAPPED';
    if (r.matchedFacilityID) {
      return r.matchType === 'CREATED'
        ? 'CREATED'
        : r.matchType === 'POSSIBLE'
          ? 'POSSIBLE'
          : 'IN_SYSTEM';
    }
    return 'MISSING';
  }

  readonly statusLabels: { [k: string]: string } = {
    IN_SYSTEM: 'In system',
    POSSIBLE: 'Possible match - check',
    CREATED: 'Created',
    MISSING: 'Not in system',
    BLOCK_NOT_MAPPED: 'Block not mapped',
  };

  badgeClass(s: string): string {
    if (s === 'IN_SYSTEM' || s === 'CREATED') return 'badge-ok';
    if (s === 'MISSING') return 'badge-action';
    return 'badge-warn';
  }

  canCreate(r: FacilityRow): boolean {
    return this.status(r) === 'MISSING';
  }

  typeName(id: number | null): string {
    const t = this.facilityTypes.find((x: any) => x.facilityTypeID === id);
    return t ? t.facilityTypeName : '';
  }

  onExistingChange(r: FacilityRow) {
    if (r.matchedFacilityID) {
      const f = (this.group(r)?.facilities || []).find(
        (x: any) => x.facilityID === r.matchedFacilityID,
      );
      r.matchType = 'EXACT';
      if (f) r.facilityTypeID = f.facilityTypeID;
    } else {
      r.matchType = 'NONE';
      r.facilityTypeID = this.guessType(r.ssdName, r.level);
    }
    this.selected.delete(r.key);
  }

  get summary() {
    const s: any = { total: this.rows.length };
    for (const k of Object.keys(this.statusLabels)) s[k] = 0;
    this.rows.forEach((r) => s[this.status(r)]++);
    s.facilities = this.rows.filter((r) => r.level === 'FACILITY').length;
    s.subs = this.rows.filter((r) => r.level === 'SUB').length;
    return s;
  }

  get unmappedBlocks(): number {
    return this.groups.filter((g) => !g.blockID).length;
  }

  private matches(r: FacilityRow, f: string): boolean {
    const s = this.status(r);
    if (f === 'MISSING') return s === 'MISSING';
    if (f === 'IN_SYSTEM') return s === 'IN_SYSTEM' || s === 'CREATED';
    if (f === 'POSSIBLE') return s === 'POSSIBLE';
    if (f === 'BLOCK_NOT_MAPPED') return s === 'BLOCK_NOT_MAPPED';
    return true;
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
        r.ssdName,
        r.ssdBlock,
        this.blockName(r),
        this.parentRow(r)?.ssdName,
      ].some((v) => v && String(v).toLowerCase().includes(q));
    });
  }

  clearSearch() {
    this.search = '';
    this.applyFilter();
  }

  get visibleGroups(): BlockGroup[] {
    return this.onlyUnmapped
      ? this.groups.filter((g) => !g.blockID)
      : this.groups;
  }

  pillClass(r: FacilityRow): string {
    switch (this.status(r)) {
      case 'IN_SYSTEM':
      case 'CREATED':
        return 'pill-ok';
      case 'MISSING':
        return 'pill-info';
      case 'POSSIBLE':
        return 'pill-warn';
      default:
        return 'pill-muted';
    }
  }

  statusIcon(r: FacilityRow): string {
    switch (this.status(r)) {
      case 'IN_SYSTEM':
        return 'check_circle';
      case 'CREATED':
        return 'task_alt';
      case 'MISSING':
        return 'add_business';
      case 'POSSIBLE':
        return 'help_outline';
      default:
        return 'link_off';
    }
  }

  toggle(r: FacilityRow, checked: boolean) {
    checked ? this.selected.add(r.key) : this.selected.delete(r.key);
  }

  toggleAll(checked: boolean) {
    this.dataSource.data
      .filter((r) => this.canCreate(r))
      .forEach((r) => this.toggle(r, checked));
  }

  allSelected(): boolean {
    const c = this.dataSource.data.filter((r) => this.canCreate(r));
    return c.length > 0 && c.every((r) => this.selected.has(r.key));
  }

  get missingCount(): number {
    return this.rows.filter((r) => this.canCreate(r)).length;
  }

  /* ------------------------------------------------------------------ */
  /* Create                                                               */
  /* ------------------------------------------------------------------ */

  createOne(r: FacilityRow) {
    this.create([r]);
  }

  createSelected() {
    this.create(this.rows.filter((r) => this.selected.has(r.key)));
  }

  createAllMissing() {
    this.create(this.rows.filter((r) => this.canCreate(r)));
  }

  private create(picked: FacilityRow[]) {
    // a missing sub-facility needs its facility: create that first
    const todo = new Map<string, FacilityRow>();
    for (const r of picked.filter((x) => this.canCreate(x))) {
      const p = this.parentRow(r);
      if (p && this.canCreate(p)) todo.set(p.key, p);
      todo.set(r.key, r);
    }
    const list = Array.from(todo.values()).sort(
      (a, b) =>
        (a.level === 'FACILITY' ? 0 : 1) - (b.level === 'FACILITY' ? 0 : 1),
    );
    if (list.length === 0) {
      this.alertService.alert('Nothing to create', 'info');
      return;
    }
    const noType = list.filter((r) => !r.facilityTypeID);
    if (noType.length > 0) {
      this.alertService.alert(
        `Select the facility type for: ${noType
          .slice(0, 5)
          .map((r) => r.ssdName)
          .join(', ')}${noType.length > 5 ? ' …' : ''}`,
        'info',
      );
      return;
    }
    const nf = list.filter((r) => r.level === 'FACILITY').length;
    this.alertService
      .confirm(
        'Confirm',
        `Create ${nf} facility(ies) and ${list.length - nf} sub-facility(ies) in the facility master?`,
      )
      .subscribe((ok: boolean) => {
        if (!ok) return;
        this.creating = true;
        let done = 0;
        let failed = 0;
        from(list)
          .pipe(
            concatMap((r, i) => {
              this.progress = `Creating ${i + 1} of ${list.length}: ${r.ssdName}`;
              return this.createFacility(r).pipe(
                map((okOne) => (okOne ? done++ : failed++)),
              );
            }),
            toArray(),
            finalize(() => {
              this.creating = false;
              this.progress = '';
              this.selected.clear();
              this.applyFilter();
            }),
          )
          .subscribe(() =>
            this.alertService.alert(
              `Created: ${done}, Failed: ${failed}` +
                (failed ? ' (see the Status column)' : ''),
              failed ? 'warning' : 'success',
            ),
          );
      });
  }

  private createFacility(r: FacilityRow): Observable<boolean> {
    const g = this.group(r);
    const type = this.facilityTypes.find(
      (t: any) => t.facilityTypeID === r.facilityTypeID,
    );
    let parentID: number | null = null;
    if (r.level === 'FACILITY') {
      parentID = r.parentFacilityID || null;
    }
    if (r.level === 'SUB') {
      parentID = this.parentRow(r)?.matchedFacilityID || null;
      if (!parentID) {
        r.message = 'Parent facility is not in the system';
        return of(false);
      }
    }
    const facility: any = {
      facilityName: r.ssdName,
      facilityDesc: `Synced from SSD (${this.ssdDistrictName} / ${r.ssdBlock})`,
      facilityCode: this.newCode(),
      facilityTypeID: r.facilityTypeID,
      ruralUrban: type?.ruralUrban || 'Rural',
      stateID: this.state.stateID,
      districtID: this.districtID,
      blockID: g?.blockID,
      providerServiceMapID: this.dataSvc.provider_serviceMapID || null,
      isMainFacility: !parentID,
      storeType: parentID ? 'SUB' : 'MAIN',
      createdBy: this.dataSvc.uname,
    };
    if (parentID) {
      facility.parentFacilityID = parentID;
      facility.mainFacilityID = parentID;
    }
    return this.facilityService
      .createFacilityWithHierarchy({
        facility,
        villageIDs: null,
        mainVillageID: null,
        childFacilityIDs: null,
      })
      .pipe(
        map((res: any) => {
          if (res?.statusCode === 200 && res.data?.facilityID) {
            r.matchedFacilityID = res.data.facilityID;
            r.matchType = 'CREATED';
            r.message = `Code ${facility.facilityCode}`;
            g?.facilities.push(res.data);
            return true;
          }
          r.message = res?.errorMessage || 'Could not create';
          return false;
        }),
        catchError((e: any) => {
          r.message = e?.error?.errorMessage || 'Could not create';
          return of(false);
        }),
      );
  }

  /** Warning when the sub-facility type is not one level below its parent's type. */
  levelWarning(r: FacilityRow): string {
    if (!r.facilityTypeID) return '';
    let parentTypeID: number | null = null;
    if (r.level === 'SUB') {
      parentTypeID = this.parentRow(r)?.facilityTypeID ?? null;
    } else if (r.parentFacilityID) {
      const pf = (this.group(r)?.facilities || []).find(
        (f: any) => f.facilityID === r.parentFacilityID,
      );
      parentTypeID = pf ? pf.facilityTypeID : null;
    }
    const parentType = parentTypeID
      ? this.facilityTypes.find((t: any) => t.facilityTypeID === parentTypeID)
      : null;
    const type = this.facilityTypes.find(
      (t: any) => t.facilityTypeID === r.facilityTypeID,
    );
    if (
      typeof parentType?.levelValue === 'number' &&
      typeof type?.levelValue === 'number' &&
      type.levelValue !== parentType.levelValue + 1
    ) {
      return `Level ${type.levelValue} under level ${parentType.levelValue}`;
    }
    return '';
  }

  /* ------------------------------------------------------------------ */
  /* Name helpers                                                         */
  /* ------------------------------------------------------------------ */

  private clean(s: any): string {
    return (s === null || s === undefined ? '' : String(s))
      .replace(/\s+/g, ' ')
      .trim();
  }

  norm(s: any): string {
    return this.clean(s)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  }

  /** Block names: "Dalgaon (Pt)" ≈ "DALGAON". */
  /** Block names: "Dalgaon (Pt)", "Kharupetia BPHC", "Kathiatoli BPHC (Hojai)" ≈ SSD / master name. */
  private blockKey(s: any): string {
    return this.norm(String(s || '').replace(/\([^)]*\)/g, ''))
      .split(' ')
      .filter((w) => w && !['bphc', 'block', 'phc', 'chc', 'pt'].includes(w))
      .join(' ');
  }

  /** Name without facility-type words: "SIPAJHAR BPHC" → "sipajhar". */
  private core(s: any): string {
    return this.norm(s)
      .split(' ')
      .filter((w) => w && !TYPE_WORDS.has(w))
      .join(' ');
  }

  private key(block: string, facility: string): string {
    return this.blockKey(block) + '|' + this.norm(facility);
  }

  /** Facility type from the words in the SSD name (SC, PHC, MPHC, BPHC, CHC …). */
  private guessType(name: string, level: 'FACILITY' | 'SUB'): number | null {
    const words = this.norm(name)
      .split(' ')
      .map((w) => TYPE_ALIASES[w] || w);
    const typeWords = (t: any) =>
      new Set(
        [this.norm(t.facilityTypeCode), this.norm(t.facilityTypeName)]
          .join(' ')
          .split(' ')
          .filter((w) => w),
      );
    for (let i = words.length - 1; i >= 0; i--) {
      if (!TYPE_WORDS.has(words[i])) continue;
      const hits = this.facilityTypes.filter(
        (t: any) =>
          this.norm(t.facilityTypeCode) === words[i] ||
          this.norm(t.facilityTypeName) === words[i] ||
          typeWords(t).has(words[i]),
      );
      // sub-facilities take only lowest-level types (e.g. "Notional-X CHC" is a SC),
      // facilities only higher-level ones
      const levelHits = hits.filter((t: any) =>
        level === 'SUB'
          ? t.levelValue === this.maxLevel
          : t.levelValue !== this.maxLevel,
      );
      if (levelHits.length > 0) {
        const rural = levelHits.find((t: any) => t.ruralUrban === 'Rural');
        return (rural || levelHits[0]).facilityTypeID;
      }
      if (hits.length > 0 && level === 'FACILITY') {
        const rural = hits.find((t: any) => t.ruralUrban === 'Rural');
        return (rural || hits[0]).facilityTypeID;
      }
    }
    if (level === 'SUB') {
      const lowest = this.facilityTypes.filter(
        (t: any) => t.levelValue === this.maxLevel,
      );
      const rural = lowest.find((t: any) => t.ruralUrban === 'Rural');
      return (rural || lowest[0])?.facilityTypeID ?? null;
    }
    return null;
  }

  private newCode(): string {
    const rnd = Math.random().toString(36).slice(2, 8).toUpperCase();
    return `SSD-${rnd}`;
  }
}
