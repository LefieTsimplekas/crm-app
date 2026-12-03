import { Alert, NativeSelect, Pagination, Stack, Table, Text } from '@mantine/core';
import { useEffect, useState } from 'react';
import { CompanyFormDialog } from '../components/CompanyFormDialog';
import { Empty, ErrorView, Loading } from '../components/StateViews';
import { supabase } from '../data/supabase';

const maxRows = 2000;
const maxColumns = 60;
const rowsPerPage = 40;

type Sheet = { name: string; rows: string[][]; limited: boolean };
type Preview = { status: 'loading' | 'missing' | 'error' } | { status: 'ready'; sheets: Sheet[] };

async function loadPreview(object: string): Promise<Preview> {
  const { data, error } = await supabase.storage.from('crm-team-workbooks').download(object, {}, { cache: 'no-store' });
  if (error || !data) {
    // Supabase may return an opaque storage error for an unpublished object.
    return { status: 'missing' };
  }

  const { read, utils } = await import('xlsx');
  const workbook = read(await data.arrayBuffer(), { sheetRows: maxRows, cellHTML: false });
  const sheets: Sheet[] = workbook.SheetNames.flatMap((name, index) => {
    if (workbook.Workbook?.Sheets?.[index]?.Hidden) return [];
    const sheet = workbook.Sheets[name];
    const ref = sheet['!ref'];
    if (!ref) return [];
    const range = utils.decode_range(ref);
    const original = utils.decode_range(sheet['!fullref'] ?? ref);
    const endColumn = Math.min(range.e.c, range.s.c + maxColumns - 1);
    const endRow = Math.min(range.e.r, range.s.r + maxRows - 1);
    const rows = utils.sheet_to_json<string[]>(sheet, {
      header: 1,
      raw: false,
      defval: '',
      blankrows: false,
      range: { s: range.s, e: { r: endRow, c: endColumn } },
    });
    return [{ name, rows, limited: original.e.r > endRow || original.e.c > endColumn }];
  });
  return { status: 'ready', sheets };
}

export function TeamWorkbookPreview({
  title,
  object,
  onClose,
}: {
  title: string;
  object: string;
  onClose: () => void;
}) {
  const [preview, setPreview] = useState<Preview>({ status: 'loading' });
  const [revision, setRevision] = useState(0);
  const [selected, setSelected] = useState('');
  const [page, setPage] = useState(1);

  useEffect(() => {
    let active = true;
    void loadPreview(object).then(
      (result) => {
        if (active) setPreview(result);
      },
      () => {
        if (active) setPreview({ status: 'error' });
      },
    );
    return () => {
      active = false;
    };
  }, [object, revision]);

  function refresh() {
    setPreview({ status: 'loading' });
    setPage(1);
    setRevision((value) => value + 1);
  }

  const sheet =
    preview.status === 'ready'
      ? (preview.sheets.find((item) => item.name === selected) ?? preview.sheets[0])
      : undefined;
  const [headings, ...rows] = sheet?.rows ?? [];
  const start = (page - 1) * rowsPerPage;

  return (
    <CompanyFormDialog
      title={`Προεπισκόπηση · ${title}`}
      submitLabel="Ανανέωση"
      pending={false}
      submitDisabled={preview.status === 'loading'}
      wide
      onClose={onClose}
      onSubmit={(event) => {
        event.preventDefault();
        refresh();
      }}
    >
      {preview.status === 'loading' ? (
        <Loading label="Φόρτωση Excel…" />
      ) : preview.status === 'error' ? (
        <ErrorView message="Το Excel δεν μπόρεσε να διαβαστεί." onRetry={refresh} />
      ) : preview.status === 'missing' ? (
        <Alert>Η προεπισκόπηση δεν είναι ακόμη διαθέσιμη. Δοκίμασε ξανά μετά τον συγχρονισμό.</Alert>
      ) : preview.status === 'ready' && sheet && headings ? (
        <Stack gap="sm">
          <NativeSelect
            label="Φύλλο"
            data={preview.sheets.map((item) => item.name)}
            value={sheet.name}
            onChange={(event) => {
              setSelected(event.currentTarget.value);
              setPage(1);
            }}
          />
          {sheet.limited && (
            <Text size="sm" c="dimmed">
              Εμφανίζονται έως {maxRows} γραμμές και {maxColumns} στήλες του φύλλου.
            </Text>
          )}
          <Table.ScrollContainer minWidth={Math.max(480, headings.length * 140)}>
            <Table striped withTableBorder>
              <Table.Thead>
                <Table.Tr>
                  {headings.map((label, index) => (
                    <Table.Th key={index}>{label || `Στήλη ${index + 1}`}</Table.Th>
                  ))}
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {rows.slice(start, start + rowsPerPage).map((row, index) => (
                  <Table.Tr key={start + index}>
                    {headings.map((_, column) => (
                      <Table.Td key={column}>{row[column]}</Table.Td>
                    ))}
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </Table.ScrollContainer>
          {rows.length > rowsPerPage && (
            <Pagination total={Math.ceil(rows.length / rowsPerPage)} value={page} onChange={setPage} />
          )}
        </Stack>
      ) : (
        <Empty title="Το Excel δεν περιέχει εμφανή δεδομένα." />
      )}
    </CompanyFormDialog>
  );
}
