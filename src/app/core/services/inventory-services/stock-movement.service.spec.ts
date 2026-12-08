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
import { TestBed } from '@angular/core/testing';
import {
  HttpClientTestingModule,
  HttpTestingController,
} from '@angular/common/http/testing';
import { ConfigService } from '../config/config.service';
import { StockMovementService } from './stock-movement.service';

describe('StockMovementService', () => {
  let service: StockMovementService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule],
      providers: [
        StockMovementService,
        {
          provide: ConfigService,
          useValue: {
            getAdminBaseUrl: () => 'https://amrit/admin-api/',
            getCommonBaseURL: () => 'https://amrit/common-api/',
          },
        },
      ],
    });
    service = TestBed.inject(StockMovementService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('posts lookups under /inventory/ without a mapping until one is set', () => {
    service.getItemBatches(88).subscribe();
    const request = http.expectOne(
      'https://amrit/admin-api/inventory/getItemBatches',
    );
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ itemID: 88 });
    request.flush({ data: [], statusCode: 200 });
  });

  it('adds usrMappingID to every call except the user context', () => {
    service.setUsrMappingID(77);

    service.getUserStoreContext().subscribe();
    http
      .expectOne('https://amrit/admin-api/inventory/getUserStoreContext')
      .flush({ statusCode: 200 });

    service.getTransferLines(71).subscribe();
    const request = http.expectOne(
      'https://amrit/admin-api/inventory/receipt/getTransferLines',
    );
    expect(request.request.body).toEqual({ transferID: 71, usrMappingID: 77 });
    request.flush({ statusCode: 200 });
  });

  it('uploads files as multipart form data', () => {
    service.setUsrMappingID(77);
    const file = new File(['x'], 'receipt.xlsx');

    service.uploadReceiptDocument(71, file).subscribe();

    const request = http.expectOne(
      'https://amrit/admin-api/inventory/receipt/uploadDocument',
    );
    const body = request.request.body as FormData;
    expect(body instanceof FormData).toBeTrue();
    expect(body.get('transferID')).toBe('71');
    expect(body.get('usrMappingID')).toBe('77');
    expect((body.get('file') as File).name).toBe('receipt.xlsx');
    request.flush({ statusCode: 200, data: { documentID: 15 } });
  });

  it('reads State → District → Block / TU from the location master', () => {
    service.getStatesByCountry(1).subscribe();
    service.getDistricts(5).subscribe();
    service.getBlocks(61).subscribe();

    for (const url of [
      'https://amrit/common-api/location/states/1',
      'https://amrit/common-api/location/districts/5',
      'https://amrit/common-api/location/taluks/61',
    ]) {
      const request = http.expectOne(url);
      expect(request.request.method).toBe('GET');
      request.flush({ data: [] });
    }
  });

  it('downloads the receipt template as a file', () => {
    service.downloadReceiptTemplate(71).subscribe();
    const request = http.expectOne(
      'https://amrit/admin-api/inventory/receipt/downloadTemplate',
    );
    expect(request.request.responseType).toBe('blob');
    request.flush(new Blob(['xlsx']));
  });
});
