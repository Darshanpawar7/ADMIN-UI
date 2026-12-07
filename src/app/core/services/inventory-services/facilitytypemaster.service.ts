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
import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
//import { Observable } from 'rxjs/Observable';
import { ConfigService } from '../config/config.service';
import { environment } from 'src/environments/environment';
//import { InterceptedHttp } from './../../http.interceptor';
// import { SecurityInterceptedHttp } from '../../http.securityinterceptor';

/**
 * Author: Diamond Khanna ( 352929 )
 * Date: 11-10-2017
 * Objective: # A service which would handle the AGENT LIST services.
 */

@Injectable()
export class FacilityMasterService {
  admin_Base_Url: any;
  common_Base_Url: any;

  get_State_Url: any;
  get_Service_Url: any;
  get_facilities_Url: any;
  save_facilities_Url: any;
  update_facilities_Url: any;
  delete_facilities_Url: any;

  constructor(
    private http: HttpClient,
    public basepaths: ConfigService,
  ) {
    this.admin_Base_Url = this.basepaths.getAdminBaseUrl();
    this.common_Base_Url = this.basepaths.getCommonBaseURL();

    this.get_State_Url = this.admin_Base_Url + 'm/role/stateNew';
    this.get_Service_Url = this.admin_Base_Url + 'm/role/serviceNew';
    this.get_facilities_Url = this.admin_Base_Url + 'getFacility';
    this.save_facilities_Url = this.admin_Base_Url + 'addFacility';
    this.update_facilities_Url = this.admin_Base_Url + 'editFacility';
    this.delete_facilities_Url = this.admin_Base_Url + 'deleteFacility';
  }
  getfacilities(providerServiceMapID: any) {
    return this.http.post(environment.get_facilities_Url, {
      providerServiceMapID: providerServiceMapID,
    });
    // .map(this.handleSuccess)
    // .catch(this.handleError);
  }
  deleteFacility(deleteObj: any) {
    return this.http.post(environment.delete_facilities_Url, deleteObj);
    // .map(this.handleSuccess)
    //     .catch(this.handleError);
  }
  savefacilities(obj: any) {
    return this.http.post(environment.save_facilities_Url, obj);
    // .map(this.handleSuccess)
    //     .catch(this.handleError);
  }
  updateFacility(editobj: any) {
    return this.http.post(environment.update_facilities_Url, editobj);
    // .map(this.handleSuccess)
    //     .catch(this.handleError);
  }

  getServices(userID: any) {
    return this.http.post(environment.get_Service_new_Url, {
      userID: userID,
    });
    // .map(this.handleState_n_ServiceSuccess)
    // .catch(this.handleError);
  }
  getStates(userID: any, serviceID: any, isNational: any) {
    return this.http.post(environment.get_State_new_Url, {
      userID: userID,
      serviceID: serviceID,
      isNational: isNational,
    });
    // .map(this.handleSuccess)
    // .catch(this.handleError);
  }

  getAllStates(countryId: number) {
    return this.http.get(environment.getAll_State_Url + countryId);
  }

  getDistricts(stateId: number) {
    return this.http.get(environment.get_District_Url + stateId);
  }

  getTaluks(districtId: number) {
    return this.http.get(environment.get_Taluk_Url + districtId);
  }

  getVillages(blockId: number) {
    return this.http.get(environment.get_Village_Url + blockId);
  }

  getFacilityLevels() {
    return this.http.get(environment.get_FacilityLevels_Url);
  }

  getFacilitiesByBlock(blockID: number) {
    return this.http.post(environment.get_FacilitiesByBlock_Url, {
      blockID: blockID,
    });
  }

  getAllFacilitiesByBlock(blockID: number) {
    return this.http.post(environment.get_AllFacilitiesByBlock_Url, {
      blockID: blockID,
    });
  }

  createFacilities(obj: any) {
    return this.http.post(environment.save_stores_Url, obj);
  }

  editFacilityStore(editObj: any) {
    return this.http.post(environment.update_stores_Url, editObj);
  }

  deleteFacilityStore(deleteObj: any) {
    return this.http.post(environment.delete_stores_Url, deleteObj);
  }

  getFacilitiesByBlockAndLevel(
    blockID: number,
    levelValue: number,
    ruralUrban: string | null,
  ) {
    const body: any = {
      blockID: blockID,
      levelValue: levelValue,
    };
    if (ruralUrban) {
      body.ruralUrban = ruralUrban;
    }
    return this.http.post(environment.get_FacilitiesByBlockAndLevel_Url, body);
  }

  createFacilityWithHierarchy(requestObj: any) {
    return this.http.post(
      environment.create_FacilityWithHierarchy_Url,
      requestObj,
    );
  }

  getMappedVillageIDs(blockID: number) {
    return this.http.post(environment.get_MappedVillageIDs_Url, {
      blockID: blockID,
    });
  }

  /** SSD portal ASHA list (Block / Facility / Sub-facility) for SSD Facility Sync. */
  getSsdAshaList(distId: number, page: number, limit: number) {
    const params = new HttpParams()
      .set('distId', String(distId))
      .set('page', String(page))
      .set('limit', String(limit));
    return this.http.get(environment.getSsdAshaListUrl, { params });
  }

  /** SSD ANM / CHO districts (with counts), for SSD Facility Sync. */
  getSsdAnmDistricts() {
    return this.http.get(environment.getSsdAnmDistrictsUrl);
  }

  /** SSD ANM / CHO list of a district page (block / facility), for SSD Facility Sync. */
  getSsdAnmList(districtName: string, page: number, limit: number) {
    const params = new HttpParams()
      .set('districtName', districtName)
      .set('designation', 'ALL')
      .set('page', String(page))
      .set('limit', String(limit));
    return this.http.get(environment.getSsdAnmListUrl, { params });
  }

  /* ---- SSD work location mapping ---- */

  /** Service lines of the admin (same API as Work Location Mapping). */
  getSsdMapServices(userID: any) {
    return this.http.post(environment.get_Service_Url_new, { userID: userID });
  }

  /** States (with providerServiceMapID) of a service line. */
  getSsdMapStates(userID: any, serviceID: any, isNational: any) {
    return this.http.post(environment.get_State_Url_new, {
      userID: userID,
      serviceID: serviceID,
      isNational: isNational,
    });
  }

  /** Roles of a service line (providerServiceMapID). */
  getSsdMapRoles(providerServiceMapID: any) {
    return this.http.post(environment.get_Roles_Url, {
      providerServiceMapID: providerServiceMapID,
    });
  }

  /** Register (create) SSD ASHAs by MCTS id, anywhere in the district (Sync ASHA API). */
  registerSsdAshas(
    distId: number,
    mctsIds: string[],
    serviceProviderID: any,
    replaceEmployeeId = false,
  ) {
    return this.http.post(environment.syncSsdAshaUrl, {
      distId: distId,
      mctsIds: mctsIds,
      allPages: true,
      limit: 500,
      replaceEmployeeId: replaceEmployeeId,
      serviceProviderID: serviceProviderID ? Number(serviceProviderID) : null,
    });
  }

  /** Register (create) SSD ANMs / CHOs by emp_id (Sync ANM / CHO API). */
  registerSsdAnms(
    districtName: string,
    empIds: string[],
    serviceProviderID: any,
    replaceEmployeeId = false,
  ) {
    return this.http.post(environment.syncSsdAnmUrl, {
      districtName: districtName,
      designation: 'ALL',
      empIds: empIds,
      allPages: true,
      limit: 500,
      replaceEmployeeId: replaceEmployeeId,
      serviceProviderID: serviceProviderID ? Number(serviceProviderID) : null,
    });
  }

  previewSsdMapping(body: any) {
    return this.http.post(environment.previewSsdMappingUrl, body);
  }

  applySsdMapping(body: any) {
    return this.http.post(environment.applySsdMappingUrl, body);
  }

  getFacilityTypesByState(stateID: number) {
    return this.http.post(environment.get_FacilityTypesByState_Url, {
      stateID: stateID,
    });
  }

  getVillageMappingsByFacility(facilityID: number) {
    return this.http.post(environment.get_VillageMappingsByFacility_Url, {
      facilityID: facilityID,
    });
  }

  getChildFacilitiesByParent(facilityID: number) {
    return this.http.post(environment.get_ChildFacilitiesByParent_Url, {
      facilityID: facilityID,
    });
  }

  updateFacilityWithHierarchy(requestObj: any) {
    return this.http.post(
      environment.update_FacilityWithHierarchy_Url,
      requestObj,
    );
  }

  deleteFacilityWithHierarchy(facilityID: number, modifiedBy: string) {
    return this.http.post(environment.delete_FacilityWithHierarchy_Url, {
      facilityID: facilityID,
      modifiedBy: modifiedBy,
    });
  }

  getAshasByFacility(facilityIDs: number[]) {
    return this.http.post(environment.getAshasByFacility_Url, {
      facilityIDs: facilityIDs,
    });
  }

  saveAshaSupervisorMapping(data: any) {
    return this.http.post(environment.saveAshaSupervisorMapping_Url, data);
  }

  getSupervisorMappingByFacility(facilityID: number) {
    return this.http.post(environment.getSupervisorMappingByFacility_Url, {
      facilityID: facilityID,
    });
  }

  updateAshaSupervisorMappingAtomically(
    supervisorUserID: number,
    facilityIDs: number[],
    newMappings: any[],
    modifiedBy: string,
  ) {
    return this.http.post(
      environment.updateAshaSupervisorMappingAtomically_Url,
      { supervisorUserID, facilityIDs, newMappings, modifiedBy },
    );
  }

  getFacilityByMappingID(uSRMappingID: number) {
    return this.http.post(environment.getFacilityByMappingID_Url, {
      uSRMappingID: uSRMappingID,
    });
  }

  deleteAshaSupervisorMapping(supervisorUserID: number, facilityIDs: number[]) {
    return this.http.post(environment.deleteAshaSupervisorMapping_Url, {
      supervisorUserID: supervisorUserID,
      facilityIDs: facilityIDs,
    });
  }

  restoreAshaSupervisorMapping(ids: number[]) {
    return this.http.post(environment.restoreAshaSupervisorMapping_Url, {
      ids: ids,
    });
  }
}
