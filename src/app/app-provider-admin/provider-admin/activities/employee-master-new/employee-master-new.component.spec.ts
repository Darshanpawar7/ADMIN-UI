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
import { ComponentFixture, TestBed, waitForAsync } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatDialog } from '@angular/material/dialog';
import { MatSelectModule } from '@angular/material/select';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatRadioModule } from '@angular/material/radio';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatNativeDateModule } from '@angular/material/core';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { of } from 'rxjs';

import { EmployeeMasterNewComponent } from './employee-master-new.component';
import { EmployeeMasterNewServices } from 'src/app/app-provider-admin/provider-admin/activities/services/employee-master-new-services.service';
import { dataService } from 'src/app/core/services/dataService/data.service';
import { ConfirmationDialogsService } from 'src/app/core/services/dialog/confirmation.service';
import { SessionStorageService } from 'Common-UI/src/registrar/services/session-storage.service';

const FakeEmployeeMasterNewServices = {
  getAllUsers: (_serviceProviderID?: any) => of({ data: [] }),
  createNewUser: (_request?: any) => of({ statusCode: 200, data: {} }),
};

const FakeDataService = {
  uname: 'admin',
};

const FakeConfirmationDialogsService = {
  alert: (_msg?: any, _type?: any) => undefined,
  confirm: (_title?: any, _msg?: any) => of(true),
};

const FakeMatDialog = {
  open: (_component?: any, _config?: any) => ({
    afterClosed: () => of(undefined),
  }),
};

const sessionValues: Record<string, any> = {
  service_providerID: 'serviceProviderID',
};
const FakeSessionStorageService = {
  getItem: (key: string) => sessionValues[key] ?? null,
};

describe('EmployeeMasterNewComponent', () => {
  let component: EmployeeMasterNewComponent;
  let fixture: ComponentFixture<EmployeeMasterNewComponent>;

  beforeEach(waitForAsync(() => {
    TestBed.configureTestingModule({
      declarations: [EmployeeMasterNewComponent],
      schemas: [NO_ERRORS_SCHEMA],
      imports: [
        FormsModule,
        MatFormFieldModule,
        MatInputModule,
        MatSelectModule,
        MatCheckboxModule,
        MatRadioModule,
        MatDatepickerModule,
        MatNativeDateModule,
        NoopAnimationsModule,
      ],
      providers: [
        {
          provide: EmployeeMasterNewServices,
          useValue: FakeEmployeeMasterNewServices,
        },
        { provide: dataService, useValue: FakeDataService },
        {
          provide: ConfirmationDialogsService,
          useValue: FakeConfirmationDialogsService,
        },
        { provide: MatDialog, useValue: FakeMatDialog },
        { provide: SessionStorageService, useValue: FakeSessionStorageService },
      ],
    }).compileComponents();
  }));

  beforeEach(() => {
    // Deliberately not calling fixture.detectChanges(): the real template
    // relies on mat-table/matPaginator directives whose modules aren't
    // imported here, and these tests only exercise component logic, not
    // the rendered DOM. ngOnInit is run explicitly instead.
    fixture = TestBed.createComponent(EmployeeMasterNewComponent);
    component = fixture.componentInstance;
    component.ngOnInit();
  });

  it('should be created', () => {
    expect(component).toBeTruthy();
  });

  describe('Clinical Specialist checkbox', () => {
    it('picks External User when ticked', () => {
      component.userType = false;
      component.isClinicalSpecialist = true;
      component.onClinicalSpecialistChange();
      expect(component.userType).toBeTrue();
      expect(component.manipulateEMpIDAndDOJ).toBeTrue();
    });

    it('is unticked when Internal User is picked', () => {
      component.isClinicalSpecialist = true;
      component.changeUserType(false);
      expect(component.isClinicalSpecialist).toBeFalse();
    });

    it('sends the specialist fields and flag through createNewUser', () => {
      const create = spyOn(
        FakeEmployeeMasterNewServices,
        'createNewUser',
      ).and.callThrough();
      spyOn(component, 'getAllUserDetails');
      component.objs.data = [
        {
          firstname: 'Asha',
          isExternal: true,
          isClinicianSpecialist: true,
          whatsAppNo: '9876543210',
          specialistType: 'CHEST_PHYSICIAN',
          registrationNo: 'NMC-CG-12345',
          placeOfWork: null,
          specialisation: 'Pulmonology',
        },
        { firstname: 'Ravi', isExternal: false },
      ];
      component.createUser();
      const [specialist, employee] = create.calls.mostRecent().args[0];
      expect(specialist).toEqual(
        jasmine.objectContaining({
          firstName: 'Asha',
          isExternal: true,
          isClinicianSpecialist: true,
          whatsAppNo: '9876543210',
          specialistType: 'CHEST_PHYSICIAN',
          registrationNo: 'NMC-CG-12345',
          placeOfWork: null,
          specialisation: 'Pulmonology',
        }),
      );
      expect(employee.isClinicianSpecialist).toBeFalse();
      expect(employee.whatsAppNo).toBeUndefined();
      expect('place' in specialist).toBeFalse();
    });
  });

  it('clears the specialist fields on reset, so they do not carry over', () => {
    const fakeForm = () =>
      ({
        resetForm: () => undefined,
        form: { patchValue: () => undefined },
      }) as any;
    component.userCreationForm = fakeForm();
    component.demographicsDetailsForm = fakeForm();
    component.communicationDetailsForm = fakeForm();
    spyOn(component, 'resetDob');
    spyOn(component, 'resetDoj');
    Object.assign(component, {
      whatsAppNo: '9876543210',
      specialistType: 'RADIOLOGIST',
      registrationNo: 'NMC-1',
      placeOfWork: 'Raipur',
      specialisation: 'Chest',
    });
    component.resetAllForms();
    expect(component.whatsAppNo).toBeNull();
    expect(component.specialistType).toBeNull();
    expect(component.registrationNo).toBeNull();
    expect(component.placeOfWork).toBeNull();
    expect(component.specialisation).toBeNull();
  });

  it('accepts only Indian mobile numbers for WhatsApp', () => {
    const pattern = component.indianMobilePattern;
    expect(pattern.test('9876543210')).toBeTrue();
    expect(pattern.test('6000000000')).toBeTrue();
    expect(pattern.test('5876543210')).toBeFalse();
    expect(pattern.test('987654321')).toBeFalse();
    expect(pattern.test('98765432101')).toBeFalse();
    expect(pattern.test('98765 4321')).toBeFalse();
  });
});
