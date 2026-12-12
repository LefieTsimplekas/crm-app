import { Button, Group, Pagination, Table, Text, UnstyledButton, VisuallyHidden } from '@mantine/core';
import { IconArrowsSort, IconSortAscending, IconSortDescending } from '@tabler/icons-react';
import {
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from 'react';
import { usePref } from '../data/prefs';
import { columnValue, filterTableRows, type ColumnValues, type FilterColumn } from '../domain/columnFilters';
import { ColumnFilter } from './ColumnFilter';
import classes from './DataTable.module.css';
import { HorizontalTableScroll } from './HorizontalTableScroll';

export interface Column<T> extends FilterColumn<T> {
  label: string;
  render: (row: T) => ReactNode;
  align?: 'left' | 'right';
  minWidth?: number;
  maxWidth?: number;
  noWrap?: boolean;
}
interface Props<T> {
  id: string;
  caption: string;
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string | number;
  filterState?: { values: ColumnValues; onChange: (values: ColumnValues) => void };
  pagination?: { page: number; size: number; onChange: (page: number) => void };
  rowAction?: (row: T) => (() => void) | undefined;
  rowStyle?: (row: T) => CSSProperties | undefined;
  pinnedColumn?: string;
  /** στήλη στην αρχή κάθε γραμμής (π.χ. κουμπιά), χωρίς ταξινόμηση */
  leading?: { label: string; render: (row: T) => ReactNode };
}
const collator = new Intl.Collator('el', { numeric: true, sensitivity: 'base' });

/** Πίνακας με ταξινόμηση (κλικ στον τίτλο) και αλλαγή πλάτους (σύρσιμο ή βελάκια στην άκρη του τίτλου). */
export function DataTable<T>({
  id,
  caption,
  columns,
  rows,
  rowKey,
  rowStyle,
  pinnedColumn,
  leading,
  rowAction,
  filterState,
  pagination,
}: Props<T>) {
  const pinned = columns.find((column) => column.key === pinnedColumn);
  const remainingColumns = pinned ? columns.filter((column) => column !== pinned) : columns;
  const displayColumns = [...(pinned ? [pinned] : []), ...(leading ? [null] : []), ...remainingColumns];
  const [localValues, setLocalValues] = useState<ColumnValues>({});
  const values = filterState?.values ?? localValues;
  const setValues = filterState?.onChange ?? setLocalValues;
  const hasFilters = columns.some((column) => (column.sortValue || column.filterValue) && values[column.key]?.length);
  const filtered = useMemo(() => filterTableRows(rows, columns, values), [rows, columns, values]);
  const [sorts, setSorts] = usePref('sorts', {});
  const [widths, setWidths] = usePref('widths', {});
  const [dragW, setDragW] = useState<Record<string, number>>({});
  const drag = useRef<{ key: string; x0: number; w0: number } | null>(null);
  const sort = sorts[id];
  const saved = widths[id] ?? {};
  const widthOf = (k: string) => dragW[k] ?? saved[k];

  const sorted = useMemo(() => {
    const col = sort && columns.find((c) => c.key === sort.key);
    if (!col?.sortValue) return filtered;
    const val = col.sortValue;
    return filtered
      .map((r, i) => ({ r, i, v: val(r) }))
      .sort((a, b) => {
        if (a.v === null || a.v === '') return b.v === null || b.v === '' ? a.i - b.i : 1;
        if (b.v === null || b.v === '') return -1;
        const c =
          typeof a.v === 'number' && typeof b.v === 'number' ? a.v - b.v : collator.compare(String(a.v), String(b.v));
        return c * sort.dir || a.i - b.i;
      })
      .map((x) => x.r);
  }, [filtered, columns, sort]);
  const totalPages = pagination ? Math.ceil(sorted.length / pagination.size) : 1;
  const page = pagination ? Math.min(pagination.page, Math.max(totalPages, 1)) : 1;
  const offset = pagination ? (page - 1) * pagination.size : 0;
  const visible = pagination ? sorted.slice(offset, offset + pagination.size) : sorted;

  function changeFilters(next: ColumnValues) {
    setValues(next);
    pagination?.onChange(1);
  }

  function toggleSort(key: string) {
    pagination?.onChange(1);
    const rest = Object.fromEntries(Object.entries(sorts).filter(([k]) => k !== id));
    if (!sort || sort.key !== key) setSorts({ ...rest, [id]: { key, dir: 1 } });
    else if (sort.dir === 1) setSorts({ ...rest, [id]: { key, dir: -1 } });
    else setSorts(rest);
  }
  function saveWidth(key: string, w: number | undefined) {
    const rest = Object.fromEntries(Object.entries(saved).filter(([k]) => k !== key));
    setWidths({ ...widths, [id]: w ? { ...rest, [key]: Math.round(w) } : rest });
  }
  const startDrag = (key: string) => (e: PointerEvent<HTMLButtonElement>) => {
    const th = e.currentTarget.parentElement as HTMLElement;
    drag.current = { key, x0: e.clientX, w0: th.getBoundingClientRect().width };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onDrag = (e: PointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    if (!d) return;
    setDragW({ [d.key]: Math.max(48, Math.min(900, d.w0 + e.clientX - d.x0)) });
  };
  const endDrag = () => {
    const d = drag.current;
    drag.current = null;
    if (d && dragW[d.key]) saveWidth(d.key, dragW[d.key]);
    setDragW({});
  };
  const onResizeKey = (key: string) => (e: KeyboardEvent<HTMLButtonElement>) => {
    const th = e.currentTarget.parentElement as HTMLElement;
    const w = th.getBoundingClientRect().width;
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      saveWidth(key, Math.min(900, w + 16));
    }
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      saveWidth(key, Math.max(48, w - 16));
    }
    if (e.key === 'Escape' || e.key === 'Delete') {
      e.preventDefault();
      saveWidth(key, undefined);
    }
  };
  const cellStyle = (c: Column<T>): CSSProperties => {
    const w = widthOf(c.key);
    if (c === pinned) {
      const width = `min(${Math.max(w ?? c.minWidth ?? 180, 112)}px, 42vw, 320px)`;
      return { width, minWidth: width, maxWidth: width, overflowWrap: 'anywhere' };
    }
    return w
      ? { width: w, minWidth: w, maxWidth: w, overflowWrap: 'anywhere', whiteSpace: 'normal' }
      : { minWidth: c.minWidth, maxWidth: c.maxWidth, whiteSpace: c.noWrap ? 'nowrap' : undefined };
  };

  return (
    <div className={classes.tableFrame}>
      {(hasFilters || totalPages > 1) && (
        <Group className={classes.filterStatus} gap="xs" justify="space-between">
          <Text size="xs" c="dimmed" role="status">
            {totalPages > 1
              ? `Εγγραφές ${offset + 1}–${offset + visible.length} από ${sorted.length}`
              : `${sorted.length} από ${rows.length} εγγραφές`}
          </Text>
          {hasFilters && (
            <Button variant="subtle" size="compact-xs" onClick={() => changeFilters({})}>
              Καθαρισμός φίλτρων στηλών
            </Button>
          )}
        </Group>
      )}
      <HorizontalTableScroll label={caption} minWidth={480} className={classes.scroll}>
        <Table stickyHeader highlightOnHover className={classes.table}>
          <VisuallyHidden component="caption">{caption}</VisuallyHidden>
          <Table.Thead>
            <Table.Tr>
              {displayColumns.map((c) => {
                if (c === null) {
                  return (
                    <Table.Th key="leading">
                      <VisuallyHidden>{leading?.label}</VisuallyHidden>
                    </Table.Th>
                  );
                }
                const active = sort?.key === c.key;
                return (
                  <Table.Th
                    key={c.key}
                    style={{ ...cellStyle(c), textAlign: c.align }}
                    className={classes.th}
                    data-pinned={c === pinned || undefined}
                    aria-sort={active ? (sort.dir === 1 ? 'ascending' : 'descending') : undefined}
                  >
                    <div className={classes.columnHeading}>
                      {c.sortValue ? (
                        <UnstyledButton onClick={() => toggleSort(c.key)} className={classes.sortBtn}>
                          {c.label}
                          {active ? (
                            sort.dir === 1 ? (
                              <IconSortAscending size={12} aria-hidden />
                            ) : (
                              <IconSortDescending size={12} aria-hidden />
                            )
                          ) : (
                            <IconArrowsSort size={13} aria-hidden className={classes.sortIdle} />
                          )}
                        </UnstyledButton>
                      ) : (
                        <span className={classes.label}>{c.label}</span>
                      )}
                      {(c.filterValue || c.sortValue) && (
                        <ColumnFilter
                          label={c.label}
                          options={() => Array.from(new Set(rows.map((row) => columnValue(c, row))))}
                          value={values[c.key] ?? []}
                          onChange={(selected) => changeFilters({ ...values, [c.key]: selected })}
                        />
                      )}
                    </div>
                    <button
                      type="button"
                      aria-label={`Πλάτος στήλης ${c.label} (βελάκια αριστερά/δεξιά, Delete για αυτόματο)`}
                      title="Σύρετε για πλάτος · διπλό κλικ: αυτόματο"
                      className={classes.resize}
                      onPointerDown={startDrag(c.key)}
                      onPointerMove={onDrag}
                      onPointerUp={endDrag}
                      onPointerCancel={endDrag}
                      onDoubleClick={() => saveWidth(c.key, undefined)}
                      onKeyDown={onResizeKey(c.key)}
                    />
                  </Table.Th>
                );
              })}
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {!visible.length && (
              <Table.Tr>
                <Table.Td colSpan={columns.length + Number(Boolean(leading))} className={classes.noMatches}>
                  Δεν υπάρχουν εγγραφές με αυτά τα φίλτρα.
                </Table.Td>
              </Table.Tr>
            )}
            {visible.map((r) => {
              const activate = rowAction?.(r);
              return (
                <Table.Tr
                  key={rowKey(r)}
                  style={rowStyle?.(r)}
                  className={activate ? classes.clickableRow : undefined}
                  onClick={
                    activate &&
                    ((event) => {
                      const target = event.target;
                      if (
                        target instanceof Element &&
                        target.closest('button, a, input, select, textarea, label, [role="button"], [contenteditable]')
                      )
                        return;
                      if (window.getSelection()?.toString()) return;
                      activate();
                    })
                  }
                >
                  {displayColumns.map((c) =>
                    c === null ? (
                      <Table.Td key="leading" style={{ whiteSpace: 'nowrap' }}>
                        {leading?.render(r)}
                      </Table.Td>
                    ) : (
                      <Table.Td
                        key={c.key}
                        className={c.key === 'Εταιρεία' ? classes.companyCell : undefined}
                        data-pinned={c === pinned || undefined}
                        style={{ ...cellStyle(c), textAlign: c.align }}
                      >
                        {c.render(r)}
                      </Table.Td>
                    ),
                  )}
                </Table.Tr>
              );
            })}
          </Table.Tbody>
        </Table>
      </HorizontalTableScroll>
      {pagination && totalPages > 1 && (
        <Pagination
          className={classes.pagination}
          aria-label="Σελίδες ιστορικού"
          total={totalPages}
          value={page}
          onChange={pagination.onChange}
          size="sm"
          siblings={0}
          getControlProps={(control) => ({
            'aria-label': control === 'previous' ? 'Προηγούμενη σελίδα' : 'Επόμενη σελίδα',
          })}
          getItemProps={(number) => ({ 'aria-label': `Σελίδα ${number}` })}
        />
      )}
    </div>
  );
}
