export type ColumnValues = Record<string, string[]>;

export type FilterColumn<T> = {
  key: string;
  filterValue?: (row: T) => string | number | null;
  sortValue?: (row: T) => string | number | null;
};

export function columnValue<T>(column: FilterColumn<T>, row: T) {
  const read = column.filterValue ?? column.sortValue;
  return String(read?.(row) ?? '').trim();
}

export function filterTableRows<T>(rows: T[], columns: FilterColumn<T>[], values: ColumnValues) {
  const active = columns
    .filter((column) => (column.filterValue || column.sortValue) && values[column.key]?.length)
    .map((column) => ({ column, selected: new Set(values[column.key]) }));
  return active.length
    ? rows.filter((row) => active.every(({ column, selected }) => selected.has(columnValue(column, row))))
    : rows;
}
