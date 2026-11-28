import { expect, it } from 'vitest';
import { utils, write } from 'xlsx';
import { guessImportMapping, readImportFile, sheetColumns } from './excelImport';

it('διαβάζει γνήσιο XLS με ελληνικές επικεφαλίδες, αριθμούς και δεύτερο φύλλο', async () => {
  const workbook = utils.book_new();
  utils.book_append_sheet(
    workbook,
    utils.aoa_to_sheet([
      ['Εταιρεία', 'Τ.μ.'],
      ['Δοκιμή ΑΕ', 12.5],
    ]),
    'Λίστα',
  );
  utils.book_append_sheet(workbook, utils.aoa_to_sheet([['Εταιρεία'], ['Δεύτερη']]), 'Άλλο');
  const bytes = write(workbook, { bookType: 'xls', type: 'array' }) as ArrayBuffer;
  const [first, second] = await readImportFile(new File([bytes], 'archive.XLS'));
  const { headers, rows } = sheetColumns(first);
  expect(first.name).toBe('Λίστα');
  expect(guessImportMapping(headers)).toEqual({ company: '0', sqm: '1' });
  expect(rows[0].cells).toEqual(['Δοκιμή ΑΕ', '12.5']);
  expect(second.rows[1][0]).toBe('Δεύτερη');
});
