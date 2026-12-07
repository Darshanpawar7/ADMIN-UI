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
  ComponentFixture,
  fakeAsync,
  flush,
  TestBed,
} from '@angular/core/testing';
import { FormsModule, NgForm } from '@angular/forms';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { of } from 'rxjs';
import { MaterialModule } from 'src/app/core/material.module';
import { ConfirmationDialogsService } from 'src/app/core/services/dialog/confirmation.service';
import { dataService } from 'src/app/core/services/dataService/data.service';
import { CommonServices } from 'src/app/core/services/inventory-services/commonServices';
import { StockMovementService } from 'src/app/core/services/inventory-services/stock-movement.service';
import {
  ApiLevel,
  StoreContext,
} from 'src/app/core/services/inventory-services/stock-movement.model';
import { StockMovementComponent } from './stock-movement.component';
import { NEW_LOCAL_SUPPLIER, stockScreens } from './stock-movement.config';

const ok = <T>(data: T) =>
  of({ data, statusCode: 200, errorMessage: 'Success', status: 'Success' });
const fail = (errorMessage: string) =>
  of({ data: null as any, statusCode: 5000, errorMessage, status: 'Failure' });

const contextFor = (level: ApiLevel, canViewPrice = level === 'National') =>
  ({
    userID: 1,
    userName: 'store.user',
    usrMappingID: 77,
    roleName: 'Store Manager',
    level,
    storeID: 10,
    storeName: `${level} Store`,
    parentStoreID: 9,
    parentStoreName: 'Parent Store',
    stateID: 5,
    districtID: 61,
    blockID: null,
    providerServiceMapID: 1700,
    canViewPrice,
  }) as StoreContext;

describe('StockMovementComponent', () => {
  let fixture: ComponentFixture<StockMovementComponent>;
  let component: StockMovementComponent;
  let alertService: jasmine.SpyObj<ConfirmationDialogsService>;
  let api: jasmine.SpyObj<StockMovementService>;
  let commonservice: jasmine.SpyObj<CommonServices>;
  const stopTB = { serviceID: 12, serviceName: 'StopTB' };

  const validForm = () =>
    ({
      invalid: false,
      control: { markAllAsTouched: () => undefined },
      resetForm: () => undefined,
    }) as unknown as NgForm;

  const open = (id: string, level: ApiLevel, canViewPrice?: boolean) => {
    api.getUserStoreContext.and.returnValue(
      ok(contextFor(level, canViewPrice)),
    );
    const screen = stockScreens.find((s) => s.id === id);
    if (!screen) throw new Error('Unknown screen ' + id);
    component.screen = screen;
    component.ngOnChanges();
    if (component.needsServiceSelection) {
      component.selectServiceline(stopTB);
      component.selectState(1700);
    }
    fixture.detectChanges();
  };

  beforeEach(async () => {
    alertService = jasmine.createSpyObj('ConfirmationDialogsService', [
      'alert',
      'confirm',
    ]);
    alertService.confirm.and.returnValue(of(true));
    commonservice = jasmine.createSpyObj('CommonServices', [
      'getServiceLines',
      'getStatesOnServices',
    ]);
    commonservice.getServiceLines.and.returnValue(
      of({ data: [stopTB, { serviceID: 2, serviceName: 'MMU' }] }),
    );
    commonservice.getStatesOnServices.and.returnValue(
      of({
        data: [
          { stateID: 5, stateName: 'Odisha', providerServiceMapID: 1700 },
          { stateID: 6, stateName: 'Assam', providerServiceMapID: 1701 },
        ],
      }),
    );
    api = jasmine.createSpyObj('StockMovementService', [
      'setUsrMappingID',
      'getUserStoreContext',
      'getManufacturers',
      'getSuppliers',
      'saveLocalSupplier',
      'getItemsByClass',
      'getItemBatches',
      'getStatesByCountry',
      'getDistricts',
      'getBlocks',
      'getCamps',
      'saveStockEntry',
      'getNewTransferInfo',
      'saveTransfer',
      'getTransferReceipt',
      'getPendingTransfers',
      'getTransferLines',
      'saveReceipt',
      'uploadReceiptDocument',
      'downloadReceiptTemplate',
      'uploadLocalPurchaseInvoice',
      'saveLocalPurchase',
      'getLocalPurchaseList',
      'getLocalPurchaseByID',
      'approveLocalPurchase',
      'downloadDocument',
      'saveCampIssue',
    ]);
    api.getManufacturers.and.returnValue(
      ok([
        {
          manufacturerID: 12,
          manufacturerCode: 'M1',
          manufacturerName: 'Acme',
        },
      ]),
    );
    api.getSuppliers.and.returnValue(
      ok([
        { supplierID: 18, supplierName: 'Medi Distributors', isLocal: false },
      ]),
    );
    api.getItemsByClass.and.callFake((itemClass) =>
      ok([
        {
          itemID: itemClass === 'Medicines' ? 88 : 44,
          itemCode: 'I1',
          itemName: itemClass === 'Medicines' ? 'Rifampicin' : 'Cotton',
          itemClass,
          uomName: 'Nos',
        },
      ]),
    );
    api.getItemBatches.and.returnValue(
      ok([
        {
          batchNo: 'B1',
          expiryDate: '2028-06-30',
          availableQty: 1000,
          unitCost: 12.5,
          nearExpiry: false,
        },
        {
          batchNo: 'B2',
          expiryDate: '2027-01-15',
          availableQty: 50,
          unitCost: 10,
          nearExpiry: true,
        },
      ]),
    );
    // Location master answers with { data: [...] }; blocks use other field names.
    api.getStatesByCountry.and.returnValue(
      of({ data: [{ stateID: 5, stateName: 'Odisha' }] }),
    );
    api.getDistricts.and.returnValue(
      of({ data: [{ districtID: 61, districtName: 'Khordha' }] }),
    );
    api.getBlocks.and.returnValue(
      of([{ districtBlockID: 301, districtBlockName: 'Jatni' }]),
    );
    api.getCamps.and.returnValue(ok([{ campID: 6, campName: 'Camp A' }]));
    api.getNewTransferInfo.and.returnValue(
      ok({
        transferNo: 'TRF/NAT/2026/000009',
        transferDate: '2026-12-04',
        fromStoreID: 10,
        fromStoreName: 'National Store',
      }),
    );
    api.getPendingTransfers.and.returnValue(
      ok([
        {
          transferID: 71,
          transferNo: 'TRF/NAT/2026/000001',
          transferDate: '2026-12-01',
          fromStoreID: 1,
          fromStoreName: 'National Store',
          status: 'In Transit',
        },
      ]),
    );
    api.getTransferLines.and.returnValue(
      ok({
        transferID: 71,
        transferNo: 'TRF/NAT/2026/000001',
        transferDate: '2026-12-01',
        receivingStoreName: 'Odisha State Store',
        receivedBy: 'Ravi',
        items: [
          {
            transferItemID: 301,
            itemID: 88,
            itemName: 'Rifampicin',
            batchNo: 'B1',
            expiryDate: '2028-06-30',
            transferredQty: 300,
            pendingQty: 300,
          },
          {
            transferItemID: 302,
            itemID: 44,
            itemName: 'Cotton',
            batchNo: 'C1',
            expiryDate: '2028-01-01',
            transferredQty: 100,
            pendingQty: 0,
          },
        ],
      }),
    );
    api.getLocalPurchaseList.and.returnValue(ok({ items: [], totalCount: 0 }));

    await TestBed.configureTestingModule({
      declarations: [StockMovementComponent],
      imports: [FormsModule, MaterialModule, NoopAnimationsModule],
      providers: [
        { provide: ConfirmationDialogsService, useValue: alertService },
        { provide: StockMovementService, useValue: api },
        { provide: CommonServices, useValue: commonservice },
        { provide: dataService, useValue: { uid: 501, uname: 'store.user' } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(StockMovementComponent);
    component = fixture.componentInstance;
  });

  it('renders every screen for each allowed level without errors', () => {
    for (const screen of stockScreens) {
      for (const level of screen.levels) {
        fixture = TestBed.createComponent(StockMovementComponent);
        component = fixture.componentInstance;
        open(screen.id, level === 'Block / TU' ? 'Block/TU' : level);
        expect(component.canEnter)
          .withContext(screen.id + level)
          .toBeTrue();
        expect(fixture.nativeElement.textContent).toContain(screen.title);
      }
    }
  });

  it('uses Material fields only, with no Bootstrap form controls', () => {
    open('stock-entry', 'National');
    const element: HTMLElement = fixture.nativeElement;
    expect(element.querySelector('.form-control, .form-select')).toBeNull();
    expect(element.querySelectorAll('mat-form-field').length).toBeGreaterThan(
      0,
    );
  });

  describe('user context (L1)', () => {
    it('takes level, store and mapping from the API', () => {
      open('transfer', 'Block/TU');
      expect(component.level).toBe('Block / TU');
      expect(api.setUsrMappingID).toHaveBeenCalledWith(77);
    });

    it('blocks a screen that is not for the user level', () => {
      open('transfer', 'Block/TU');
      expect(component.canEnter).toBeFalse();
      expect(component.blockedMessage).toContain('National, State, District');
      expect(fixture.nativeElement.querySelector('form')).toBeNull();
    });

    it('blocks a user without an Inventory store', () => {
      api.getUserStoreContext.and.returnValue(
        ok({ ...contextFor('National'), storeID: null }),
      );
      component.screen = stockScreens[2];
      component.ngOnChanges();
      expect(component.blockedMessage).toContain('not mapped');
    });
  });

  describe('Stock Entry: Serviceline → State (SE1)', () => {
    it('shows only the Serviceline and State selection at first', () => {
      component.screen = stockScreens[0];
      component.ngOnChanges();
      fixture.detectChanges();

      expect(commonservice.getServiceLines).toHaveBeenCalledWith(501);
      expect(component.serviceLines.length).toBe(2);
      expect(api.getUserStoreContext).not.toHaveBeenCalled();
      expect(component.canEnter).toBeFalse();
      expect(fixture.nativeElement.querySelector('form')).toBeNull();
    });

    it('loads the states of the serviceline, then the store of the state', () => {
      api.getUserStoreContext.and.returnValue(ok(contextFor('National')));
      component.screen = stockScreens[0];
      component.ngOnChanges();

      component.selectServiceline(stopTB);
      expect(commonservice.getStatesOnServices).toHaveBeenCalledWith(
        501,
        12,
        false,
      );
      expect(component.states.length).toBe(2);

      component.selectState(1700);
      expect(api.getUserStoreContext).toHaveBeenCalledWith(1700);
      expect(component.stateName).toBe('Odisha');
      expect(component.canEnter).toBeTrue();
      expect(api.getManufacturers).toHaveBeenCalledWith(1700);
    });

    it('asks before a new state clears entered data', () => {
      open('stock-entry', 'National');
      component.values['reference'] = 'REF-1';
      alertService.confirm.and.returnValue(of(false));

      component.selectState(1701);

      expect(alertService.confirm).toHaveBeenCalled();
      expect(api.getUserStoreContext).not.toHaveBeenCalledWith(1701);
      expect(component.values['reference']).toBe('REF-1');
    });

    it('loads lookups without local suppliers', () => {
      open('stock-entry', 'National');
      expect(api.getSuppliers).toHaveBeenCalledWith(false, 1700);
      expect(component.options['manufacturer'][0].label).toBe('Acme');
      expect(api.getItemsByClass).toHaveBeenCalledWith('Consumables', false);
    });

    it('sends the invoice with API dates and reports the saved number', fakeAsync(() => {
      open('stock-entry', 'National');
      api.saveStockEntry.and.returnValue(
        ok({
          stockEntryID: 51,
          stockEntryNo: 'STE/NAT/2026/000001',
          invoiceCostMismatch: true,
        }),
      );
      Object.assign(component.values, {
        reference: 'REF-001',
        date: new Date(2026, 11, 1),
        manufacturer: 12,
        supplier: 18,
        invoice: 'INV-1',
        invoiceDate: new Date(2026, 10, 29),
        invoiceCost: 12600,
      });
      component.lines = [
        { item: 44, qty: 1000, cost: 12.5, batch: '', expiry: null },
      ];

      component.submit(validForm());
      flush();

      const body = api.saveStockEntry.calls.mostRecent().args[0];
      expect(body.providerServiceMapID).toBe(1700);
      expect(body.entryDate).toBe('2026-12-01');
      expect(body.invoiceDate).toBe('2026-11-29');
      expect(body.poNo).toBeNull();
      expect(body.items[0]).toEqual({
        itemID: 44,
        quantity: 1000,
        unitCost: 12.5,
        batchNo: null,
        expiryDate: null,
      });
      expect(alertService.alert).toHaveBeenCalledWith(
        jasmine.stringMatching(
          'STE/NAT/2026/000001 saved. Note: the invoice cost differs',
        ),
        'success',
      );
    }));

    it('shows the API validation message (statusCode 5000)', fakeAsync(() => {
      open('stock-entry', 'National');
      api.saveStockEntry.and.returnValue(
        fail('Invoice number already used for this supplier.'),
      );
      component.lines = [{ item: 44, qty: 1, cost: 1 }];
      component.submit(validForm());
      flush();
      expect(alertService.alert).toHaveBeenCalledWith(
        'Invoice number already used for this supplier.',
        'error',
      );
      expect(component.saving).toBeFalse();
    }));
  });

  describe('Transfer (TR1, TR2, TR4)', () => {
    it('uses the State chosen at the top as the destination state', () => {
      open('transfer', 'National');
      expect(component.values['number']).toBe('TRF/NAT/2026/000009');
      expect(api.getStatesByCountry).not.toHaveBeenCalled();
      expect(component.fields.some((f) => f.key === 'state')).toBeFalse();
      expect(component.values['state']).toBe(5);
      expect(api.getDistricts).toHaveBeenCalledWith(5);
      expect(component.values['destination']).toBe('Odisha (State)');

      component.setValue('district', 61);
      expect(api.getBlocks).toHaveBeenCalledWith(61);
      expect(component.options['block']).toEqual([
        { value: 301, label: 'Jatni' },
      ]);
      expect(component.values['destination']).toBe('Khordha (District)');

      component.setValue('block', 301);
      expect(component.values['destination']).toBe('Jatni (Block / TU)');
    });

    it('starts from Serviceline → State and loads that store', () => {
      component.screen = stockScreens[1];
      component.ngOnChanges();
      expect(api.getUserStoreContext).not.toHaveBeenCalled();
      expect(api.getNewTransferInfo).not.toHaveBeenCalled();

      api.getUserStoreContext.and.returnValue(ok(contextFor('National')));
      component.selectServiceline(stopTB);
      component.selectState(1700);

      expect(api.getUserStoreContext).toHaveBeenCalledWith(1700);
      expect(api.getNewTransferInfo).toHaveBeenCalled();
      expect(api.getItemsByClass).toHaveBeenCalledWith('Consumables', true);
    });

    it('lets National stop at State, District or Block / TU', fakeAsync(() => {
      open('transfer', 'National');
      api.saveTransfer.and.returnValue(
        ok({
          transferID: 72,
          transferNo: 'TRF/NAT/2026/000010',
          transferDate: '2026-12-07',
          toStoreID: 31,
          toStoreName: 'Khordha District Store',
          status: 'In Transit',
        }),
      );
      api.getTransferReceipt.and.returnValue(
        ok({ transferNo: 'TRF/NAT/2026/000010' } as any),
      );
      // Odisha comes from the top selection; only the district is picked here.
      component.setValue('district', 61);
      Object.assign(component.values, { reference: 'R2' });
      component.lines = [{ item: 88, batch: 'B1', qty: 10, stock: 1000 }];

      component.submit(validForm());
      flush();

      const body = api.saveTransfer.calls.mostRecent().args[0];
      expect(body.providerServiceMapID).toBe(1700);
      expect(body.toStateID).toBe(5);
      expect(body.toDistrictID).toBe(61);
      expect(body.toBlockID).toBeNull();
    }));

    it('sends only toDistrictID for a State sender', fakeAsync(() => {
      open('transfer', 'State');
      expect(api.getDistricts).toHaveBeenCalledWith(5);
      expect(api.getStatesByCountry).not.toHaveBeenCalled();
      api.saveTransfer.and.returnValue(
        ok({
          transferID: 71,
          transferNo: 'TRF/OD/2026/000001',
          transferDate: '2026-12-04',
          toStoreID: 31,
          toStoreName: 'Kamrup District Store',
          status: 'In Transit',
        }),
      );
      api.getTransferReceipt.and.returnValue(
        ok({ transferNo: 'TRF/OD/2026/000001' } as any),
      );
      Object.assign(component.values, { reference: 'R1', district: 61 });
      component.lines = [{ item: 88, batch: 'B1', qty: 300, stock: 1000 }];

      component.submit(validForm());
      flush();

      const body = api.saveTransfer.calls.mostRecent().args[0];
      expect(body.toStateID).toBeNull();
      expect(body.toDistrictID).toBe(61);
      expect(body.toBlockID).toBeNull();
      expect(api.getTransferReceipt).toHaveBeenCalledWith(71);
      expect(component.transferReceipt?.transferNo).toBe('TRF/OD/2026/000001');
    }));

    it('loads batches and flags the near-expiry batch from the API', () => {
      open('transfer', 'National');
      const line = component.lines[0];
      component.changeSelection(line, 'item', 88);
      expect(api.getItemBatches).toHaveBeenCalledWith(88);
      component.changeSelection(line, 'batch', 'B2');
      expect(line['stock']).toBe(50);
      expect(component.isNearExpiry(line)).toBeTrue();
      component.changeSelection(line, 'batch', 'B1');
      expect(component.isNearExpiry(line)).toBeFalse();
    });

    it('blocks a quantity above available stock before calling the API', () => {
      open('transfer', 'National');
      component.lines = [{ item: 88, batch: 'B2', qty: 60, stock: 50 }];
      component.submit(validForm());
      expect(alertService.alert).toHaveBeenCalledWith(
        'Total quantity for batch B2 exceeds available stock (50).',
        'error',
      );
      expect(api.saveTransfer).not.toHaveBeenCalled();
    });

    it('hides unit cost when the user cannot view prices', () => {
      open('transfer', 'State', false);
      expect(component.lineFields.some((f) => f.key === 'cost')).toBeFalse();
      // The store context is loaded once per screen component.
      fixture = TestBed.createComponent(StockMovementComponent);
      component = fixture.componentInstance;
      open('transfer', 'National', true);
      expect(component.lineFields.some((f) => f.key === 'cost')).toBeTrue();
    });
  });

  describe('Receipt (RC1–RC3, RC5)', () => {
    it('loads only pending lines and limits the receipt date', () => {
      open('receipt', 'District');
      component.setValue('transfer', 71);
      expect(component.lines.length).toBe(1);
      expect(component.lines[0]['transferItemID']).toBe(301);
      expect(component.values['receiver']).toBe('Ravi');
      expect(component.minDate('date')).toEqual(new Date(2026, 11, 1));
    });

    it('sends a reason only for short lines', fakeAsync(() => {
      open('receipt', 'District');
      component.setValue('transfer', 71);
      api.saveReceipt.and.returnValue(
        ok({
          receiptID: 72,
          receiptNo: 'RCP/OD/2026/000001',
          transferStatus: 'Received',
          discrepancyIDs: [9],
        }),
      );
      Object.assign(component.lines[0], {
        actual: 280,
        damaged: 15,
        reason: 'Damaged in transit',
        damageRemarks: 'Carton wet',
      });

      component.submit(validForm());
      flush();

      const body = api.saveReceipt.calls.mostRecent().args[0];
      expect(body.entryMethod).toBe('Manual');
      expect(body.items[0]).toEqual({
        transferItemID: 301,
        actualQty: 280,
        damagedQty: 15,
        reason: 'Damaged in transit',
        damageRemarks: 'Carton wet',
      });
    }));

    it('fills lines from an uploaded Excel file at State level', () => {
      open('receipt', 'State');
      component.setValue('transfer', 71);
      component.setValue('method', 'Upload document');
      api.uploadReceiptDocument.and.returnValue(
        ok({
          documentID: 15,
          lines: [{ transferItemID: 301, actualQty: 290, damagedQty: 10 }],
          errors: [],
        }),
      );
      const file = new File(['x'], 'receipt.xlsx');
      const input = {
        files: [file],
        value: 'receipt.xlsx',
      } as unknown as HTMLInputElement;
      const field = component.fields.find((f) => f.key === 'upload');
      if (!field) throw new Error('upload field not shown');

      component.selectFile(input, field);

      expect(api.uploadReceiptDocument).toHaveBeenCalledWith(71, file);
      expect(component.values['documentID']).toBe(15);
      expect(component.lines[0]['actual']).toBe(290);
      expect(component.missingRequiredFile).toBeFalse();
    });
  });

  describe('Local Purchase (LP1–LP5)', () => {
    it('shows the mandatory Invoice Cost and splits cost by total quantity', () => {
      open('local-purchase', 'Block/TU', false);
      const invoiceCost = component.fields.find((f) => f.key === 'invoiceCost');
      expect(invoiceCost?.required).toBeTrue();
      component.values['invoiceCost'] = 2400;
      component.lines = [{ qty: 150 }, { qty: 50 }];
      expect(component.perItemCost).toBe('₹ 12.00');
    });

    it('adds a new local supplier before saving the purchase', fakeAsync(() => {
      open('local-purchase', 'District', false);
      api.saveLocalSupplier.and.returnValue(
        ok({ supplierID: 204, supplierName: 'Ram Medicals' }),
      );
      api.saveLocalPurchase.and.returnValue(
        ok({
          localPurchaseID: 1,
          localPurchaseNo: 'LP/KHO/2026/000001',
          approvalStatus: 'Pending',
          perItemCost: 12,
        }),
      );
      Object.assign(component.values, {
        manufacturer: 12,
        supplier: NEW_LOCAL_SUPPLIER,
        localSupplier: 'Ram Medicals',
        invoice: 'LP-1',
        invoiceDate: new Date(2026, 11, 2),
        invoiceCost: 2400,
        invoiceDocumentID: 15,
      });
      component.lines = [{ item: 44, qty: 200 }];

      component.submit(validForm());
      flush();

      expect(api.saveLocalSupplier).toHaveBeenCalledWith({
        supplierName: 'Ram Medicals',
      });
      const body = api.saveLocalPurchase.calls.mostRecent().args[0];
      expect(body.supplierID).toBe(204);
      expect(body.invoiceDocumentID).toBe(15);
    }));

    it('lets a State user approve District purchases without the entry form', fakeAsync(() => {
      api.getLocalPurchaseList.and.returnValue(
        ok({
          items: [
            {
              localPurchaseID: 1,
              localPurchaseNo: 'LP/KHO/2026/000001',
            } as any,
          ],
          totalCount: 1,
        }),
      );
      open('local-purchase', 'State', false);
      expect(component.canEnter).toBeFalse();
      expect(component.canApprove).toBeTrue();
      expect(component.blockedMessage).toBe('');
      expect(api.getLocalPurchaseList).toHaveBeenCalledWith(
        'ForApproval',
        jasmine.objectContaining({ status: 'Pending' }),
      );
      expect(component.pendingApprovals.length).toBe(1);

      api.getLocalPurchaseByID.and.returnValue(
        ok({
          localPurchaseID: 1,
          localPurchaseNo: 'LP/KHO/2026/000001',
          items: [],
        } as any),
      );
      api.approveLocalPurchase.and.returnValue(
        ok({ localPurchaseID: 1, approvalStatus: 'Rejected' }),
      );
      component.openApproval(component.pendingApprovals[0]);
      component.approvalForm = { action: 'Reject', reason: ' Wrong invoice ' };
      component.submitApproval(validForm());
      flush();

      expect(api.approveLocalPurchase).toHaveBeenCalledWith(
        1,
        'Reject',
        'Wrong invoice',
      );
      expect(component.approval).toBeNull();
    }));
  });

  describe('Issue to Camp (IC1)', () => {
    it('lists in-stock items of both classes and camps', () => {
      open('issue-to-camp', 'Block/TU');
      expect(api.getItemsByClass).toHaveBeenCalledWith('Consumables', true);
      expect(api.getItemsByClass).toHaveBeenCalledWith('Medicines', true);
      expect(component.options['item'].length).toBe(2);
      expect(component.options['camp'][0].label).toBe('Camp A');
    });

    it('blocks a return above the issued quantity', () => {
      open('issue-to-camp', 'Block/TU');
      component.lines = [
        { item: 44, batch: 'B1', qty: 10, returned: 12, stock: 100 },
      ];
      component.submit(validForm());
      expect(alertService.alert).toHaveBeenCalledWith(
        'Returned quantity cannot exceed issued quantity.',
        'error',
      );
      expect(api.saveCampIssue).not.toHaveBeenCalled();
    });
  });

  it('blocks the save and alerts when mandatory fields are missing', () => {
    open('stock-entry', 'National');
    const form = {
      invalid: true,
      control: { markAllAsTouched: jasmine.createSpy() },
    };

    component.submit(form as unknown as NgForm);

    expect(form.control.markAllAsTouched).toHaveBeenCalled();
    expect(alertService.alert).toHaveBeenCalledWith(
      'Please fill all mandatory fields.',
      'error',
    );
    expect(api.saveStockEntry).not.toHaveBeenCalled();
  });
});
