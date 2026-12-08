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
import { SSD_DISTRICTS_SORTED } from 'src/app/core/constants/ssd-districts';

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
  /** Villages of the AMRIT block (common-api location/village). */
  villages: any[];
  /** Village IDs already mapped to some facility of the block. */
  mapped: Set<number>;
}

interface SsdUnit {
  block: string;
  facility: string;
  sub: string;
  village: string;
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
  /** Lowest level (sub-centre): villages to map, and the main village. */
  villageIDs: number[];
  mainVillageID: number | null;
  /** Village names of this unit's ASHAs in SSD (suggestions). */
  ssdVillages: string[];
  /** true once villages were chosen by hand (else SSD suggestions are used). */
  villagesTouched: boolean;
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
  readonly ssdDistricts = SSD_DISTRICTS_SORTED;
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
  /** AMRIT block picked at the top; the list shows only that block's SSD facilities. */
  selectedBlockID: number | null = null;
  rows: FacilityRow[] = [];
  dataSource = new MatTableDataSource<FacilityRow>([]);
  filter = 'ALL';
  search = '';

  readonly filters = [
    { key: 'ALL', label: 'All' },
    { key: 'MISSING', label: 'Not in system' },
    { key: 'IN_SYSTEM', label: 'In system' },
    { key: 'POSSIBLE', label: 'Possible match' },
  ];
  selected = new Set<string>();

  /** SSD rows: { block, facility, subFacility } with ASHA counts. */
  private ssdUnits: SsdUnit[] = [];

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
    'villages',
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
      this.alertService.alert('Select the SSD district', 'info');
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
          const units: SsdUnit[] = [];
          for (const pg of pages) {
            if (pg?.statusCode !== 200 || !pg.data) continue;
            this.ssdDistrictName = pg.data.districtName || this.ssdDistrictName;
            for (const r of pg.data.rows || []) {
              units.push({
                block: this.clean(r.bphcName),
                facility: this.clean(r.healthFacility),
                sub: this.clean(r.healthSubfacility),
                village: this.clean(r.village),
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
  private useUnits(units: SsdUnit[]) {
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
          const units: SsdUnit[] = [];
          for (const pg of pages) {
            if (pg?.statusCode !== 200 || !pg.data) continue;
            for (const r of pg.data.rows || []) {
              units.push({
                block: this.clean(r.bphcName),
                facility: this.clean(r.facilityName),
                sub: '',
                village: '',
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
        this.selectedBlockID = null;
        this.groups = names
          .filter((n) => !!n)
          .sort()
          .map((n) => {
            const b = this.matchBlock(n);
            return {
              ssdBlock: n,
              blockID: b ? b.blockID : null,
              facilities: [],
              villages: [],
              mapped: new Set<number>(),
            };
          });
        this.loadFacilities(this.groups.filter((g) => g.blockID));
      });
  }

  /**
   * AMRIT block for an SSD block name: same name without BPHC / PHC / CHC / Block words,
   * else the closest name with at most 1-2 letters different ("Jalajali" -> "Jaljali").
   */
  private matchBlock(ssdBlock: string): any {
    const k = this.blockKey(ssdBlock);
    const exact = this.blocks.find(
      (x: any) => this.blockKey(x.blockName) === k,
    );
    if (exact || !k) return exact;
    const a = k.replace(/ /g, '');
    let best: any = null;
    let bestDist = a.length <= 6 ? 2 : 3;
    let tie = false;
    for (const b of this.blocks) {
      const d = this.distance(a, this.blockKey(b.blockName).replace(/ /g, ''));
      if (d < bestDist) {
        best = b;
        bestDist = d;
        tie = false;
      } else if (d === bestDist) {
        tie = true;
      }
    }
    return best && !tie ? best : null;
  }

  private distance(a: string, b: string): number {
    const dp = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) {
      let prev = dp[0];
      dp[0] = i;
      for (let j = 1; j <= b.length; j++) {
        const tmp = dp[j];
        dp[j] = Math.min(
          dp[j] + 1,
          dp[j - 1] + 1,
          prev + (a[i - 1] === b[j - 1] ? 0 : 1),
        );
        prev = tmp;
      }
    }
    return dp[b.length];
  }

  /** Block picked at the top: show its SSD facilities. */
  onSelectBlock() {
    this.selected.clear();
    this.filter = 'ALL';
    this.applyFilter();
  }

  /** SSD blocks whose name matches no AMRIT block of the district. */
  get unmatchedGroups(): BlockGroup[] {
    return this.groups.filter((g) => !g.blockID);
  }

  /** Put an unmatched SSD block's facilities under the selected AMRIT block. */
  addToSelectedBlock(g: BlockGroup) {
    if (!this.selectedBlockID) return;
    g.blockID = this.selectedBlockID;
    this.onBlockChange(g);
  }

  selectedBlockName(): string {
    const b = this.blocks.find((x: any) => x.blockID === this.selectedBlockID);
    return b ? b.blockName : '';
  }

  /** Rows of the selected block (all rows when no block is selected). */
  private get blockRows(): FacilityRow[] {
    return this.selectedBlockID
      ? this.rows.filter((r) => this.group(r)?.blockID === this.selectedBlockID)
      : this.rows;
  }

  /** Block mapping changed for one SSD block. */
  onBlockChange(g: BlockGroup) {
    g.facilities = [];
    g.villages = [];
    g.mapped = new Set<number>();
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
        forkJoin([
          this.facilityService
            .getAllFacilitiesByBlock(g.blockID as number)
            .pipe(
              map((r: any) => (r?.data || []).filter((f: any) => !f.deleted)),
              catchError(() => of([])),
            ),
          this.facilityService.getVillages(g.blockID as number).pipe(
            map((r: any) => r?.data || []),
            catchError(() => of([])),
          ),
          this.facilityService.getMappedVillageIDs(g.blockID as number).pipe(
            map((r: any) => (Array.isArray(r?.data) ? r.data : [])),
            catchError(() => of([])),
          ),
        ]),
      ),
    )
      .pipe(finalize(() => (this.loading = false)))
      .subscribe((lists: any[]) => {
        groups.forEach((g, i) => {
          g.facilities = lists[i][0];
          g.villages = lists[i][1];
          g.mapped = new Set<number>(lists[i][2]);
        });
        this.buildRows();
      });
  }

  private buildRows() {
    const old = new Map(this.rows.map((r) => [r.key, r]));
    const rows: FacilityRow[] = [];
    const counts = new Map<string, number>();
    const villages = new Map<string, Set<string>>();
    const addVillage = (k: string, v: string) => {
      if (!v) return;
      if (!villages.has(k)) villages.set(k, new Set<string>());
      villages.get(k)?.add(v);
    };
    for (const u of this.ssdUnits) {
      if (!u.block || !u.facility) continue;
      const fKey = this.key(u.block, u.facility);
      counts.set(fKey, (counts.get(fKey) || 0) + 1);
      if (u.sub && this.norm(u.sub) !== this.norm(u.facility)) {
        const sKey = fKey + '|' + this.norm(u.sub);
        counts.set(sKey, (counts.get(sKey) || 0) + 1);
        addVillage(sKey, u.village);
      } else {
        addVillage(fKey, u.village);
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
            villages,
          ),
        );
      }
      if (u.sub && this.norm(u.sub) !== this.norm(u.facility)) {
        const sKey = fKey + '|' + this.norm(u.sub);
        if (!seen.has(sKey)) {
          seen.add(sKey);
          rows.push(
            this.makeRow(
              sKey,
              'SUB',
              u.block,
              u.sub,
              fKey,
              counts,
              g,
              old,
              villages,
            ),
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
    villages: Map<string, Set<string>>,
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
      villageIDs: prev?.villageIDs ?? [],
      mainVillageID: prev?.mainVillageID ?? null,
      ssdVillages: Array.from(villages.get(key) || []).sort(),
      villagesTouched: prev?.villagesTouched ?? false,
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
    const rows = this.blockRows;
    const s: any = { total: rows.length };
    for (const k of Object.keys(this.statusLabels)) s[k] = 0;
    rows.forEach((r) => s[this.status(r)]++);
    s.facilities = rows.filter((r) => r.level === 'FACILITY').length;
    s.subs = rows.filter((r) => r.level === 'SUB').length;
    return s;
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
    return this.blockRows.filter((r) => this.matches(r, f)).length;
  }

  setFilter(f: string) {
    this.filter = f;
    this.applyFilter();
  }

  /** Parent rows shown only to keep a matching sub-facility under its facility. */
  contextKeys = new Set<string>();

  applyFilter() {
    const q = (this.search || '').trim().toLowerCase();
    const hit = (r: FacilityRow) => {
      if (!this.matches(r, this.filter)) return false;
      if (!q) return true;
      return [
        r.ssdName,
        r.ssdBlock,
        this.blockName(r),
        this.parentRow(r)?.ssdName,
      ].some((v) => v && String(v).toLowerCase().includes(q));
    };
    // facility first, its sub-facilities right under it; a facility that does not match
    // itself is still shown (dimmed) when one of its sub-facilities matches
    const rows = this.blockRows;
    const subsOf = new Map<string, FacilityRow[]>();
    rows
      .filter((r) => r.level === 'SUB' && r.parentKey)
      .forEach((r) => {
        const k = r.parentKey as string;
        if (!subsOf.has(k)) subsOf.set(k, []);
        subsOf.get(k)?.push(r);
      });
    const out: FacilityRow[] = [];
    this.contextKeys = new Set<string>();
    for (const f of rows.filter((r) => r.level === 'FACILITY')) {
      const subs = (subsOf.get(f.key) || []).filter(hit);
      const own = hit(f);
      if (!own && subs.length === 0) continue;
      if (!own) this.contextKeys.add(f.key);
      out.push(f, ...subs);
    }
    // sub-facilities whose facility row is missing (should not happen) stay visible
    rows
      .filter(
        (r) =>
          r.level === 'SUB' &&
          !rows.some((p) => p.key === r.parentKey) &&
          hit(r),
      )
      .forEach((r) => out.push(r));
    this.dataSource.data = out;
  }

  /** Number of sub-facilities of a facility row (all, not only the visible ones). */
  subCount(r: FacilityRow): number {
    return r.level === 'FACILITY'
      ? this.rows.filter((x) => x.parentKey === r.key).length
      : 0;
  }

  /** Last sub-facility under its facility in the shown list (for the tree line). */
  isLastSub(r: FacilityRow): boolean {
    if (r.level !== 'SUB') return false;
    const list = this.dataSource.data;
    const next = list[list.indexOf(r) + 1];
    return !next || next.parentKey !== r.parentKey;
  }

  /** SSD blocks (and their facility count) that fall under an AMRIT block. */
  ssdBlocksOf(blockID: number): { names: string[]; facilities: number } {
    const names = this.groups
      .filter((g) => g.blockID === blockID)
      .map((g) => g.ssdBlock);
    const facilities = this.rows.filter(
      (r) => r.level === 'FACILITY' && names.includes(r.ssdBlock),
    ).length;
    return { names, facilities };
  }

  /** Block dropdown: blocks with SSD facilities first, each with the SSD blocks mapped to it. */
  get blockOptions(): { blockID: number; label: string; empty: boolean }[] {
    return this.blocks
      .map((b: any) => {
        const m = this.ssdBlocksOf(b.blockID);
        const label = m.names.length
          ? `${b.blockName}  ←  SSD: ${m.names.join(', ')} · ${m.facilities} facilit${m.facilities === 1 ? 'y' : 'ies'}`
          : `${b.blockName}  (no SSD facilities)`;
        return { blockID: b.blockID, label, empty: m.names.length === 0 };
      })
      .sort((a: any, b: any) => Number(a.empty) - Number(b.empty));
  }

  clearSearch() {
    this.search = '';
    this.applyFilter();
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
    // sub-centre level: map villages (chosen by hand, else SSD suggestions)
    const villageIDs = this.isLowest(r) ? this.effectiveVillages(r) : [];
    const mainVillageID =
      villageIDs.length === 0
        ? null
        : r.mainVillageID && villageIDs.includes(r.mainVillageID)
          ? r.mainVillageID
          : villageIDs[0];
    return this.facilityService
      .createFacilityWithHierarchy({
        facility,
        villageIDs: villageIDs.length ? villageIDs : null,
        mainVillageID,
        childFacilityIDs: null,
      })
      .pipe(
        map((res: any) => {
          if (res?.statusCode === 200 && res.data?.facilityID) {
            r.matchedFacilityID = res.data.facilityID;
            r.matchType = 'CREATED';
            r.message =
              `Code ${facility.facilityCode}` +
              (villageIDs.length
                ? ` · ${villageIDs.length} village(s) mapped`
                : '');
            g?.facilities.push(res.data);
            villageIDs.forEach((v) => g?.mapped.add(v));
            r.villageIDs = villageIDs;
            r.mainVillageID = mainVillageID;
            r.villagesTouched = true;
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

  /* ------------------------------------------------------------------ */
  /* Village mapping (sub-centre level)                                   */
  /* ------------------------------------------------------------------ */

  editor: {
    row: FacilityRow;
    facilityID: number | null;
    villages: any[];
    selected: Set<number>;
    own: Set<number>;
    main: number | null;
    search: string;
    loading: boolean;
    saving: boolean;
  } | null = null;

  /** Type of the row (chosen, or of the matched facility) is the lowest level (sub-centre). */
  isLowest(r: FacilityRow): boolean {
    let typeID = r.facilityTypeID;
    if (!this.canCreate(r) && r.matchedFacilityID) {
      const f = (this.group(r)?.facilities || []).find(
        (x: any) => x.facilityID === r.matchedFacilityID,
      );
      typeID = f?.facilityTypeID ?? typeID;
    }
    const t = this.facilityTypes.find((x: any) => x.facilityTypeID === typeID);
    return !!t && t.levelValue === this.maxLevel;
  }

  /** Block villages whose name matches an SSD village of the row and that are not mapped yet. */
  suggestedVillages(r: FacilityRow): number[] {
    const g = this.group(r);
    if (!g?.villages?.length || r.ssdVillages.length === 0) return [];
    const names = new Set(r.ssdVillages.map((v) => this.villageKey(v)));
    return g.villages
      .filter(
        (v: any) =>
          names.has(this.villageKey(v.villageName)) &&
          !g.mapped.has(v.districtBranchID),
      )
      .map((v: any) => v.districtBranchID);
  }

  effectiveVillages(r: FacilityRow): number[] {
    return r.villagesTouched ? r.villageIDs : this.suggestedVillages(r);
  }

  villageName(r: FacilityRow, id: number | null): string {
    if (!id) return '';
    const v = (this.group(r)?.villages || []).find(
      (x: any) => x.districtBranchID === id,
    );
    return v ? v.villageName : String(id);
  }

  /** Loose village key: "Bishnupur one" ≈ "Bishnupur No 1". */
  private villageKey(s: any): string {
    return this.norm(s)
      .replace(/\bno\b/g, '')
      .replace(/\bone\b/g, '1')
      .replace(/\btwo\b/g, '2')
      .replace(/\bthree\b/g, '3')
      .replace(/\s+/g, '');
  }

  openVillages(r: FacilityRow) {
    const g = this.group(r);
    if (!g?.blockID) return;
    const existing = !this.canCreate(r) && !!r.matchedFacilityID;
    const fac = existing
      ? g.facilities.find((x: any) => x.facilityID === r.matchedFacilityID)
      : null;
    const ed = {
      row: r,
      facilityID: existing ? r.matchedFacilityID : null,
      villages: g.villages || [],
      selected: new Set<number>(existing ? [] : this.effectiveVillages(r)),
      own: new Set<number>(),
      main: existing ? fac?.mainVillageID ?? null : r.mainVillageID,
      search: '',
      loading: existing,
      saving: false,
    };
    this.editor = ed;
    if (existing) {
      this.facilityService
        .getVillageMappingsByFacility(r.matchedFacilityID as number)
        .pipe(finalize(() => (ed.loading = false)))
        .subscribe(
          (res: any) => {
            const list = Array.isArray(res?.data) ? res.data : [];
            const ids = list
              .map((m: any) => m.districtBranchID)
              .filter((x: any) => !!x);
            ed.own = new Set<number>(ids);
            ed.selected = new Set<number>(ids);
          },
          () =>
            this.alertService.alert('Unable to load village mapping', 'error'),
        );
    }
  }

  get editorVillages(): any[] {
    const ed = this.editor;
    if (!ed) return [];
    const q = (ed.search || '').trim().toLowerCase();
    const sugg = new Set(this.suggestedVillages(ed.row));
    const mapped = this.group(ed.row)?.mapped || new Set<number>();
    return ed.villages
      .filter(
        (v: any) =>
          !q ||
          String(v.villageName).toLowerCase().includes(q) ||
          String(v.pinCode || '').includes(q),
      )
      .map((v: any) => ({
        ...v,
        isSelected: ed.selected.has(v.districtBranchID),
        isSuggested: sugg.has(v.districtBranchID),
        elsewhere:
          mapped.has(v.districtBranchID) &&
          !ed.own.has(v.districtBranchID) &&
          !ed.selected.has(v.districtBranchID),
      }))
      .sort(
        (a: any, b: any) =>
          Number(b.isSelected) - Number(a.isSelected) ||
          Number(b.isSuggested) - Number(a.isSuggested) ||
          Number(a.elsewhere) - Number(b.elsewhere) ||
          String(a.villageName).localeCompare(String(b.villageName)),
      );
  }

  get editorSuggestedCount(): number {
    return this.editor ? this.suggestedVillages(this.editor.row).length : 0;
  }

  toggleVillage(v: any) {
    const ed = this.editor;
    if (!ed || v.elsewhere) return;
    const id = v.districtBranchID;
    if (ed.selected.has(id)) {
      ed.selected.delete(id);
      if (ed.main === id) ed.main = null;
    } else {
      ed.selected.add(id);
    }
  }

  setMainVillage(v: any, ev: Event) {
    ev.stopPropagation();
    const ed = this.editor;
    if (!ed || v.elsewhere) return;
    ed.selected.add(v.districtBranchID);
    ed.main = v.districtBranchID;
  }

  selectSuggested() {
    const ed = this.editor;
    if (!ed) return;
    this.suggestedVillages(ed.row).forEach((id) => ed.selected.add(id));
  }

  clearVillages() {
    if (!this.editor) return;
    this.editor.selected.clear();
    this.editor.main = null;
  }

  closeVillages() {
    this.editor = null;
  }

  saveVillages() {
    const ed = this.editor;
    if (!ed) return;
    const ids = Array.from(ed.selected);
    const main =
      ids.length === 0
        ? null
        : ed.main && ed.selected.has(ed.main)
          ? ed.main
          : ids[0];
    const r = ed.row;
    if (!ed.facilityID) {
      // not created yet: kept on the row and sent with the create
      r.villageIDs = ids;
      r.mainVillageID = main;
      r.villagesTouched = true;
      this.editor = null;
      return;
    }
    const g = this.group(r);
    ed.saving = true;
    this.facilityService
      .updateFacilityWithHierarchy({
        facility: { facilityID: ed.facilityID, modifiedBy: this.dataSvc.uname },
        villageIDs: ids,
        mainVillageID: main,
        childFacilityIDs: null,
      })
      .pipe(finalize(() => (ed.saving = false)))
      .subscribe(
        (res: any) => {
          if (res?.statusCode === 200) {
            ed.own.forEach((id) => g?.mapped.delete(id));
            ids.forEach((id) => g?.mapped.add(id));
            const f = g?.facilities.find(
              (x: any) => x.facilityID === ed.facilityID,
            );
            if (f) f.mainVillageID = main;
            r.villageIDs = ids;
            r.mainVillageID = main;
            r.villagesTouched = true;
            r.message = `${ids.length} village(s) mapped`;
            this.editor = null;
          } else {
            this.alertService.alert(
              res?.errorMessage || 'Could not save villages',
              'error',
            );
          }
        },
        () => this.alertService.alert('Could not save villages', 'error'),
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
