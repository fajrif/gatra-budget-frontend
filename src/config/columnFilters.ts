import type { ColDef, ValueFormatterParams, ValueGetterParams } from 'ag-grid-community';
import {
  AmountRangeFloatingFilter,
  DateRangeFloatingFilter,
} from '@/components/ag-grid/floatingFilters/RangeFloatingFilter';
import { formatDate } from '@/utils/formatters';

/** A date column: shows "01 Jan 2026" and filters by a from–to range, both ends included. */
export const dateColumn = <TData>() =>
  ({
    valueFormatter: (p: ValueFormatterParams<TData>) => formatDate(p.value),
    filter: 'agDateColumnFilter',
    // Room for the range written in the floating filter.
    minWidth: 92,
    floatingFilterComponent: DateRangeFloatingFilter,
    filterParams: {
      inRangeInclusive: true,
      // Compares calendar days in local time, the same day the cell shows.
      comparator: (filterDay: Date, value: string) => {
        const date = new Date(value);
        const day = new Date(date.getFullYear(), date.getMonth(), date.getDate());
        return Math.sign(day.getTime() - filterDay.getTime());
      },
    },
  }) satisfies ColDef<TData>;

/** A Rupiah column: filters by a min–max range, both ends included. */
export const amountColumn = <TData>() =>
  ({
    filter: 'agNumberColumnFilter',
    floatingFilterComponent: AmountRangeFloatingFilter,
    filterParams: { inRangeInclusive: true },
    filterValueGetter: (p: ValueGetterParams<TData>) => {
      const value = p.getValue(p.column.getColId());
      return value === null || value === undefined ? null : Number(value);
    },
  }) satisfies ColDef<TData>;
