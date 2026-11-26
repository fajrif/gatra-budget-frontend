/**
 * Single-resource envelopes. The Go handlers key these by resource name
 * (`fiber.Map{"country": country}`), not by a generic `data` field.
 */

import type { Address, Area, City, Country, Province } from './location';
import type { User } from './user';
import type {
  Client,
  ContractType,
  CostOperation,
  CostType,
  DeductionType,
  ForecastSheet,
  Invoice,
  OperationalCostType,
  Project,
  ProjectGroup,
  Transaction,
} from './budget';

export type CountryResponse = { country: Country };
export type ProvinceResponse = { province: Province };
export type CityResponse = { city: City };
export type AreaResponse = { area: Area };
export type AddressResponse = { address: Address };
export type UserResponse = { user: User };
export type ClientResponse = { client: Client };
export type ContractTypeResponse = { contract_type: ContractType };
export type CostTypeResponse = { cost_type: CostType };
export type ProjectResponse = { project: Project };
export type ProjectGroupResponse = { project_group: ProjectGroup };
export type InvoiceResponse = { invoice: Invoice };
export type TransactionResponse = { transaction: Transaction };
export type OperationalCostTypeResponse = { operational_cost_type: OperationalCostType };
export type DeductionTypeResponse = { deduction_type: DeductionType };
export type CostOperationResponse = { cost_operation: CostOperation };

export type ForecastSheetResponse = { forecast_sheet: ForecastSheet };
