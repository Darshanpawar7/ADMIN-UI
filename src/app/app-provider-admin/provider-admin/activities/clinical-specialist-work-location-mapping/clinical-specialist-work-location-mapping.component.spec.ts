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
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { of } from 'rxjs';
import { SessionStorageService } from 'Common-UI/src/registrar/services/session-storage.service';
import { ConfirmationDialogsService } from 'src/app/core/services/dialog/confirmation.service';
import { WorkLocationMapping } from '../services/work-location-mapping.service';
import { ClinicalSpecialistWorkLocationMappingComponent } from './clinical-specialist-work-location-mapping.component';

describe('ClinicalSpecialistWorkLocationMappingComponent', () => {
  let component: ClinicalSpecialistWorkLocationMappingComponent;
  let workLocation: jasmine.SpyObj<WorkLocationMapping>;
  let dialog: jasmine.SpyObj<ConfirmationDialogsService>;

  const session: Record<string, any> = {
    service_providerID: 13,
    uid: 959,
    uname: 'admin',
  };
  const user = {
    userID: 7,
    firstName: 'Raj',
    lastName: 'Roy',
    userName: '7700000007',
    isClinicianSpecialist: true,
  };
  const otherUser = { userID: 8, firstName: 'Anu', userName: '7700000008' };
  const stopTB = { serviceID: 8, serviceName: 'Stop TB', isNational: false };
  const state = {
    stateID: 8,
    stateName: 'Chattisgarh',
    providerServiceMapID: 1728,
  };
  const district = { nikshayDistrictID: 55, districtName: 'Bastar' };
  const tuA = { nikshayTUID: 101, tUName: 'Bakawand' };
  const tuB = { nikshayTUID: 102, tUName: 'Jagdalpur' };
  const role = { roleID: 152, roleName: 'Clinical Specialist' };
  const mappedRow = {
    uSRMappingID: 1,
    userID: 7,
    userName: '7700000007',
    serviceID: 8,
    serviceName: 'Stop TB',
    stateID: 8,
    stateName: 'Chattisgarh',
    workingDistrictName: 'Bastar',
    blockID: 101,
    blockName: 'Bakawand',
    providerServiceMapID: 1728,
    roleID: 152,
    roleName: 'Clinical Specialist',
    camps: [
      { vanID: 409, vanName: 'MMU 1' },
      { vanID: 512, vanName: 'Old camp' },
    ],
  };
  const otherRow = {
    ...mappedRow,
    uSRMappingID: 2,
    userID: 8,
    userName: '7700000008',
  };

  beforeEach(() => {
    workLocation = jasmine.createSpyObj('WorkLocationMapping', [
      'getUserName',
      'getServices',
      'getStates',
      'getNikshayStates',
      'getNikshayDistricts',
      'getNikshayTUs',
      'getAllRoles',
      'SaveWorkLocationMapping',
      'getStopTBTeams',
      'getMappedWorkLocationList',
      'getNikshayUserMappingData',
      'UpdateWorkLocationMapping',
    ]);
    workLocation.getMappedWorkLocationList.and.returnValue(
      of({
        data: [
          mappedRow,
          otherRow,
          { ...mappedRow, uSRMappingID: 3, userServciceRoleDeleted: true },
        ],
      }),
    );
    workLocation.getNikshayUserMappingData.and.returnValue(
      of({ data: { districtID: '55', nikshayTUID: '101,102' } }),
    );
    workLocation.UpdateWorkLocationMapping.and.returnValue(
      of({ statusCode: 200 }),
    );
    workLocation.getUserName.and.returnValue(of({ data: [user, otherUser] }));
    workLocation.getServices.and.returnValue(
      of({ data: [{ serviceID: 4, serviceName: 'TM' }, stopTB] }),
    );
    workLocation.getStates.and.returnValue(of({ data: [state] }));
    workLocation.getNikshayStates.and.returnValue(
      of({ data: [{ nikshayStateID: 22, stateName: 'Chhattisgarh' }] }),
    );
    workLocation.getNikshayDistricts.and.returnValue(of({ data: [district] }));
    workLocation.getNikshayTUs.and.returnValue(of({ data: [tuA, tuB] }));
    workLocation.getAllRoles.and.returnValue(of({ data: [role] }));
    workLocation.SaveWorkLocationMapping.and.returnValue(
      of({ statusCode: 200 }),
    );
    workLocation.getStopTBTeams.and.returnValue(
      of({ statusCode: 200, data: [{ vanID: 409, vanName: 'MMU 1' }] }),
    );
    dialog = jasmine.createSpyObj('ConfirmationDialogsService', [
      'alert',
      'confirm',
    ]);
    dialog.confirm.and.returnValue(of(true));

    TestBed.configureTestingModule({
      declarations: [ClinicalSpecialistWorkLocationMappingComponent],
      imports: [FormsModule, ReactiveFormsModule],
      schemas: [NO_ERRORS_SCHEMA],
      providers: [
        { provide: WorkLocationMapping, useValue: workLocation },
        { provide: ConfirmationDialogsService, useValue: dialog },
        {
          provide: SessionStorageService,
          useValue: { getItem: (key: string) => session[key] ?? null },
        },
      ],
    });
    component = TestBed.createComponent(
      ClinicalSpecialistWorkLocationMappingComponent,
    ).componentInstance;
    component.ngOnInit();
  });

  function fill() {
    component.form.patchValue({ user, service: stopTB });
    component.onServiceChange();
    component.form.patchValue({ state });
    component.onStateChange();
    component.form.patchValue({ district });
    component.onDistrictChange();
    component.form.patchValue({ block: tuA });
    component.onBlockChange();
    component.form.patchValue({ tus: [tuA, tuB], vanIDs: [409], role });
  }

  it('loads only clinical specialists and only the Stop TB serviceline', () => {
    expect(workLocation.getUserName).toHaveBeenCalledWith(13);
    expect(component.users).toEqual([user]);
    expect(component.services).toEqual([stopTB]);
  });

  it('cascades State into Nikshay districts, camps and roles, then District into TUs', () => {
    fill();
    expect(workLocation.getStates).toHaveBeenCalledWith(959, 8, false);
    expect(workLocation.getNikshayDistricts).toHaveBeenCalledWith(22);
    expect(workLocation.getStopTBTeams).toHaveBeenCalledWith(8, 13);
    expect(workLocation.getAllRoles).toHaveBeenCalledWith(1728);
    expect(workLocation.getNikshayTUs).toHaveBeenCalledWith(55);
    expect(component.camps.length).toBe(1);
    expect(component.tus).toEqual([tuA, tuB]);
  });

  it('ticks the Block under TU', () => {
    fill();
    component.form.patchValue({ tus: [] });
    component.onBlockChange();
    expect(component.form.value.tus).toEqual([tuA]);
  });

  it('clears the fields after State when the State changes', () => {
    fill();
    component.onStateChange();
    expect(component.form.value.district).toBeNull();
    expect(component.form.value.tus).toEqual([]);
    expect(component.form.value.vanIDs).toEqual([]);
    expect(component.form.value.role).toBeNull();
  });

  it('saves through the work-location save API, with the camps as vanIDs', () => {
    fill();
    expect(component.form.valid).toBeTrue();
    component.save();
    const [request] = workLocation.SaveWorkLocationMapping.calls.mostRecent()
      .args as any[];
    expect(request).toEqual([
      {
        previleges: [
          {
            ID: [
              {
                roleID: 152,
                teleConsultation: null,
                inbound: null,
                outbound: null,
              },
            ],
            providerServiceMapID: 1728,
            workingLocationID: null,
            stateID: 8,
            districtID: 55,
            blockID: 101,
            blockName: 'Bakawand',
            villageID: null,
            villageName: null,
            facilityID: null,
            nikshayTUID: '101,102',
            nikshayFacilityID: null,
            vanIDs: [409],
          },
        ],
        userID: 7,
        createdBy: 'admin',
        serviceProviderID: 13,
      },
    ]);
    expect(dialog.alert).toHaveBeenCalledWith(
      'Mapping saved successfully',
      'success',
    );
    expect(component.form.value.user).toBeNull();
  });

  it('requires at least one camp', () => {
    fill();
    component.form.patchValue({ vanIDs: [] });
    expect(component.form.invalid).toBeTrue();
    component.save();
    expect(workLocation.SaveWorkLocationMapping).not.toHaveBeenCalled();
  });

  it("lists only the clinical specialists' active mappings", () => {
    expect(component.mode).toBe('list');
    expect(component.mappings.data.map((m) => m.uSRMappingID)).toEqual([1]);
    expect(component.mappings.data[0].realName).toBe('Raj Roy');
  });

  it('opens Edit on the create form, filled with the saved mapping', () => {
    component.edit(component.mappings.data[0]);
    expect(component.mode).toBe('form');
    expect(workLocation.getNikshayUserMappingData).toHaveBeenCalledWith(1);
    const value = component.form.getRawValue();
    expect(value.user).toBe(user);
    expect(component.form.get('user')?.disabled).toBeTrue();
    expect(value.state).toBe(state);
    expect(value.district).toBe(district);
    expect(value.block).toBe(tuA);
    expect(value.tus).toEqual([tuA, tuB]);
    // Saved camps come from the listed mapping, kept even if the state no
    // longer offers one.
    expect(value.vanIDs).toEqual([409, 512]);
    expect(component.camps.map((camp) => camp.vanID)).toEqual([409, 512]);
    expect(value.role).toBe(role);
    expect(component.form.valid).toBeTrue();
  });

  it('updates the mapping in place on Edit', () => {
    component.edit(component.mappings.data[0]);
    component.save();
    expect(workLocation.SaveWorkLocationMapping).not.toHaveBeenCalled();
    expect(workLocation.UpdateWorkLocationMapping).toHaveBeenCalledWith(
      jasmine.objectContaining({
        uSRMappingID: 1,
        userID: 7,
        roleID: 152,
        providerServiceMapID: 1728,
        districtID: 55,
        blockID: 101,
        nikshayTUID: '101,102',
        vanIDs: [409, 512],
        modifiedBy: 'admin',
      }),
    );
    expect(component.mode).toBe('list');
    expect(component.form.get('user')?.enabled).toBeTrue();
  });

  it('makes Camps optional on Edit and required again on Create', () => {
    component.edit(component.mappings.data[0]);
    component.form.patchValue({ vanIDs: [] });
    expect(component.form.valid).toBeTrue();
    component.save();
    expect(workLocation.UpdateWorkLocationMapping).toHaveBeenCalledWith(
      jasmine.objectContaining({ vanIDs: [] }),
    );
    component.createNew();
    fill();
    component.form.patchValue({ vanIDs: [] });
    expect(component.form.invalid).toBeTrue();
  });

  it('reports a save the API rejected in the body, and keeps the form', () => {
    workLocation.SaveWorkLocationMapping.and.returnValue(
      of({ statusCode: 5000, errorMessage: 'Team not in state' }),
    );
    component.createNew();
    fill();
    component.save();
    expect(dialog.alert).toHaveBeenCalledWith('Team not in state', 'error');
    expect(dialog.alert).not.toHaveBeenCalledWith(
      'Mapping saved successfully',
      'success',
    );
    expect(component.mode).toBe('form');
    expect(component.form.value.user).toBe(user);
    expect(component.saving).toBeFalse();
  });

  it('clears the list search when returning to the list', () => {
    component.filterList('raj');
    component.createNew();
    component.showList();
    expect(component.mappings.filter).toBe('');
  });

  it('does not save an incomplete form', () => {
    component.save();
    expect(workLocation.SaveWorkLocationMapping).not.toHaveBeenCalled();
  });
});
