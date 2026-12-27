import type { ColDef, ValueFormatterParams, ValueGetterParams } from 'ag-grid-community';

/**
 * Shared defaults for every grid column. Column-specific definitions should
 * omit `flex`/`minWidth` — they inherit from here.
 */
export const defaultColDef: ColDef = {
  flex: 1,
  minWidth: 80,
  sortable: true,
  resizable: true,
  filter: 'agTextColumnFilter',
  floatingFilter: true,
  suppressHeaderFilterButton: true,
  suppressHeaderMenuButton: true,
  suppressFloatingFilterButton: true,
  cellStyle: { display: 'flex', alignItems: 'center' },
};

/**
 * For a column whose cell shows other text than the stored value (dates, months): the floating
 * filter then searches what is on screen ("01 Jan 2026"), not the stored "2026-01-01T...".
 * Sorting still uses the stored value. `searchText` adds more ways to find the same cell.
 */
export const shownAs = <TData, TValue = string>(
  format: (value: TValue) => string,
  searchText: (value: TValue) => string = format
) => ({
  valueFormatter: (p: ValueFormatterParams<TData>) => format(p.value),
  filterValueGetter: (p: ValueGetterParams<TData>) => searchText(p.getValue(p.column.getColId())),
});
