import {
  Alert,
  Button,
  Group,
  NativeSelect,
  NumberInput,
  SimpleGrid,
  Stack,
  Switch,
  Table,
  Text,
  Textarea,
  TextInput,
} from '@mantine/core';
import { useRef, useState } from 'react';
import { notifications } from '@mantine/notifications';
import { loadOfferBankDetails } from '../data/offerBankDetails';
import { store } from '../data/store';
import { supabase } from '../data/supabase';
import type { LeadRow } from '../domain/types';
import { calculateOffer, defaultPayment, offerLines, subsidizedSpaceRates, type OfferNumbers } from '../domain/offer';
import type { OfferPreferences, OfferSnapshot, OfferVersion } from '../domain/offerVersions';
import { CompanyFormDialog } from './CompanyFormDialog';
import classes from './DocumentTools.module.css';
import './offerDocument.css';
import { offerFileName, saveOfferPdf } from './offerPdf';
import printStyles from './offerDocument.css?inline';

export type OfferSeed = { company?: string; hall?: string; stand?: string; sqm?: number | string };

const demo = import.meta.env.MODE === 'demo';
const storageKey = demo ? 'leadscrm:demo:offer' : 'leadscrm:offer-react';

function preferences(): OfferPreferences {
  const defaults: OfferPreferences = {
    prices: Object.fromEntries(offerLines.map(([key, price]) => [key, price])),
    registration: 110,
    vat: 24,
    language: 'el',
    valid: 10,
    payment: defaultPayment,
  };
  try {
    const saved: Partial<OfferPreferences> = JSON.parse(localStorage.getItem(storageKey) ?? '{}');
    return {
      ...defaults,
      ...saved,
      prices: { ...defaults.prices, ...saved.prices },
      payment: { ...defaultPayment, ...saved.payment },
    };
  } catch {
    return defaults;
  }
}

async function printOffer(node: HTMLElement, title: string) {
  const popup = window.open('', '_blank', 'popup');
  if (!popup) throw new Error('Επιτρέψτε τα αναδυόμενα παράθυρα για να εκτυπώσετε την προσφορά.');
  popup.opener = null;
  const doc = popup.document;
  doc.title = title;
  const style = doc.createElement('style');
  style.textContent = printStyles;
  doc.head.append(style);
  doc.body.append(doc.importNode(node, true));
  await Promise.all([...doc.images].map((image) => image.decode().catch(() => {})));
  if (!popup.closed) {
    popup.focus();
    popup.print();
  }
}

export function OfferForm({
  userId,
  seed,
  lead,
  version,
  onClose,
}: {
  userId: string;
  seed: OfferSeed;
  lead?: LeadRow;
  version?: OfferVersion;
  onClose: () => void;
}) {
  const snapshot = version?.snapshot;
  const [prefs, setPrefs] = useState(() => snapshot?.prefs ?? preferences());
  const [company, setCompany] = useState(snapshot?.company ?? seed.company ?? '');
  const [hall, setHall] = useState(snapshot?.hall ?? seed.hall ?? '');
  const [stand, setStand] = useState(snapshot?.stand ?? seed.stand ?? '');
  const [quantities, setQuantities] = useState<OfferNumbers['quantities']>(
    snapshot?.quantities ?? { s1: seed.sqm ?? '' },
  );
  const [subsidized, setSubsidized] = useState(snapshot?.subsidizedSqm !== undefined);
  const [subsidizedSqm, setSubsidizedSqm] = useState<number | string>(snapshot?.subsidizedSqm ?? seed.sqm ?? '');
  const [manualDiscount, setManualDiscount] = useState(snapshot?.discount !== undefined);
  const [discount, setDiscount] = useState<number | string>(snapshot?.discount ?? 0);
  const [extraDiscount, setExtraDiscount] = useState<number | string>(snapshot?.extraDiscount ?? 0);
  const [banks, setBanks] = useState(() => loadOfferBankDetails(userId));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const documentRef = useRef<HTMLElement>(null);
  const versionAttempt = useRef<{ id: string; content: string } | null>(null);
  const [savedVersion, setSavedVersion] = useState('');
  const totals = calculateOffer({
    ...prefs,
    quantities,
    subsidizedSqm: subsidized ? subsidizedSqm : undefined,
    discount: manualDiscount ? discount : undefined,
    extraDiscount,
  });
  const agreedAmount = lead?.agreed_amount ?? null;
  const offerAmount = Number(totals.total.toLocaleString('en-US', { useGrouping: false, maximumFractionDigits: 2 }));
  const usableAmount = offerAmount > 0 && offerAmount <= 9999999999.99;
  const versionSnapshot: OfferSnapshot = {
    company: company.trim(),
    hall: hall.trim(),
    stand: stand.trim(),
    prefs,
    quantities,
    discount: manualDiscount ? discount : undefined,
    subsidizedSqm: subsidized ? subsidizedSqm : undefined,
    extraDiscount,
  };
  const versionContent = JSON.stringify(versionSnapshot);
  const spaceDiscountRows = [
    { ...totals.spaceDiscounts.indoor, label: 'Έκπτωση στεγασμένου χώρου', english: 'Indoor space discount' },
    { ...totals.spaceDiscounts.outdoor, label: 'Έκπτωση υπαίθριου χώρου', english: 'Outdoor space discount' },
  ].filter(({ value }) => value > 0);
  const en = prefs.language === 'en';
  const lang = en ? 'en-GB' : 'el-GR';
  const money = (value: number) => new Intl.NumberFormat(lang, { style: 'currency', currency: 'EUR' }).format(value);
  const offerTitle = subsidized
    ? en
      ? 'SUBSIDISED FINANCIAL OFFER'
      : 'ΕΠΙΔΟΤΟΥΜΕΝΗ ΟΙΚΟΝΟΜΙΚΗ ΠΡΟΣΦΟΡΑ'
    : en
      ? 'FINANCIAL OFFER'
      : 'ΟΙΚΟΝΟΜΙΚΗ ΠΡΟΣΦΟΡΑ';
  const title = offerTitle + (demo ? ' · DEMO' : '');
  const editableLines = subsidized ? offerLines.filter(([key]) => key === 'booth') : offerLines;
  const subsidyRows = totals.subsidy
    ? [
        { ...totals.subsidy.initial, label: en ? 'Subsidised exhibition space' : 'Επιδοτούμενος εκθεσιακός χώρος' },
        { ...totals.subsidy.additional, label: en ? 'Additional exhibition space' : 'Επιπλέον εκθεσιακός χώρος' },
      ].filter(({ sqm }) => sqm > 0)
    : [];

  async function saveLeadAmount() {
    if (!lead || busy || !usableAmount || agreedAmount === offerAmount) return;
    setError('');
    setBusy(true);
    try {
      const write = supabase
        .from('leads')
        .update({ agreed_amount: offerAmount })
        .eq('id', lead.id)
        .eq('company_code', lead.company_code);
      const matching =
        agreedAmount === null ? write.is('agreed_amount', null) : write.eq('agreed_amount', agreedAmount);
      const { data, error } = await matching.select().maybeSingle<LeadRow>();
      if (error) throw error;
      if (!data) {
        setError('Το lead ή το συμφωνημένο ποσό άλλαξε. Ανοίξτε ξανά την προσφορά πριν το ενημερώσετε.');
        return;
      }
      store.apply('leads', 'upsert', { ...data });
      notifications.show({
        message: `Αποθηκεύτηκαν ${money(offerAmount)} χωρίς ΦΠΑ στο lead του ${lead.year}.`,
        color: 'green',
      });
    } catch {
      setError('Το ποσό δεν αποθηκεύτηκε στο lead. Δοκιμάστε ξανά.');
    } finally {
      setBusy(false);
    }
  }

  async function saveVersion() {
    if (!lead || busy || !usableAmount || !versionSnapshot.company || savedVersion === versionContent) return;
    const id = versionAttempt.current?.content === versionContent ? versionAttempt.current.id : crypto.randomUUID();
    versionAttempt.current = { id, content: versionContent };
    setError('');
    setBusy(true);
    try {
      const { error } = await supabase
        .from('offer_versions')
        .upsert(
          { id, lead_id: lead.id, amount: offerAmount, snapshot: versionSnapshot },
          { onConflict: 'id', ignoreDuplicates: true },
        );
      if (error) throw error;
      setSavedVersion(versionContent);
      notifications.show({ message: `Η έκδοση προστέθηκε στο ιστορικό του lead ${lead.year}.`, color: 'green' });
    } catch {
      setError('Η έκδοση δεν αποθηκεύτηκε στο ιστορικό. Δοκιμάστε ξανά.');
    } finally {
      setBusy(false);
    }
  }

  async function exportOffer(action: 'save' | 'print') {
    if (!documentRef.current || busy) return;
    setError('');
    setBusy(true);
    try {
      const filename = offerFileName(company);
      if (action === 'print') {
        await printOffer(documentRef.current, filename.slice(0, -4));
      } else if (!(await saveOfferPdf(documentRef.current, filename))) {
        return;
      }
      try {
        localStorage.setItem(storageKey, JSON.stringify(prefs));
      } catch {
        /* Προσωρινές ρυθμίσεις. */
      }
    } catch (cause) {
      setError(
        action === 'save'
          ? 'Το PDF δεν αποθηκεύτηκε. Πάτησε «Εκτύπωση» και διάλεξε «Αποθήκευση ως PDF».'
          : cause instanceof Error
            ? cause.message
            : 'Η εκτύπωση δεν ήταν διαθέσιμη.',
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <CompanyFormDialog
      title={version ? 'Νέα έκδοση οικονομικής προσφοράς' : 'Οικονομική προσφορά'}
      submitLabel="Αποθήκευση PDF"
      pending={busy}
      wide
      onClose={onClose}
      onSubmit={(event) => {
        event.preventDefault();
        void exportOffer('save');
      }}
    >
      <div className={classes.offerGrid}>
        <Stack gap="xs">
          <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="xs">
            <NativeSelect
              label="Γλώσσα"
              data={[
                { value: 'el', label: 'Ελληνικά' },
                { value: 'en', label: 'English' },
              ]}
              value={prefs.language}
              onChange={(event) => setPrefs({ ...prefs, language: event.currentTarget.value === 'en' ? 'en' : 'el' })}
            />
            <NumberInput
              label="Ισχύς προσφοράς (ημέρες)"
              min={1}
              allowDecimal={false}
              value={prefs.valid}
              onChange={(valid) => setPrefs({ ...prefs, valid })}
            />
          </SimpleGrid>
          <TextInput
            label="Επωνυμία εταιρείας"
            data-autofocus
            value={company}
            onChange={(event) => setCompany(event.currentTarget.value)}
          />
          <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="xs">
            <TextInput label="Hall" value={hall} onChange={(event) => setHall(event.currentTarget.value)} />
            <TextInput label="Stand" value={stand} onChange={(event) => setStand(event.currentTarget.value)} />
          </SimpleGrid>
          <Switch
            label="Επιδοτούμενη προσφορά"
            checked={subsidized}
            onChange={(event) => setSubsidized(event.currentTarget.checked)}
          />
          {subsidized && (
            <NumberInput
              label="Συνολική επιφάνεια χώρου (τ.μ.)"
              description={`Τα πρώτα ${subsidizedSpaceRates.limit} τ.μ. με ${money(subsidizedSpaceRates.initial)}/τ.μ. και τα υπόλοιπα με ${money(subsidizedSpaceRates.additional)}/τ.μ.`}
              min={0}
              value={subsidizedSqm}
              onChange={setSubsidizedSqm}
            />
          )}
          <Table.ScrollContainer minWidth={460}>
            <Table className={classes.offerTable}>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>Περιγραφή</Table.Th>
                  <Table.Th>Τιμή</Table.Th>
                  <Table.Th>Ποσότητα</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {editableLines.map(([key, , unit, label, english]) => (
                  <Table.Tr key={key}>
                    <Table.Td>{en ? english : label}</Table.Td>
                    <Table.Td>
                      <NumberInput
                        aria-label={`Τιμή: ${label}`}
                        min={0}
                        prefix="€ "
                        value={prefs.prices[key]}
                        onChange={(value) => setPrefs({ ...prefs, prices: { ...prefs.prices, [key]: value } })}
                      />
                    </Table.Td>
                    <Table.Td>
                      <NumberInput
                        aria-label={`Ποσότητα: ${label}`}
                        min={0}
                        suffix={` ${unit}`}
                        value={quantities[key] ?? ''}
                        onChange={(value) => setQuantities({ ...quantities, [key]: value })}
                      />
                    </Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </Table.ScrollContainer>
          {!subsidized && (
            <Switch
              label="Χειροκίνητη έκπτωση χώρου"
              description="Η αυτόματη έκπτωση υπολογίζεται χωριστά για το σύνολο των στεγασμένων και των υπαίθριων τ.μ."
              checked={manualDiscount}
              onChange={(event) => setManualDiscount(event.currentTarget.checked)}
            />
          )}
          <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="xs">
            {!subsidized && manualDiscount && (
              <NumberInput label="Έκπτωση χώρου (%)" min={0} max={100} value={discount} onChange={setDiscount} />
            )}
            {!subsidized && (
              <NumberInput
                label="Επιπλέον έκπτωση (%)"
                min={0}
                max={100}
                value={extraDiscount}
                onChange={setExtraDiscount}
              />
            )}
            <NumberInput
              label="Τέλος εγγραφής (€)"
              min={0}
              value={prefs.registration}
              onChange={(registration) => setPrefs({ ...prefs, registration })}
            />
            <NumberInput
              label="ΦΠΑ (%)"
              min={0}
              max={100}
              value={prefs.vat}
              onChange={(vat) => setPrefs({ ...prefs, vat })}
            />
          </SimpleGrid>
          <Textarea
            label="Τρόπος πληρωμής"
            minRows={3}
            autosize
            value={prefs.payment[prefs.language] ?? ''}
            onChange={(event) =>
              setPrefs({ ...prefs, payment: { ...prefs.payment, [prefs.language]: event.currentTarget.value } })
            }
          />
          <Textarea
            label="Τραπεζικά στοιχεία για αυτό το PDF (προαιρετικά)"
            description="Οι αλλαγές εδώ ισχύουν για τη συγκεκριμένη προσφορά."
            minRows={2}
            autosize
            value={banks}
            onChange={(event) => setBanks(event.currentTarget.value)}
          />
        </Stack>
        <aside className={classes.offerSummary} aria-label="Σύνοψη προσφοράς">
          <div>
            <span>Χώρος</span>
            <strong>{money(totals.space)}</strong>
          </div>
          {spaceDiscountRows.map(({ label, rate, value }) => (
            <div key={label}>
              <span>
                {label} ({rate}%)
              </span>
              <strong>{money(-value)}</strong>
            </div>
          ))}
          {totals.extraDiscount > 0 && (
            <div>
              <span>Επιπλέον έκπτωση</span>
              <strong>{money(-totals.extraDiscount)}</strong>
            </div>
          )}
          <div>
            <span>Σύνολο χωρίς ΦΠΑ</span>
            <strong>{money(totals.total)}</strong>
          </div>
          <div>
            <span>ΦΠΑ</span>
            <strong>{money(totals.vat)}</strong>
          </div>
          <div className={classes.offerTotal}>
            <span>Τελικό σύνολο</span>
            <strong>{money(totals.final)}</strong>
          </div>
          {lead && (
            <>
              <div>
                <span>Συμφωνημένο ποσό lead {lead.year} χωρίς ΦΠΑ</span>
                <strong>{agreedAmount === null ? '—' : money(agreedAmount)}</strong>
              </div>
              <Button
                type="button"
                variant="default"
                disabled={busy || !usableAmount || agreedAmount === offerAmount}
                onClick={() => void saveLeadAmount()}
              >
                {agreedAmount === null ? 'Καταχώριση ποσού στο lead' : 'Ενημέρωση ποσού lead'}
              </Button>
              <Button
                type="button"
                variant="light"
                disabled={busy || !usableAmount || !versionSnapshot.company || savedVersion === versionContent}
                onClick={() => void saveVersion()}
              >
                Αποθήκευση έκδοσης στο ιστορικό
              </Button>
            </>
          )}
        </aside>
      </div>
      <Stack gap={4}>
        <Group justify="space-between">
          <Text size="sm" fw={600}>
            Προεπισκόπηση PDF
          </Text>
          <Button
            type="button"
            variant="default"
            size="compact-sm"
            disabled={busy}
            onClick={() => void exportOffer('print')}
          >
            Εκτύπωση
          </Button>
        </Group>
        <article className="crm-offer-document" lang={prefs.language} ref={documentRef}>
          <img
            src={new URL(`${import.meta.env.BASE_URL}img/logo-offer.jpg`, window.location.href).href}
            alt="FGEnergy"
          />
          <h1>{title}</h1>
          <p>
            <strong>{company}</strong> · {new Date().toLocaleDateString(lang)}
          </p>
          {(hall || stand) && (
            <p>
              Hall {hall} · Stand {stand}
            </p>
          )}
          <table>
            <thead>
              <tr>
                <th>{en ? 'Description' : 'Περιγραφή'}</th>
                <th>{en ? 'Amount' : 'Ποσό'}</th>
              </tr>
            </thead>
            <tbody>
              {subsidyRows.map(({ label, sqm, price, total }) => (
                <tr key={label}>
                  <td>
                    {label} · {sqm} m² × {money(price)}/m²
                  </td>
                  <td>{money(total)}</td>
                </tr>
              ))}
              {offerLines
                .filter(([key]) => totals.lines[key] > 0)
                .map(([key, , unit, label, english]) => (
                  <tr key={key}>
                    <td>
                      {en ? english : label} · {quantities[key]} {unit === 'τεμ.' && en ? 'pcs' : unit}
                    </td>
                    <td>{money(totals.lines[key])}</td>
                  </tr>
                ))}
              {spaceDiscountRows.map(({ label, english, rate, value }) => (
                <tr key={label}>
                  <td>
                    {en ? english : label} ({rate}%)
                  </td>
                  <td>{money(-value)}</td>
                </tr>
              ))}
              {!!totals.extraDiscount && (
                <tr>
                  <td>{en ? 'Additional discount' : 'Επιπλέον έκπτωση'}</td>
                  <td>{money(-totals.extraDiscount)}</td>
                </tr>
              )}
              {!!Number(prefs.registration) && (
                <tr>
                  <td>{en ? 'Registration fee' : 'Τέλος εγγραφής'}</td>
                  <td>{money(Number(prefs.registration))}</td>
                </tr>
              )}
              <tr>
                <td>{en ? 'Subtotal' : 'Σύνολο χωρίς ΦΠΑ'}</td>
                <td>{money(totals.total)}</td>
              </tr>
              <tr>
                <td>
                  {en ? 'VAT' : 'ΦΠΑ'} ({prefs.vat}%)
                </td>
                <td>{money(totals.vat)}</td>
              </tr>
              <tr className="crm-offer-total">
                <td>{en ? 'Total including VAT' : 'Σύνολο με ΦΠΑ'}</td>
                <td>{money(totals.final)}</td>
              </tr>
            </tbody>
          </table>
          <p>
            {en
              ? `The reservation is valid for ${prefs.valid} days from the date the offer is sent.`
              : `Η δέσμευση του χώρου ισχύει για ${prefs.valid} ημέρες από την αποστολή της προσφοράς.`}
          </p>
          {prefs.payment[prefs.language] && (
            <>
              <h2>{en ? 'Payment methods' : 'Τρόπος πληρωμής'}</h2>
              <p>{prefs.payment[prefs.language]}</p>
            </>
          )}
          {banks.trim() && (
            <>
              <h2>{en ? 'Bank details' : 'Τραπεζικά στοιχεία'}</h2>
              <p>{banks}</p>
            </>
          )}
        </article>
      </Stack>
      {error && (
        <Alert color="red" role="alert">
          {error}
        </Alert>
      )}
    </CompanyFormDialog>
  );
}
