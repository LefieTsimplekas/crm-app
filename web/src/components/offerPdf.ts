import type { Content, TDocumentDefinitions } from 'pdfmake/interfaces';

type OfferSavePicker = (options: {
  id: string;
  suggestedName: string;
  types: { description: string; accept: Record<string, string[]> }[];
  excludeAcceptAllOption: boolean;
}) => Promise<FileSystemFileHandle>;

export function offerFileName(company: string) {
  const clean = company.trim().replace(/[<>:"/\\|?*\p{Cc}]/gu, '_');
  // Keep the extension within common filesystem limits, including UTF-8 filenames.
  const fitting = new TextDecoder()
    .decode(new TextEncoder().encode(clean).subarray(0, 240), { stream: true })
    .replace(/[. ]+$/, '');
  return fitting ? `FGEnergy_${fitting}.pdf` : 'FGEnergy.pdf';
}

async function readLogo(image: HTMLImageElement | null) {
  if (!image) return undefined;
  try {
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const context = canvas.getContext('2d');
    context?.drawImage(image, 0, 0);
    return context ? canvas.toDataURL('image/jpeg', 0.95) : undefined;
  } catch {
    return undefined;
  }
}

async function createOfferPdf(article: HTMLElement, filename: string) {
  const content: Content[] = [];
  const logo = await readLogo(article.querySelector('img'));
  if (logo) content.push({ image: 'logo', fit: [176, 90], alignment: 'center', margin: [0, 0, 0, 14] });

  for (const element of article.children) {
    if (element instanceof HTMLTableElement) {
      const body = Array.from(element.rows, (row) => {
        const highlighted = row.parentElement === element.tHead || row.classList.contains('crm-offer-total');
        return Array.from(row.cells, (cell, index) => ({
          text: cell.textContent?.trim() ?? '',
          alignment: index === 0 ? ('left' as const) : ('right' as const),
          bold: highlighted,
          fillColor: highlighted ? '#e6f5c8' : undefined,
        }));
      });
      content.push({
        table: { headerRows: 1, widths: ['*', 94], body, dontBreakRows: true },
        layout: {
          hLineColor: () => '#dde5e2',
          vLineColor: () => '#dde5e2',
          paddingLeft: () => 8,
          paddingRight: () => 8,
          paddingTop: () => 5,
          paddingBottom: () => 5,
        },
        margin: [0, 0, 0, 10],
      });
    } else if (element.matches('h1, h2, p')) {
      content.push({
        text: element.textContent?.trim() ?? '',
        style: element.tagName === 'H1' ? 'title' : element.tagName === 'H2' ? 'section' : 'paragraph',
      });
    }
  }

  const [{ default: pdfMake }, { default: fonts }] = await Promise.all([
    import('pdfmake/build/pdfmake'),
    import('pdfmake/build/vfs_fonts'),
  ]);
  pdfMake.addVirtualFileSystem(fonts);
  const doc: TDocumentDefinitions = {
    info: { title: filename.slice(0, -4) },
    pageSize: 'A4',
    pageMargins: [36, 36, 36, 36],
    defaultStyle: { fontSize: 10, color: '#14211e' },
    styles: {
      title: { fontSize: 16, bold: true, margin: [0, 0, 0, 8] },
      section: { fontSize: 12, bold: true, margin: [0, 4, 0, 5] },
      paragraph: { margin: [0, 0, 0, 8] },
    },
    images: logo ? { logo } : undefined,
    content,
  };
  return pdfMake.createPdf(doc).getBlob();
}

export async function saveOfferPdf(article: HTMLElement, filename: string) {
  // Keep the saved document in sync with what was shown when Save was clicked.
  const snapshot = article.cloneNode(true) as HTMLElement;
  const { showSaveFilePicker } = window as Window & { showSaveFilePicker?: OfferSavePicker };
  let handle: FileSystemFileHandle | undefined;
  if (showSaveFilePicker) {
    try {
      handle = await showSaveFilePicker.call(window, {
        id: 'fgenergy-offers',
        suggestedName: filename,
        types: [{ description: 'PDF', accept: { 'application/pdf': ['.pdf'] } }],
        excludeAcceptAllOption: true,
      });
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return false;
      // A browser can expose the picker while denying it in the current window.
    }
  }

  const pdf = await createOfferPdf(snapshot, filename);
  if (handle) {
    let writable: FileSystemWritableFileStream | undefined;
    try {
      writable = await handle.createWritable();
      await writable.write(pdf);
      await writable.close();
      return true;
    } catch {
      await writable?.abort().catch(() => undefined);
    }
  }

  const url = URL.createObjectURL(pdf);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
  return true;
}
