import { Alert, Button, Center, Loader, Menu } from '@mantine/core';
import { IconChevronDown } from '@tabler/icons-react';
import { notifications } from '@mantine/notifications';
import { useHash } from '@mantine/hooks';
import { Fragment, useEffect, useState } from 'react';
import { useInstallPrompt } from './components/useInstallPrompt';
import { LoginPage } from './auth/LoginPage';
import { useCrmAccess } from './auth/useCrmAccess';
import { useSession } from './auth/useSession';
import { AppLayout, type NavEntry, type NavItem } from './components/AppLayout';
import { flushPrefs, loadPrefs } from './data/prefs';
import { store } from './data/store';
import { flushTraffic, supabase, trackTrafficFor } from './data/supabase';
import { useData } from './data/useData';
import { CompanyDrawer } from './components/CompanyDrawer';
import { CrmHelpChat } from './components/CrmHelpChat';
import { CreateCompanyItem, type CompanyItemRequest } from './components/CreateCompanyItem';
import { ExcelImportDialog } from './components/ExcelImportDialog';
import { OfferForm } from './components/OfferForm';
import { FollowUpNotifications } from './components/FollowUpNotifications';
import { ErrorView } from './components/StateViews';
import { LeadForm } from './components/LeadForm';
import { CompaniesPage } from './pages/CompaniesPage';
import { FloorPlansPage } from './pages/FloorPlansPage';
import { FloorplanReformerPage } from './pages/FloorplanReformerPage';
import { HelpPage } from './pages/HelpPage';
import { HistoryPage } from './pages/HistoryPage';
import { ReportPage } from './pages/ReportPage';
import { SettingsPage } from './pages/SettingsPage';
import { StandBookingsPage } from './pages/StandBookingsPage';
import { SummaryPage } from './pages/SummaryPage';
import { DemoFloorPlans } from './demo/FloorPlans';
import { TeamFilesPage } from './pages/TeamFilesPage';
import { defaultTrackingTabFilters, TrackingPage, type TrackingTabFilters } from './pages/TrackingPage';

const demo = import.meta.env.MODE === 'demo';

const NAV: NavEntry[] = [
  { id: 'tracking', label: 'Παρακολούθηση' },
  { id: 'companies', label: 'Εταιρείες' },
  {
    id: 'operations',
    label: 'Ενέργειες',
    items: [
      { id: 'stand-bookings', label: 'Κρατήσεις stand' },
      { id: 'history', label: 'Ενέργειες' },
    ],
  },
  { id: 'summary', label: 'Σύνοψη' },
  { id: 'report', label: 'Αναφορά' },
  {
    id: 'floor-plans-menu',
    label: 'Κατόψεις',
    items: [
      { id: 'floor-plans', label: 'Προβολή κατόψεων' },
      { id: 'floorplan-reformer', label: 'Επεξεργασία κάτοψης' },
    ],
  },
  { id: 'team-files', label: 'Αρχεία ομάδας' },
  {
    id: 'settings-menu',
    label: 'Settings',
    items: [
      { id: 'settings', label: 'Ρυθμίσεις' },
      { id: 'help', label: 'Οδηγίες' },
    ],
  },
];

export function App() {
  const session = useSession();
  const promptInstall = useInstallPrompt();
  const { live, derived, state } = useData();
  const [documentTool, setDocumentTool] = useState<'offer' | 'import' | null>(null);
  const [bookingRevision, setBookingRevision] = useState(0);
  const [trackingFilters, setTrackingFilters] = useState<{ uid: string; filters: TrackingTabFilters }>();
  const [creatingLead, setCreatingLead] = useState(false);
  const [creatingItem, setCreatingItem] = useState<CompanyItemRequest | null>(null);
  const [selection, setSelection] = useState<{ code: number; uid: string; leadYear?: number } | null>(null);
  const [hash, setHash] = useHash();
  const uid = session?.user.id;
  const [accessRevision, setAccessRevision] = useState(0);
  const access = useCrmAccess(uid, accessRevision);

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
    setTrackingFilters(undefined);
    setCreatingLead(false);
    setDocumentTool(null);
    setCreatingItem(null);
  }

  if (access.state === 'error')
    return (
      <Center h="60vh">
        <div>
          <ErrorView
            message="Δεν φορτώθηκαν τα δικαιώματα πρόσβασης."
            onRetry={() => setAccessRevision((value) => value + 1)}
          />
          <Button variant="default" onClick={() => void logout()}>
            Αποσύνδεση
          </Button>
        </div>
      </Center>
    );
  if (access.state !== 'ready')
    return (
      <Center h="60vh">
        <Loader aria-label="Έλεγχος δικαιωμάτων" />
      </Center>
    );

  const allowedTabs = access.tabs;
  const readOnly = allowedTabs !== null;
  const canViewFollowUps =
    allowedTabs === null || ['tracking', 'companies', 'history', 'summary'].some((id) => allowedTabs.includes(id));
  const canSee = ({ id }: NavItem) =>
    allowedTabs === null ||
    id === 'team-files' ||
    (id === 'stand-bookings' && allowedTabs.includes('tracking')) ||
    (id !== 'settings' && id !== 'floorplan-reformer' && allowedTabs.includes(id));
  const items = NAV.flatMap<NavEntry>((entry) => {
    if (!('items' in entry)) return canSee(entry) ? [entry] : [];
    const children = entry.items.filter(canSee);
    return children.length ? [{ ...entry, items: children }] : [];
  });
  const pages = items.flatMap((entry) => ('items' in entry ? entry.items : [entry]));
  const page = pages.find((item) => `#${item.id}` === hash) ?? pages[0];
  const selected = selection?.uid === session.user.id ? selection : null;
  const activeTrackingFilters =
    trackingFilters?.uid === session.user.id ? trackingFilters.filters : defaultTrackingTabFilters;
  const openCompany = (code: number, leadYear?: number) => setSelection({ code, leadYear, uid: session.user.id });

  return (
    <AppLayout
      key={session.user.id}
      userId={session.user.id}
      email={session.user.email ?? ''}
      live={live}
      items={items}
      current={page?.id}
      readOnly={readOnly}
      trackingFilters={page?.id === 'tracking' ? activeTrackingFilters : undefined}
      onNavigate={(id) => setHash(`#${id}`)}
      notifications={
        canViewFollowUps && (
          <FollowUpNotifications leads={derived.leads} readOnly={readOnly} onOpenCompany={openCompany} />
        )
      }
      onLogout={demo ? undefined : () => void logout()}
      onInstall={demo ? undefined : promptInstall}
      toolbar={
        !readOnly && (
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
            <Button variant="default" onClick={() => setDocumentTool('offer')}>
              Οικονομική προσφορά
            </Button>
            <Menu position="bottom-start" withinPortal>
              <Menu.Target>
                <Button variant="default" rightSection={<IconChevronDown size={16} aria-hidden />}>
                  Περισσότερα
                </Button>
              </Menu.Target>
              <Menu.Dropdown>
                <Menu.Item disabled={state !== 'ready'} onClick={() => setDocumentTool('import')}>
                  Εισαγωγή από Excel
                </Menu.Item>
                <Menu.Item color="red" disabled={state !== 'ready'} onClick={() => setCreatingItem({ kind: 'remove' })}>
                  Διαγραφή
                </Menu.Item>
              </Menu.Dropdown>
            </Menu>
          </>
        )
      }
    >
      {demo && (
        <Alert title="Δοκιμαστική έκδοση" mb="md">
          Οι εταιρείες και οι επαφές είναι φανταστικές. Οι αλλαγές στις εγγραφές χάνονται με την ανανέωση.
        </Alert>
      )}
      {!readOnly && <FloorplanReformerPage active={page?.id === 'floorplan-reformer'} />}
      <Fragment key={page?.id}>
        {!page ? (
          <Alert>Δεν έχουν οριστεί διαθέσιμες καρτέλες για αυτόν τον λογαριασμό.</Alert>
        ) : page.id === 'tracking' ? (
          <TrackingPage
            filters={activeTrackingFilters}
            onFiltersChange={(changes) =>
              setTrackingFilters((current) => ({
                uid: session.user.id,
                filters: {
                  ...(current?.uid === session.user.id ? current.filters : defaultTrackingTabFilters),
                  ...changes,
                },
              }))
            }
            onOpenCompany={openCompany}
            onQuickAction={
              readOnly ? undefined : (companyCode, year) => setCreatingItem({ kind: 'action', companyCode, year })
            }
          />
        ) : page.id === 'companies' ? (
          <CompaniesPage onOpen={openCompany} />
        ) : page.id === 'stand-bookings' ? (
          <StandBookingsPage onOpenCompany={openCompany} revision={bookingRevision} readOnly={readOnly} />
        ) : page.id === 'history' ? (
          <HistoryPage onOpenCompany={openCompany} />
        ) : page.id === 'summary' ? (
          <SummaryPage onOpenCompany={openCompany} />
        ) : page.id === 'report' ? (
          <ReportPage email={session.user.email ?? ''} readOnly={readOnly} />
        ) : page.id === 'floor-plans' ? (
          demo ? (
            <DemoFloorPlans />
          ) : (
            <FloorPlansPage />
          )
        ) : page.id === 'floorplan-reformer' ? null : page.id === 'team-files' ? (
          <TeamFilesPage readOnly={readOnly} />
        ) : page.id === 'settings' ? (
          <SettingsPage userId={session.user.id} />
        ) : (
          <HelpPage />
        )}
      </Fragment>
      {!readOnly && documentTool === 'offer' && (
        <OfferForm userId={session.user.id} seed={{}} onClose={() => setDocumentTool(null)} />
      )}
      {!readOnly && documentTool === 'import' && <ExcelImportDialog onClose={() => setDocumentTool(null)} />}
      {!readOnly && creatingLead && (
        <LeadForm
          onClose={() => setCreatingLead(false)}
          onSaved={(message, code) => {
            setCreatingLead(false);
            if (code !== undefined) openCompany(code);
            notifications.show({ message, color: 'green' });
          }}
        />
      )}
      {!readOnly && creatingItem && (
        <CreateCompanyItem
          request={creatingItem}
          onClose={() => setCreatingItem(null)}
          onSaved={(message) => {
            setCreatingItem(null);
            notifications.show({ message, color: 'green' });
          }}
        />
      )}
      <CrmHelpChat readOnly={readOnly} />
      <CompanyDrawer
        userId={session.user.id}
        readOnly={readOnly}
        canViewFloorPlans={allowedTabs === null || allowedTabs.includes('floor-plans')}
        leadYear={selected?.leadYear}
        opened={selected !== null}
        company={selected ? derived.companies.get(selected.code) : undefined}
        onBookingSaved={() => setBookingRevision((revision) => revision + 1)}
        onClose={() => setSelection(null)}
      />
    </AppLayout>
  );
}
