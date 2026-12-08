import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { EditItemCategoryComponent } from './item-category-master/edit-item-category/edit-item-category.component';
import { ItemCategoryMasterComponent } from './item-category-master/item-category-master.component';
import { ManufacturerMasterComponent } from './manufacturer-master/manufacturer-master.component';
import { PharmacologicalCategoryMasterComponent } from './pharmacological-category-master/pharmacological-category-master.component';
import { ItemService } from './services/item.service';
import { SupplierMasterComponent } from './supplier-master/supplier-master.component';
import { ExpiryDateAlertConfigurationComponent } from './expiry-date-alert-configuration/expiry-date-alert-configuration.component';
import { ItemIssueMethodConfigComponent } from './item-issue-method-config/item-issue-method-config.component';
import { SearchUomMasterComponent } from './uom-master/search-uom-master/search-uom-master.component';
import { CreateUomMasterComponent } from './uom-master/create-uom-master/create-uom-master.component';
import { UpdateUomMasterComponent } from './uom-master/update-uom-master/update-uom-master.component';
import { ReactiveFormsModule, FormsModule } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MaterialModule } from 'src/app/core/material.module';
import { MatTableModule } from '@angular/material/table';
import {
  EditItemMasterModalComponent,
  ItemMasterComponent,
} from './item-master/item-master.component';
import { FacilityTypeMasterComponent } from './facility-type-master/facility-type-master.component';
import { MainStoreAndSubStoreComponent } from './main-store-and-sub-store/main-store-and-sub-store.component';
import { ItemToStoreMappingComponent } from './item-to-store-mapping/item-to-store-mapping.component';
import { ViewStoreMappingComponent } from './store-mapping/view-store-mapping/view-store-mapping.component';
import { UpdateStoreMappingComponent } from './store-mapping/update-store-mapping/update-store-mapping.component';
import { CreateStoreMappingComponent } from './store-mapping/create-store-mapping/create-store-mapping.component';
import { MasterTypeCreationComponent } from './facility-hierarchy/master-type-creation/master-type-creation.component';
import { FacilityCreationComponent } from './facility-hierarchy/facility-creation/facility-creation.component';
import { ItemToFacilityMappingComponent } from './item-to-facility-mapping/item-to-facility-mapping.component';
import { AssetListComponent } from './Asset_Master/asset-list/asset-list.component';
import { IndentPageComponent } from './indent/indent-page/indent-page.component';
import { RaiseIndentComponent } from './indent/raise-indent/raise-indent.component';
import { MyIndentsComponent } from './indent/my-indents/my-indents.component';
import { IndentDetailComponent } from './indent/indent-detail/indent-detail.component';
import { IndentRegisterComponent } from './indent/indent-register/indent-register.component';
import { ApproveIndentsComponent } from './indent/approve-indents/approve-indents.component';

@NgModule({
  declarations: [
    SupplierMasterComponent,
    ManufacturerMasterComponent,
    PharmacologicalCategoryMasterComponent,
    ItemCategoryMasterComponent,
    EditItemCategoryComponent,
    ExpiryDateAlertConfigurationComponent,
    ItemIssueMethodConfigComponent,
    SearchUomMasterComponent,
    CreateUomMasterComponent,
    UpdateUomMasterComponent,
    ItemMasterComponent,
    EditItemMasterModalComponent,
    FacilityTypeMasterComponent,
    MainStoreAndSubStoreComponent,
    ItemToStoreMappingComponent,
    ViewStoreMappingComponent,
    UpdateStoreMappingComponent,
    CreateStoreMappingComponent,
    MasterTypeCreationComponent,
    FacilityCreationComponent,
    ItemToFacilityMappingComponent,
    AssetListComponent,
    IndentPageComponent,
    RaiseIndentComponent,
    MyIndentsComponent,
    IndentDetailComponent,
    IndentRegisterComponent,
    ApproveIndentsComponent,
  ],
  imports: [
    CommonModule,
    MaterialModule,
    ReactiveFormsModule,
    MatFormFieldModule,
    FormsModule,
    MatTableModule,
  ],
  providers: [ItemService],
  exports: [
    SupplierMasterComponent,
    ManufacturerMasterComponent,
    PharmacologicalCategoryMasterComponent,
    ItemCategoryMasterComponent,
    EditItemCategoryComponent,
    ExpiryDateAlertConfigurationComponent,
    ItemIssueMethodConfigComponent,
    SearchUomMasterComponent,
    CreateUomMasterComponent,
    UpdateUomMasterComponent,
    ItemMasterComponent,
    EditItemMasterModalComponent,
    FacilityTypeMasterComponent,
    MainStoreAndSubStoreComponent,
    ItemToStoreMappingComponent,
    ViewStoreMappingComponent,
    UpdateStoreMappingComponent,
    CreateStoreMappingComponent,
    MasterTypeCreationComponent,
    FacilityCreationComponent,
    ItemToFacilityMappingComponent,
    AssetListComponent,
    IndentPageComponent,
  ],
})
export class InventoryModule {}
