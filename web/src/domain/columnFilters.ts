export type ColumnValues = Record<string, string[]>;
export type TableSort = { key: string; dir: 1 | -1 };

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

const collator = new Intl.Collator('el', { numeric: true, sensitivity: 'base' });

export function sortTableRows<T>(rows: T[], columns: FilterColumn<T>[], sort?: TableSort) {
  const column = sort && columns.find((item) => item.key === sort.key);
  if (!column?.sortValue || !sort) return rows;
  const value = column.sortValue;
  return rows
    .map((row, index) => ({ row, index, value: value(row) }))
    .sort((a, b) => {
      if (a.value === null || a.value === '') return b.value === null || b.value === '' ? a.index - b.index : 1;
      if (b.value === null || b.value === '') return -1;
      const comparison =
        typeof a.value === 'number' && typeof b.value === 'number'
          ? a.value - b.value
          : collator.compare(String(a.value), String(b.value));
      return comparison * sort.dir || a.index - b.index;
    })
    .map(({ row }) => row);
}

export function pinTableColumn<T extends { key: string }>(columns: T[], key?: string) {
  const pinned = columns.find((column) => column.key === key);
  return pinned ? [pinned, ...columns.filter((column) => column !== pinned)] : columns;
}
