import { Button, Menu, Modal, NativeSelect, Stack } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { IconChevronDown } from '@tabler/icons-react';
import { useState } from 'react';
import { getPrefs } from '../data/prefs';
import { store } from '../data/store';
import { useData } from '../data/useData';
import { exhibitorSheets, exportSheets, hallRevenueSheets, trackingSheets } from '../domain/excelExport';
import { todayDay } from '../domain/text';
import { ALL, trackingRows, trackingYear, trackingYears } from '../domain/tracking';
import type { TrackingTabFilters } from '../pages/TrackingPage';
import { DEFAULT_COLUMNS, PINNED_TRACKING_COLUMN, selectedTrackingColumns } from '../pages/trackingColumns';

const yearExports = {
  exhibitors: { label: 'Επιβεβαιωμένοι εκθέτες', sheets: exhibitorSheets },
  revenue: { label: 'Οικονομική εικόνα ανά περίπτερο', sheets: hallRevenueSheets },
};
type YearExport = keyof typeof yearExports;

export function ExportExcelButton({ trackingFilters }: { trackingFilters?: TrackingTabFilters }) {
  const { state, data, derived } = useData();
  const [pending, setPending] = useState(false);
  const [dialog, setDialog] = useState<{ kind: YearExport; year: number } | null>(null);

  function openYearExport(kind: YearExport) {
    setDialog({ kind, year: trackingYear(derived.leads, getPrefs().year) });
  }

  async function download(kind: 'full' | 'tracking' | YearExport, year?: number) {
    const snapshot = store.getSnapshot();
    if (pending || snapshot.state !== 'ready') return;
    setPending(true);
    try {
      const { data, derived } = snapshot;
      const date = new Date().toLocaleDateString('sv-SE');
      let filename = `Leads CRM ${date}.xlsx`;
      let sheets: ReturnType<typeof exportSheets>;
      if (kind === 'full') {
        sheets = exportSheets(data, derived);
      } else if (kind === 'tracking') {
        if (!trackingFilters) return;
        const prefs = getPrefs();
        const viewYear = trackingYear(derived.leads, prefs.year);
        const rows = trackingRows(
          derived.leads,
          {
            ...trackingFilters,
            year: viewYear,
            handler: prefs.handler ?? ALL,
            withoutNextYearLead:
              trackingFilters.withoutNextYearLead && trackingYears(derived.leads, data.lists).includes(viewYear + 1),
          },
          todayDay(),
          prefs.orange ?? 7,
          prefs.red ?? 21,
        );
        sheets = trackingSheets(
          rows,
          selectedTrackingColumns(prefs.cols ?? DEFAULT_COLUMNS),
          trackingFilters.columnValues,
          PINNED_TRACKING_COLUMN,
          prefs.sorts?.trk,
        );
        filename = `Παρακολούθηση ${viewYear} - ${date}.xlsx`;
      } else {
        if (year === undefined) return;
        const report = yearExports[kind];
        sheets = report.sheets(derived.leads, year);
        filename = `${report.label} ${year} - ${date}.xlsx`;
      }
      if (!sheets.length) {
        const message =
          kind === 'tracking'
            ? 'Δεν υπάρχουν leads με τα φίλτρα της προβολής.'
            : 'Δεν υπάρχουν επιβεβαιωμένοι εκθέτες για αυτή τη χρονιά.';
        notifications.show({ message });
        return;
      }
      const { default: writeExcelFile } = await import('write-excel-file/browser');
      await writeExcelFile(sheets).toFile(filename);
      setDialog(null);
      notifications.show({ message: 'Το αρχείο Excel δημιουργήθηκε.', color: 'green' });
    } catch {
      notifications.show({ message: 'Η εξαγωγή Excel δεν ολοκληρώθηκε. Δοκιμάστε ξανά.', color: 'red' });
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <Menu position="bottom-end" withinPortal>
        <Menu.Target>
          <Button
            variant="outline"
            rightSection={<IconChevronDown size={16} aria-hidden />}
            loading={pending}
            disabled={state !== 'ready'}
          >
            Εξαγωγή σε Excel
          </Button>
        </Menu.Target>
        <Menu.Dropdown>
          <Menu.Item disabled={!trackingFilters} onClick={() => void download('tracking')}>
            Τρέχουσα προβολή Παρακολούθησης
          </Menu.Item>
          <Menu.Item onClick={() => openYearExport('exhibitors')}>{yearExports.exhibitors.label}</Menu.Item>
          <Menu.Item onClick={() => openYearExport('revenue')}>{yearExports.revenue.label}</Menu.Item>
          <Menu.Divider />
          <Menu.Item onClick={() => void download('full')}>Πλήρης εξαγωγή CRM</Menu.Item>
        </Menu.Dropdown>
      </Menu>
      {dialog && (
        <Modal opened onClose={() => setDialog(null)} title={yearExports[dialog.kind].label}>
          <Stack>
            <NativeSelect
              label="Χρονιά"
              data={[...new Set([...trackingYears(derived.leads, data.lists), dialog.year])]
                .sort((a, b) => a - b)
                .map(String)}
              value={String(dialog.year)}
              onChange={(event) => setDialog({ ...dialog, year: Number(event.currentTarget.value) })}
            />
            <Button loading={pending} onClick={() => void download(dialog.kind, dialog.year)}>
              Λήψη Excel
            </Button>
          </Stack>
        </Modal>
      )}
    </>
  );
}
