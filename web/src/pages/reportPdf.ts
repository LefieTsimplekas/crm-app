import type { Content, TableCell, TDocumentDefinitions } from 'pdfmake/interfaces';

const maxTableColumns = 8;
const text = (element: Element) => (element.textContent ?? '').replace(/\s+/g, ' ').trim();

function reportTable(table: HTMLTableElement): Content[] {
  const headers = Array.from(table.tHead?.rows[0]?.cells ?? [], text);
  const rows = Array.from(table.tBodies).flatMap((body) => Array.from(body.rows, (row) => Array.from(row.cells, text)));
  if (!headers.length) return [];

  const lastColumn = headers.length - 1;
  const matrix = table.hasAttribute('data-report-matrix');
  const footer = Array.from(table.tFoot?.rows ?? [], (row) => Array.from(row.cells, text));

  // Στους φαρδιούς πίνακες η πρώτη στήλη επαναλαμβάνεται μαζί με κάθε ομάδα στηλών.
  const columns = Array.from({ length: matrix ? lastColumn - 1 : lastColumn }, (_, index) => index + 1);
  const parts: Content[] = [];
  do {
    const selected = [0, ...columns.splice(0, maxTableColumns - 1)];
    if (matrix) selected.push(lastColumn);
    const heading = selected.map((index) => ({
      text: headers[index],
      bold: true,
      fillColor: '#e5f2ee',
    }));
    const body: TableCell[][] = [
      heading,
      ...rows.map((row) =>
        row.length === 1 && headers.length > 1
          ? [{ text: row[0], colSpan: selected.length }, ...selected.slice(1).map(() => '')]
          : selected.map((index) => row[index] ?? ''),
      ),
      ...footer.map((row) => selected.map((index) => ({ text: row[index] ?? '', bold: true }))),
    ];
    // Τα σταθερά πλάτη κρατούν τις στήλες και τα σύνολα μέσα στη σελίδα A4, ακόμη και με μεγάλες λέξεις.
    const widths = matrix
      ? [88, ...selected.slice(1, -1).map(() => 312 / (selected.length - 2)), 40]
      : table.hasAttribute('data-report-contacts')
        ? [129, 121, 220]
        : selected.map(() => '*');
    parts.push({
      table: { headerRows: 1, widths, body },
      layout: 'lightHorizontalLines',
      fontSize: selected.length > 6 ? 8 : 9,
      margin: [0, 0, 0, 10],
    });
  } while (columns.length);
  return parts;
}

function reportContent(article: HTMLElement): Content[] {
  const content: Content[] = [];
  for (const element of article.querySelectorAll('h2, h3, p, [data-report-cards], table')) {
    if (element.closest('[data-report-controls]')) continue;
    const tag = element.tagName.toLowerCase();
    if (element instanceof HTMLTableElement) {
      content.push(...reportTable(element));
    } else if (element.hasAttribute('data-report-cards')) {
      const cards = Array.from(element.children, (card) => Array.from(card.children, text));
      content.push({
        ul: cards.map(([value, label, comparison]) => ({
          text: [{ text: `${label} — `, bold: true }, value, comparison ? ` (${comparison})` : ''],
        })),
        margin: [0, 0, 0, 8],
      });
    } else if (!element.closest('[data-report-cards], table') && text(element)) {
      content.push({ text: text(element), style: tag === 'h2' ? 'title' : tag === 'h3' ? 'section' : 'paragraph' });
    }
  }
  return content;
}

export async function createReportPdf(article: HTMLElement, title: string) {
  // Διαβάζουμε το DOM πριν φορτωθεί ο δημιουργός PDF, ώστε ένα μεταγενέστερο φίλτρο να μην αλλάξει το αρχείο.
  const content = reportContent(article);
  const [{ default: pdfMake }, { default: fonts }] = await Promise.all([
    import('pdfmake/build/pdfmake'),
    import('pdfmake/build/vfs_fonts'),
  ]);
  pdfMake.addVirtualFileSystem(fonts);
  const doc: TDocumentDefinitions = {
    info: { title },
    pageSize: 'A4',
    pageMargins: [32, 32, 32, 38],
    defaultStyle: { fontSize: 10, color: '#152622' },
    styles: {
      title: { fontSize: 21, bold: true, color: '#00463c', margin: [0, 0, 0, 4] },
      section: { fontSize: 14, bold: true, color: '#00463c', margin: [0, 10, 0, 5] },
      paragraph: { margin: [0, 0, 0, 7] },
    },
    footer: (page, count) => ({
      text: `${page} / ${count}`,
      alignment: 'right',
      margin: [32, 10, 32, 0],
      color: '#5b6b67',
      fontSize: 9,
    }),
    content,
  };
  const blob = await pdfMake.createPdf(doc).getBlob();
  return new File([blob], `${title}.pdf`, { type: 'application/pdf' });
}
