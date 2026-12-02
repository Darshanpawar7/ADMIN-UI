import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { ConfigService } from 'src/app/core/services/config/config.service';
// import { Observable } from 'rxjs/Observable';
// import 'rxjs/add/operator/catch';
// import 'rxjs/add/operator/map';
// import { InterceptedHttp } from '../../http.interceptor';
// import { SecurityInterceptedHttp } from '../../http.securityinterceptor';

@Injectable()
export class ItemService {
  adminBaseUrl: any;
  getItemsUrl: any;
  getItemsCategoryUrl: any;
  getDosageUrl: any;
  getAllPharmacologyCategoryUrl: any;
  getAllManufacturersUrl: any;
  getAllUomUrl: any;
  checkiTemCodeUniqueUrl: any;
  getAllRoutesUrl: any;
  createItemUrl: any;
  updateItemUrl: any;
  itemActivationDeactivationUrl: any;
  setDiscontinueUrl: any;

  constructor(
    private http: HttpClient,
    public basepaths: ConfigService,
  ) {
    this.adminBaseUrl = this.basepaths.getAdminBaseUrl();
  }
  getAllItems(serviceMapID: any) {
    console.log('serviceMapID', serviceMapID);
    this.getItemsUrl = this.adminBaseUrl + 'getItemMaster/' + serviceMapID;
    return this.http.get(this.getItemsUrl);
    // .map(this.extractData)
    // .catch(this.handleError)
  }
  getAllItemsCategory(serviceMapID: any, flag: any) {
    console.log('serviceMapID', serviceMapID, flag);
    this.getItemsCategoryUrl =
      this.adminBaseUrl + 'getItemCategory/' + serviceMapID + '/' + flag;
    return this.http.get(this.getItemsCategoryUrl);
    // .map(this.extractData)
    // .catch(this.handleError)
  }
  getAllDosages(serviceMapID: any) {
    this.getDosageUrl = this.adminBaseUrl + 'getItemForm' + '/' + serviceMapID;
    return this.http.get(this.getDosageUrl);
    // .map(this.extractData)
    // .catch(this.handleError)
  }
  getAllPharmacologyCategory(serviceMapId: any) {
    console.log('pharmacology list', serviceMapId);
    this.getAllPharmacologyCategoryUrl =
      this.adminBaseUrl + 'getPharmacologicalcategory';
    return this.http.post(this.getAllPharmacologyCategoryUrl, {
      providerServiceMapID: serviceMapId,
    });
    // .map(this.extractData)
    // .catch(this.handleError)
  }
  getAllManufacturers(serviceMapId: any) {
    console.log('manufacturer list', serviceMapId);
    this.getAllManufacturersUrl = this.adminBaseUrl + 'getManufacturer';
    return this.http.post(this.getAllManufacturersUrl, {
      providerServiceMapID: serviceMapId,
    });
    // .map(this.extractData)
    // .catch(this.handleError)
  }
  getAllUoms(serviceMapId: any) {
    console.log('uom list', serviceMapId);

    this.getAllUomUrl = this.adminBaseUrl + 'getUom';
    return this.http.post(this.getAllUomUrl, {
      providerServiceMapID: serviceMapId,
    });
    // .map(this.extractData)
    // .catch(this.handleError)
  }
  getAllRoutes(serviceMapId: any) {
    console.log('route list', serviceMapId);
    this.getAllRoutesUrl =
      this.adminBaseUrl + 'getItemRoute' + '/' + serviceMapId;
    return this.http.get(this.getAllRoutesUrl);
    // .map(this.extractData)
    // .catch(this.handleError)
  }
  createItem(bufferItem: any) {
    this.createItemUrl = this.adminBaseUrl + 'createItemMaster';
    return this.http.post(this.createItemUrl, bufferItem);
    // .map(this.extractData)
    // .catch(this.handleError)
  }
  updateItem(updateItemObject: any) {
    this.updateItemUrl = this.adminBaseUrl + 'editItemMaster';
    return this.http.post(this.updateItemUrl, updateItemObject);
    // .map(this.extractData)
    // .catch(this.handleError)
  }

  confirmItemCodeUnique(code: any, type: any, serviceID: any) {
    this.checkiTemCodeUniqueUrl = this.adminBaseUrl + 'checkCode';
    return this.http.post(this.checkiTemCodeUniqueUrl, {
      code: code,
      name: type,
      providerServiceMapID: serviceID,
    });
    //   .map( res => res.json());
  }

  itemActivationDeactivation(itemID: any, flag: any) {
    this.itemActivationDeactivationUrl =
      this.adminBaseUrl + 'blockItemMaster' + '/' + itemID + '/' + flag;
    return this.http.get(this.itemActivationDeactivationUrl);
    // .map(this.extractData)
    // .catch(this.handleError)
  }
  setDiscontinue(itemId: any, deleteFlag: any) {
    this.setDiscontinueUrl =
      this.adminBaseUrl +
      'discontinueItemMaster' +
      '/' +
      itemId +
      '/' +
      deleteFlag;
    return this.http.get(this.setDiscontinueUrl);
    // .map(this.extractData)
    // .catch(this.handleError)
  }

  createAssetItem(bufferItem: any) {
    this.createItemUrl = this.adminBaseUrl + 'assetManagement/save';
    return this.http.post(this.createItemUrl, bufferItem);
    // .map(this.extractData)
    // .catch(this.handleError)
  }

  getAsset(assetType?: string) {
    let params = new HttpParams();
    if (assetType) {
      params = params.set('assetType', assetType);
    }
    return this.http.get(this.adminBaseUrl + 'assetManagement/getAll', {
      params,
    });
  }

  //     private extractCustomData(res: Response) {
  //     if (res.json().data) {
  //         console.log('Item Master Custom Service', res.json().data);
  //         return res.json().data;
  //     } else {
  //         return Observable.throw(res.json());
  //     }
  // }
  //     private extractData(res: Response) {
  //     if (res.json().data && res.json().statusCode == 200) {
  //         console.log('Item Master Service', res.json(), res.json().data);
  //         return res.json().data;
  //     } else {
  //         return Observable.throw(res.json());
  //     }
  // }
  //     private handleCustomError(error: Response | any) {
  //     return Observable.throw(error.json());
  // }
  //     private handleError(error: Response | any) {
  //     return Observable.throw(error.json());
  // }
}
