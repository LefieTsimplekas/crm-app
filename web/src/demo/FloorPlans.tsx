import { Alert, Anchor, Button, Group, Stack, Title } from '@mantine/core';
import { useEffect, useState } from 'react';

async function createSamplePlan() {
  const [{ default: pdfMake }, { default: fonts }] = await Promise.all([
    import('pdfmake/build/pdfmake'),
    import('pdfmake/build/vfs_fonts'),
  ]);
  pdfMake.addVirtualFileSystem(fonts);
  const stands = Array.from({ length: 12 }, (_, index) => {
    const col = index % 4;
    const row = Math.floor(index / 4);
    return `<rect x="${30 + col * 100}" y="${27 + row * 78}" width="82" height="45" fill="#d6efe7" stroke="#00463c"/><text x="${71 + col * 100}" y="${55 + row * 78}" text-anchor="middle" fill="#00463c">A${String(index + 1).padStart(2, '0')}</text>`;
  }).join('');
  return pdfMake
    .createPdf({
      content: [
        { text: 'Ενδεικτική κάτοψη · DEMO', fontSize: 24, bold: true, margin: [0, 0, 0, 18] },
        {
          svg: `<svg width="440" height="260" xmlns="http://www.w3.org/2000/svg"><rect x="2" y="2" width="436" height="256" fill="#fff" stroke="#00463c"/>${stands}</svg>`,
          fit: [440, 400],
        },
        { text: 'Δοκιμαστική διάταξη για την παρουσίαση της εφαρμογής.', margin: [0, 14, 0, 0] },
      ],
    })
    .getBlob();
}

export function DemoFloorPlans({ viewerOnly = false }: { viewerOnly?: boolean }) {
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url);
    },
    [url],
  );

  async function open() {
    setBusy(true);
    setError(false);
    try {
      setUrl(URL.createObjectURL(await createSamplePlan()));
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Stack>
      {!viewerOnly && <Title order={2}>Κατόψεις</Title>}
      <Group>
        <Button loading={busy} onClick={() => void open()}>
          Προβολή ενδεικτικής κάτοψης
        </Button>
        {url && (
          <Anchor href={url} download="demo-floor-plan.pdf">
            Λήψη PDF
          </Anchor>
        )}
      </Group>
      {error && <Alert color="red">Η κάτοψη δεν δημιουργήθηκε. Δοκιμάστε ξανά.</Alert>}
      {url && <iframe src={url} title="Ενδεικτική κάτοψη" width="100%" height={600} />}
    </Stack>
  );
}
