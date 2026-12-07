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
import { Component, EventEmitter, Input, OnInit, Output } from '@angular/core';
import { CommonServices } from 'src/app/core/services/inventory-services/commonServices';
import { UpdateVillageService } from 'src/app/core/services/ProviderAdminServices/update-village.service';
import { SessionStorageService } from 'Common-UI/src/registrar/services/session-storage.service';

/**
 * Landing page shared by every Indent menu item (Raise Indent, My Indents,
 * Approve Indent, Indent Register). It shows the screen title and asks for
 * Serviceline, State, District and Block.
 *
 * Locations come from m/role/locationOptions: only what the admin is
 * assigned to, with the levels above their own pre-selected and locked.
 * If that API fails, the page falls back to the full lists without locks.
 */
@Component({
  selector: 'app-indent-page',
  templateUrl: './indent-page.component.html',
  providers: [UpdateVillageService],
})
export class IndentPageComponent implements OnInit {
  /** Heading shown at the top of the page, e.g. "Raise Indent". */
  @Input() pageTitle = '';
  /** Which Indent screen this is; 'raise' shows the Raise Indent form. */
  @Input() screen: 'raise' | 'my' | 'approve' | 'register' | '' = '';
  /** "My indents" link on Raise Indent; the parent switches the screen. */
  @Output() openMyIndents = new EventEmitter<void>();

  userID: any;
  services: any = [];
  states: any = [];
  districts: any = [];
  blocks: any = [];
  service: any;
  state: any;
  district: any;
  block: any;
  providerServiceMapID: any;

  /** Response of m/role/locationOptions; null until loaded or if it fails. */
  locationOptions: any = null;
  stateLocked = false;
  districtLocked = false;
  blockLocked = false;

  constructor(
    public commonServices: CommonServices,
    private readonly locationService: UpdateVillageService,
    private readonly sessionstorage: SessionStorageService,
  ) {}

  ngOnInit() {
    // dataService.uid is read once when the app starts, so after a logout and
    // a login as another user it still holds the old ID. Read it fresh.
    this.userID = this.sessionstorage.getItem('uid');
    this.getAllServices();
    this.getLocationOptions();
  }

  getAllServices() {
    this.commonServices.getServiceLines(this.userID).subscribe(
      (response: any) => {
        // Same service lines as Item Master.
        this.services = (response?.data || []).filter((item: any) =>
          [2, 4, 9, 12].includes(item.serviceID),
        );
      },
      () => console.log('error in fetching servicelines'),
    );
  }

  getLocationOptions() {
    this.commonServices.getAdminLocationOptions(this.userID).subscribe(
      (response: any) => {
        if (!response?.data?.servicelines) {
          console.log('locationOptions returned no data', response);
          return;
        }
        this.locationOptions = response.data;
        // A serviceline may already be chosen; rebuild its lists from here.
        if (this.service) {
          this.getStates(this.service);
        }
      },
      () => console.log('error in fetching location options'),
    );
  }

  /** The locationOptions entry for a serviceline, if there is one. */
  private optionsFor(service: any) {
    return (this.locationOptions?.servicelines || []).find(
      (item: any) => String(item.serviceID) === String(service?.serviceID),
    );
  }

  getStates(service: any) {
    this.state = undefined;
    this.states = [];
    this.providerServiceMapID = undefined;
    this.stateLocked = false;
    this.clearDistrict();

    const options = this.optionsFor(service);
    if (options) {
      this.states = options.states || [];
      this.lockIfSingle('state');
      return;
    }
    this.commonServices
      .getStatesOnServices(this.userID, service.serviceID, false)
      .subscribe(
        (response: any) => {
          if (this.service !== service) {
            return;
          }
          this.states = response?.data || [];
        },
        () => console.log('error in fetching states'),
      );
  }

  onStateChange(state: any) {
    this.setProviderServiceMapID(state?.providerServiceMapID);
    this.clearDistrict();
    if (!state) {
      return;
    }
    if (Array.isArray(state.districts)) {
      this.districts = state.districts;
      this.lockIfSingle('district');
      return;
    }
    this.locationService.getDistricts(state.stateID).subscribe(
      (response: any) => {
        if (this.state !== state) {
          return;
        }
        this.districts = response?.data || [];
      },
      () => console.log('error in fetching districts'),
    );
  }

  onDistrictChange(district: any) {
    this.clearBlock();
    if (!district) {
      return;
    }
    if (Array.isArray(district.blocks)) {
      this.blocks = district.blocks;
      this.lockIfSingle('block');
      return;
    }
    this.locationService.getBlocks(district.districtID).subscribe(
      (response: any) => {
        if (this.district !== district) {
          return;
        }
        this.blocks = response?.data || [];
      },
      () => console.log('error in fetching blocks'),
    );
  }

  /**
   * When locationOptions says a level is locked and there is one option,
   * select it, disable the dropdown and load the next level.
   */
  private lockIfSingle(level: 'state' | 'district' | 'block') {
    const opts = this.locationOptions;
    if (level === 'state') {
      if (opts?.stateLocked && this.states.length === 1) {
        this.state = this.states[0];
        this.stateLocked = true;
        this.onStateChange(this.state);
      }
    } else if (level === 'district') {
      if (opts?.districtLocked && this.districts.length === 1) {
        this.district = this.districts[0];
        this.districtLocked = true;
        this.onDistrictChange(this.district);
      }
    } else if (opts?.blockLocked && this.blocks.length === 1) {
      this.block = this.blocks[0];
      this.blockLocked = true;
    }
  }

  private clearDistrict() {
    this.district = undefined;
    this.districts = [];
    this.districtLocked = false;
    this.clearBlock();
  }

  private clearBlock() {
    this.block = undefined;
    this.blocks = [];
    this.blockLocked = false;
  }

  setProviderServiceMapID(providerServiceMapID: any) {
    this.providerServiceMapID = providerServiceMapID;
  }
}
