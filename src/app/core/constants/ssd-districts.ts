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

/** SSD portal (Assam NHM) district ids: the dist_id of the SSD ASHA list API. */
export interface SsdDistrict {
  id: number;
  name: string;
}

export const SSD_DISTRICTS: SsdDistrict[] = [
  { id: 1, name: 'Baksa' },
  { id: 2, name: 'Barpeta' },
  { id: 3, name: 'Bongaigaon' },
  { id: 4, name: 'Cachar' },
  { id: 5, name: 'Chirang' },
  { id: 6, name: 'Darrang' },
  { id: 7, name: 'Dhemaji' },
  { id: 8, name: 'Dhubri' },
  { id: 9, name: 'Dibrugarh' },
  { id: 10, name: 'Dima Hasao' },
  { id: 11, name: 'Goalpara' },
  { id: 12, name: 'Golaghat' },
  { id: 13, name: 'Hailakandi' },
  { id: 14, name: 'Jorhat' },
  { id: 15, name: 'Kamrup Metro' },
  { id: 16, name: 'Kamrup Rural' },
  { id: 17, name: 'Karbi Anglong' },
  { id: 18, name: 'Karimganj' },
  { id: 19, name: 'Kokrajhar' },
  { id: 20, name: 'Lakhimpur' },
  { id: 21, name: 'Morigaon' },
  { id: 22, name: 'Nagaon' },
  { id: 23, name: 'Nalbari' },
  { id: 24, name: 'Sivasagar' },
  { id: 25, name: 'Sonitpur' },
  { id: 26, name: 'Tinsukia' },
  { id: 27, name: 'Udalguri' },
  { id: 28, name: 'Outside State' },
  { id: 29, name: 'Biswanath' },
  { id: 30, name: 'Charaideo' },
  { id: 31, name: 'Hojai' },
  { id: 32, name: 'Majuli' },
  { id: 33, name: 'South Salmara' },
  { id: 34, name: 'West Karbi Anglong' },
];

/** Sorted by name for dropdowns. */
export const SSD_DISTRICTS_SORTED: SsdDistrict[] = [...SSD_DISTRICTS].sort(
  (a, b) => a.name.localeCompare(b.name),
);
