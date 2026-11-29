import { Alert, Button, Center, Loader } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useHash } from '@mantine/hooks';
import { useEffect, useState } from 'react';
import { useInstallPrompt } from './components/useInstallPrompt';
import { LoginPage } from './auth/LoginPage';
import { useSession } from './auth/useSession';
import { AppLayout, type NavItem } from './components/AppLayout';
import { flushPrefs, loadPrefs } from './data/prefs';
import { store } from './data/store';
import { flushTraffic, supabase, trackTrafficFor } from './data/supabase';
import { useData } from './data/useData';
import { CompanyDrawer } from './components/CompanyDrawer';
import { CreateCompanyItem, type CompanyItemRequest } from './components/CreateCompanyItem';
import { ExcelImportDialog } from './components/ExcelImportDialog';
import { OfferForm } from './components/OfferForm';
import { LeadForm } from './components/LeadForm';
import { CompaniesPage } from './pages/CompaniesPage';
import { FloorPlansPage } from './pages/FloorPlansPage';
import { HelpPage } from './pages/HelpPage';
import { HistoryPage } from './pages/HistoryPage';
import { ReportPage } from './pages/ReportPage';
import { SettingsPage } from './pages/SettingsPage';
import { SummaryPage } from './pages/SummaryPage';
import { DemoFloorPlans } from './demo/FloorPlans';
import { TrackingPage } from './pages/TrackingPage';

const demo = import.meta.env.MODE === 'demo';

const NAV: NavItem[] = [
  { id: 'tracking', label: 'Παρακολούθηση' },
  { id: 'companies', label: 'Εταιρείες' },
  { id: 'history', label: 'Ενέργειες' },
  { id: 'summary', label: 'Σύνοψη' },
  { id: 'report', label: 'Αναφορά' },
  { id: 'floor-plans', label: 'Κατόψεις' },
  { id: 'settings', label: 'Ρυθμίσεις' },
  { id: 'help', label: 'Οδηγίες' },
];

export function App() {
  const session = useSession();
  const promptInstall = useInstallPrompt();
  const { live, derived, state } = useData();
  const [documentTool, setDocumentTool] = useState<'offer' | 'import' | null>(null);
  const [creatingLead, setCreatingLead] = useState(false);
  const [creatingItem, setCreatingItem] = useState<CompanyItemRequest | null>(null);
  const [selection, setSelection] = useState<{ code: number; uid: string } | null>(null);
  const [hash, setHash] = useHash();
  const page = NAV.find((n) => `#${n.id}` === hash) ?? NAV[0];
  const uid = session?.user.id;

  // σύνδεση: ρυθμίσεις, δεδομένα, ζωντανή ενημέρωση
  useEffect(() => {
    trackTrafficFor(uid);
    if (!uid) return;
    const usageTimer = window.setInterval(() => void flushTraffic(), 60_000);
    void loadPrefs(uid);
    void store.load();
    if (!demo) store.startLive();
    let hiddenAt = 0;
    const onVis = () => {
      if (document.hidden) {
        hiddenAt = Date.now();
        void flushPrefs();
        void flushTraffic();
      } else if (hiddenAt && Date.now() - hiddenAt > 5 * 60_000) void store.load();
    };
    const onOnline = () => void store.load();
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('online', onOnline);
    return () => {
      window.clearInterval(usageTimer);
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('online', onOnline);
      void store.stop();
    };
  }, [uid]);

  if (session === undefined)
    return (
      <Center h="60vh">
        <Loader aria-label="Έλεγχος σύνδεσης" />
      </Center>
    );
  if (!session) return <LoginPage />;

  async function logout() {
    await Promise.all([flushPrefs(), flushTraffic()]);
    await supabase.auth.signOut();
    setSelection(null);
    setCreatingLead(false);
    setDocumentTool(null);
    setCreatingItem(null);
  }

  const selected = selection?.uid === session.user.id ? selection : null;
  const openCompany = (code: number) => setSelection({ code, uid: session.user.id });

  return (
    <AppLayout
      email={session.user.email ?? ''}
      live={live}
      items={NAV}
      current={page.id}
      onNavigate={(id) => setHash(`#${id}`)}
      onLogout={demo ? undefined : () => void logout()}
      onInstall={demo ? undefined : promptInstall}
      toolbar={
        <>
          <Button disabled={state !== 'ready'} onClick={() => setCreatingLead(true)}>
            + Νέο lead
          </Button>
          <Button variant="default" disabled={state !== 'ready'} onClick={() => setCreatingItem({ kind: 'action' })}>
            + Ενέργεια / σχόλιο
          </Button>
          <Button variant="default" disabled={state !== 'ready'} onClick={() => setCreatingItem({ kind: 'contact' })}>
            + Επαφή
          </Button>
          <Button variant="default" disabled={state !== 'ready'} onClick={() => setCreatingItem({ kind: 'remove' })}>
            Διαγραφή
          </Button>
          <Button variant="default" onClick={() => setDocumentTool('offer')}>
            Οικονομική προσφορά
          </Button>
          <Button variant="default" disabled={state !== 'ready'} onClick={() => setDocumentTool('import')}>
            Εισαγωγή από Excel
          </Button>
        </>
      }
    >
      {demo && (
        <Alert title="Δοκιμαστική έκδοση" mb="md">
          Οι εταιρείες και οι επαφές είναι φανταστικές. Οι αλλαγές στις εγγραφές χάνονται με την ανανέωση.
        </Alert>
      )}
      {page.id === 'tracking' ? (
        <TrackingPage
          onOpenCompany={openCompany}
          onQuickAction={(companyCode, year) => setCreatingItem({ kind: 'action', companyCode, year })}
        />
      ) : page.id === 'companies' ? (
        <CompaniesPage onOpen={openCompany} />
      ) : page.id === 'history' ? (
        <HistoryPage onOpenCompany={openCompany} />
      ) : page.id === 'summary' ? (
        <SummaryPage />
      ) : page.id === 'report' ? (
        <ReportPage email={session.user.email ?? ''} />
      ) : page.id === 'floor-plans' ? (
        demo ? (
          <DemoFloorPlans />
        ) : (
          <FloorPlansPage key={session.user.id} />
        )
      ) : page.id === 'settings' ? (
        <SettingsPage userId={session.user.id} />
      ) : (
        <HelpPage />
      )}
      {documentTool === 'offer' && (
        <OfferForm key={session.user.id} userId={session.user.id} seed={{}} onClose={() => setDocumentTool(null)} />
      )}
      {documentTool === 'import' && <ExcelImportDialog onClose={() => setDocumentTool(null)} />}
      {creatingLead && (
        <LeadForm
          onClose={() => setCreatingLead(false)}
          onSaved={(message, code) => {
            setCreatingLead(false);
            if (code !== undefined) openCompany(code);
            notifications.show({ message, color: 'green' });
          }}
        />
      )}
      {creatingItem && (
        <CreateCompanyItem
          request={creatingItem}
          onClose={() => setCreatingItem(null)}
          onSaved={(message) => {
            setCreatingItem(null);
            notifications.show({ message, color: 'green' });
          }}
        />
      )}
      <CompanyDrawer
        userId={session.user.id}
        opened={selected !== null}
        company={selected ? derived.companies.get(selected.code) : undefined}
        onClose={() => setSelection(null)}
      />
    </AppLayout>
  );
}
