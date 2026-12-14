import { Anchor, Badge, Button, Drawer, Group, Menu, Paper, Text } from '@mantine/core';
import { IconChevronDown } from '@tabler/icons-react';
import { Fragment, useState, type ReactNode } from 'react';
import { notifications } from '@mantine/notifications';
import { useCompanyCardLayout } from '../data/prefs';
import { store } from '../data/store';
import { normalizeCompanyCardLayout } from '../domain/companyCardLayout';
import { companyWebsite } from '../domain/companyWebsite';
import { countryOf } from '../domain/countries';
import type { OfferVersion } from '../domain/offerVersions';
import { formatDay } from '../domain/text';
import type { ActionRow, Company, ContactRow, LeadRow } from '../domain/types';
import { ActionForm } from './ActionForm';
import { FollowUpForm } from './FollowUpForm';
import { CompanyCardLayoutDialog } from './CompanyCardLayoutDialog';
import { CompanyDetailsForm } from './CompanyDetailsForm';
import { CompanyFloorPlanDialog } from './CompanyFloorPlanDialog';
import classes from './CompanyDrawer.module.css';
import { ContactForm } from './ContactForm';
import { Emails } from './Emails';
import { MergeCompanyDialog } from './MergeCompanyDialog';
import { OfferForm } from './OfferForm';
import { OfferHistory } from './OfferHistory';
import { StandBookingDialog } from './StandBookingDialog';
import { LeadForm } from './LeadForm';
import { RemoveCompanyItemDialog, type CompanyItemToRemove } from './RemoveCompanyItemDialog';

const euros = new Intl.NumberFormat('el-GR', { style: 'currency', currency: 'EUR' });

type Editor =
  | { code: number; kind: 'contact'; contact?: ContactRow }
  | { code: number; kind: 'action'; action?: ActionRow; year?: number }
  | { code: number; kind: 'reminder'; leadId?: number }
  | { code: number; kind: 'booking'; lead: LeadRow }
  | { code: number; kind: 'offer'; lead: LeadRow; version?: OfferVersion }
  | { code: number; kind: 'lead'; lead?: LeadRow }
  | { code: number; kind: 'company' | 'rename' | 'merge' }
  | { code: number; kind: 'remove'; item: CompanyItemToRemove };

function Field({ label, children, full }: { label: string; children: ReactNode; full?: boolean }) {
  return (
    <div className={full ? classes.full : undefined}>
      <dt>{label}</dt>
      <dd>{children ?? '—'}</dd>
    </div>
  );
}

function orderedFields(order: string[], fields: Record<string, ReactNode>, full: string[] = []) {
  return order.map((label) =>
    fields[label] != null && fields[label] !== '' ? (
      <Field key={label} label={label} full={full.includes(label)}>
        {fields[label]}
      </Field>
    ) : null,
  );
}

function orderedSections(order: string[], sections: Record<string, ReactNode>) {
  return order.map((label) => <Fragment key={label}>{sections[label]}</Fragment>);
}

export function CompanyDrawer({
  userId,
  readOnly,
  canViewFloorPlans,
  leadYear,
  opened,
  company,
  onBookingSaved,
  onClose,
}: {
  userId: string;
  readOnly: boolean;
  canViewFloorPlans: boolean;
  leadYear?: number;
  opened: boolean;
  company?: Company;
  onBookingSaved: () => void;
  onClose: () => void;
}) {
  const [editing, setEditing] = useState<Editor | null>(null);
  const [history, setHistory] = useState<{ code: number; leadId: number }>();
  const [floorPlanCompany, setFloorPlanCompany] = useState<number>();
  const [layoutOwner, setLayoutOwner] = useState<string>();
  const customizing = opened && layoutOwner === userId;
  const [savedLayout, setLayout] = useCompanyCardLayout(userId);
  const layout = normalizeCompanyCardLayout(savedLayout);
  const activeEditor = !readOnly && opened && company && editing?.code === company.code ? editing : null;
  const offerLead =
    activeEditor?.kind === 'offer' ? company?.leads.find((item) => item.id === activeEditor.lead.id)?.row : undefined;
  const link = company?.row.files_link;
  const website = companyWebsite(company?.row.website);
  const leads = [...(company?.leads ?? [])].sort((a, b) => b.year - a.year);
  const historyLead =
    opened && company?.code === history?.code ? leads.find((lead) => lead.id === history?.leadId) : undefined;
  const floorPlanOpen = opened && canViewFloorPlans && company != null && floorPlanCompany === company.code;
  const selectedLead = leadYear === undefined ? leads[0] : leads.find((lead) => lead.year === leadYear);
  const actions = [...(company?.actions ?? [])].sort((a, b) => b.day - a.day || b.id - a.id);

  const closeForm = () => setEditing(null);
  function saved(message: string) {
    closeForm();
    notifications.show({ message, color: 'green' });
  }

  return (
    <>
      <Drawer.Root
        opened={opened}
        onClose={() => {
          setEditing(null);
          setHistory(undefined);
          setLayoutOwner(undefined);
          setFloorPlanCompany(undefined);
          onClose();
        }}
        trapFocus={!activeEditor && !customizing && !floorPlanOpen && !historyLead}
        closeOnEscape={!activeEditor && !customizing && !floorPlanOpen && !historyLead}
        closeOnClickOutside={!activeEditor && !customizing && !floorPlanOpen && !historyLead}
        position="right"
        size="min(640px, 100vw)"
        classNames={{
          content: classes.content,
          header: classes.header,
          title: classes.title,
          body: classes.body,
          close: classes.close,
        }}
      >
        <Drawer.Overlay color="#051410" backgroundOpacity={0.45} />
        <Drawer.Content>
          <Drawer.Header>
            <div className={classes.heading}>
              <Drawer.Title>
                {company && <span className={classes.code}>Κωδ. {company.code}</span>}
                {company?.name ?? 'Καρτέλα εταιρείας'}
              </Drawer.Title>
            </div>
            <Drawer.CloseButton aria-label="Κλείσιμο καρτέλας εταιρείας" />
          </Drawer.Header>
          <Drawer.Body>
            {company && (
              <Group gap="xs" className={classes.companyActions} role="group" aria-label="Ενέργειες εταιρείας">
                {!readOnly && (
                  <>
                    <Button
                      size="compact-sm"
                      variant="default"
                      onClick={() => setEditing({ code: company.code, kind: 'lead' })}
                    >
                      + Lead νέας χρονιάς
                    </Button>
                    <Button
                      size="compact-sm"
                      variant="default"
                      onClick={() => setEditing({ code: company.code, kind: 'contact' })}
                    >
                      + Επαφή
                    </Button>
                    <Button
                      size="compact-sm"
                      variant="default"
                      disabled={!leads.length}
                      onClick={() => setEditing({ code: company.code, kind: 'reminder', leadId: selectedLead?.id })}
                    >
                      + Νέα υπενθύμιση
                    </Button>
                  </>
                )}
                <Menu position="bottom-end" withinPortal={false}>
                  <Menu.Target>
                    <Button
                      size="compact-sm"
                      variant="default"
                      className={classes.companyMenu}
                      rightSection={<IconChevronDown size={14} aria-hidden />}
                    >
                      Περισσότερα εταιρείας
                    </Button>
                  </Menu.Target>
                  <Menu.Dropdown>
                    <Menu.Item onClick={() => setLayoutOwner(userId)}>Εξατομίκευση καρτέλας</Menu.Item>
                    {!readOnly && (
                      <>
                        <Menu.Item onClick={() => setEditing({ code: company.code, kind: 'rename' })}>
                          Μετονομασία
                        </Menu.Item>
                        {import.meta.env.MODE !== 'demo' && (
                          <Menu.Item onClick={() => setEditing({ code: company.code, kind: 'merge' })}>
                            Συγχώνευση
                          </Menu.Item>
                        )}
                        <Menu.Divider />
                        <Menu.Item
                          color="red"
                          onClick={() =>
                            setEditing({
                              code: company.code,
                              kind: 'remove',
                              item: { table: 'companies', id: company.code, label: company.name },
                            })
                          }
                        >
                          Διαγραφή
                        </Menu.Item>
                      </>
                    )}
                  </Menu.Dropdown>
                </Menu>
              </Group>
            )}
            {company && (
              <Paper component="section" withBorder radius="md" p="sm" mb="md" aria-label="Σύνοψη lead">
                <Text component="h3" fw={700} size="md" mb="xs">
                  {selectedLead
                    ? `Lead ${selectedLead.year || '—'}`
                    : leadYear
                      ? `Κανένα lead για το ${leadYear}`
                      : 'Κανένα lead'}
                </Text>
                {selectedLead && (
                  <dl className={classes.grid}>
                    <Field label="Χειριστής">{selectedLead.handler || '—'}</Field>
                    <Field label="Πορεία ενδιαφέροντος">{selectedLead.stage || '—'}</Field>
                    <Field label="Hall / Stand">
                      {[selectedLead.row.hall, selectedLead.row.stand].filter(Boolean).join(' · ') || '—'}
                    </Field>
                  </dl>
                )}
                <Group gap="xs" mt={selectedLead ? 'sm' : undefined}>
                  {!readOnly && (
                    <Button
                      size="compact-sm"
                      onClick={() => setEditing({ code: company.code, kind: 'action', year: selectedLead?.year })}
                    >
                      + Νέα ενέργεια
                    </Button>
                  )}
                  {website && (
                    <Button
                      component="a"
                      href={website}
                      target="_blank"
                      rel="noopener noreferrer"
                      size="compact-sm"
                      variant="default"
                    >
                      Ιστότοπος
                    </Button>
                  )}
                  {canViewFloorPlans && (
                    <Button size="compact-sm" variant="default" onClick={() => setFloorPlanCompany(company.code)}>
                      Προβολή κάτοψης
                    </Button>
                  )}
                </Group>
              </Paper>
            )}
            {company ? (
              orderedSections(layout.sections, {
                Στοιχεία: (
                  <section className={classes.section}>
                    <Group justify="space-between" mb="xs">
                      <h3 className={classes.detailsHeading}>Στοιχεία</h3>
                      {!readOnly && (
                        <Button
                          size="compact-sm"
                          variant="default"
                          aria-label="Επεξεργασία στοιχείων εταιρείας"
                          onClick={() => setEditing({ code: company.code, kind: 'company' })}
                        >
                          Επεξεργασία
                        </Button>
                      )}
                    </Group>
                    <dl className={classes.grid}>
                      {orderedFields(layout.details, {
                        Κλάδος: company.row.sector || '—',
                        Χώρα: (countryOf(company.row.country ?? '')?.label ?? company.row.country) || '—',
                        'FG/RET': company.row.fgret || '—',
                        Tellody: company.row.tellody || '—',
                        Ιστότοπος: website ? (
                          <Anchor href={website} target="_blank" rel="noopener noreferrer" fz="inherit">
                            {company.row.website}
                          </Anchor>
                        ) : (
                          company.row.website || '—'
                        ),
                        'Σύνδεσμος αρχείων': link?.startsWith('https://') ? (
                          <Anchor href={link} target="_blank" rel="noopener noreferrer" fz="inherit">
                            Άνοιγμα
                          </Anchor>
                        ) : (
                          link || '—'
                        ),
                      })}
                    </dl>
                  </section>
                ),
                Επαφές: (
                  <CompanyContacts
                    readOnly={readOnly}
                    company={company}
                    fields={layout.contacts}
                    onEdit={(contact) => setEditing({ code: company.code, kind: 'contact', contact })}
                    onRemove={(contact) =>
                      setEditing({
                        code: company.code,
                        kind: 'remove',
                        item: { table: 'contacts', id: contact.id, label: contact.name },
                      })
                    }
                  />
                ),
                Leads: (
                  <section className={classes.section}>
                    <h3>Leads</h3>
                    {!leads.length && <p className={classes.muted}>Κανένα lead.</p>}
                    {leads.map((lead) => (
                      <article className={classes.card} key={lead.id}>
                        <div className={classes.cardHeader}>
                          <strong className={classes.year}>{lead.year || '—'}</strong>
                          <span className={classes.stage}>
                            <span className={classes.dot} data-open={lead.open} />
                            {lead.stage || '—'}
                          </span>
                        </div>
                        <dl className={classes.grid}>
                          {orderedFields(
                            layout.leads,
                            {
                              Χειριστής: lead.handler || '—',
                              Χορηγία: lead.sponsor || '—',
                              Προέλευση: lead.row.source || '—',
                              'Hall / Stand': [lead.row.hall, lead.row.stand].filter(Boolean).join(' · ') || '—',
                              'Τ.μ.': lead.row.sqm === '' ? '—' : (lead.row.sqm ?? '—'),
                              'Συμφωνημένο ποσό (χωρίς ΦΠΑ)':
                                lead.row.agreed_amount == null ? '—' : euros.format(lead.row.agreed_amount),
                              'Τελευταία επαφή': formatDay(lead.lastDay) || 'καμία',
                              'Εκθέτης προηγ. χρονιάς': lead.prevExhibitor ? 'Ναι' : 'Όχι',
                              'Λόγος ακύρωσης': lead.row.cancel_reason,
                              Σημειώσεις: lead.row.notes,
                              'Αρχικά σχόλια List': lead.row.list_comments,
                            },
                            ['Σημειώσεις', 'Αρχικά σχόλια List'],
                          )}
                        </dl>
                        <div
                          className={classes.leadActions}
                          data-read-only={readOnly || undefined}
                          role="group"
                          aria-label={`Ενέργειες lead ${lead.year}`}
                        >
                          {!readOnly && (
                            <Button
                              variant="light"
                              size="compact-sm"
                              aria-label={`Προσφορά lead ${lead.year}`}
                              onClick={() => setEditing({ code: company.code, kind: 'offer', lead: lead.row })}
                            >
                              Προσφορά
                            </Button>
                          )}
                          <Button
                            variant="default"
                            size="compact-sm"
                            aria-label={`Ιστορικό προσφορών lead ${lead.year}`}
                            onClick={() => setHistory({ code: company.code, leadId: lead.id })}
                          >
                            Ιστορικό προσφορών
                          </Button>
                          {!readOnly && (
                            <>
                              <Button
                                variant="default"
                                size="compact-sm"
                                aria-label={`Κράτηση stand lead ${lead.year}`}
                                onClick={() => setEditing({ code: company.code, kind: 'booking', lead: lead.row })}
                              >
                                Κράτηση stand
                              </Button>
                              <Menu position="bottom-end" withinPortal={false}>
                                <Menu.Target>
                                  <Button
                                    variant="default"
                                    size="compact-sm"
                                    aria-label={`Περισσότερα lead ${lead.year}`}
                                    rightSection={<IconChevronDown size={14} aria-hidden />}
                                  >
                                    Περισσότερα
                                  </Button>
                                </Menu.Target>
                                <Menu.Dropdown>
                                  <Menu.Item
                                    onClick={() => setEditing({ code: company.code, kind: 'action', year: lead.year })}
                                  >
                                    + Ενέργεια
                                  </Menu.Item>
                                  <Menu.Item
                                    onClick={() =>
                                      setEditing({ code: company.code, kind: 'reminder', leadId: lead.id })
                                    }
                                  >
                                    Νέα υπενθύμιση
                                  </Menu.Item>
                                  <Menu.Item
                                    onClick={() => setEditing({ code: company.code, kind: 'lead', lead: lead.row })}
                                  >
                                    Επεξεργασία
                                  </Menu.Item>
                                  <Menu.Divider />
                                  <Menu.Item
                                    color="red"
                                    onClick={() =>
                                      setEditing({
                                        code: company.code,
                                        kind: 'remove',
                                        item: { table: 'leads', id: lead.id, label: company.name, year: lead.year },
                                      })
                                    }
                                  >
                                    Διαγραφή lead
                                  </Menu.Item>
                                </Menu.Dropdown>
                              </Menu>
                            </>
                          )}
                        </div>
                      </article>
                    ))}
                  </section>
                ),
                'Ιστορικό ενεργειών': (
                  <section className={classes.section}>
                    <h3>Ιστορικό ενεργειών ({actions.length})</h3>
                    {actions.length ? (
                      <ol className={classes.timeline}>
                        {actions.map((action) => (
                          <li key={action.id}>
                            {!readOnly && (
                              <>
                                <Button
                                  className={classes.editAction}
                                  variant="default"
                                  size="compact-sm"
                                  aria-label={`Αλλαγή ενέργειας ${formatDay(action.day)} – ${action.type || 'Σχόλιο'} (${action.id})`}
                                  onClick={() => {
                                    const row = store.getSnapshot().data.actions.find((item) => item.id === action.id);
                                    if (row) setEditing({ code: company.code, kind: 'action', action: row });
                                  }}
                                >
                                  Αλλαγή
                                </Button>
                                <Button
                                  className={classes.editAction}
                                  variant="default"
                                  size="compact-sm"
                                  aria-label={`Διαγραφή ενέργειας ${formatDay(action.day)} (${action.id})`}
                                  onClick={() =>
                                    setEditing({
                                      code: company.code,
                                      kind: 'remove',
                                      item: {
                                        table: 'actions',
                                        id: action.id,
                                        label: [formatDay(action.day), action.type, action.description]
                                          .filter(Boolean)
                                          .join(' · '),
                                      },
                                    })
                                  }
                                >
                                  Σβήσιμο
                                </Button>
                              </>
                            )}
                            <div className={classes.muted}>
                              {[formatDay(action.day), action.year, action.handler].filter(Boolean).join(' · ')}
                            </div>
                            <div>
                              {action.type && (
                                <>
                                  <strong>{action.type}</strong> ·{' '}
                                </>
                              )}
                              {action.description}
                            </div>
                          </li>
                        ))}
                      </ol>
                    ) : (
                      <p className={classes.muted}>Καμία ενέργεια.</p>
                    )}
                  </section>
                ),
              })
            ) : (
              <p className={classes.muted}>Η εταιρεία δεν είναι διαθέσιμη.</p>
            )}
          </Drawer.Body>
        </Drawer.Content>
      </Drawer.Root>
      {floorPlanOpen && (
        <CompanyFloorPlanDialog hall={selectedLead?.row.hall ?? ''} onClose={() => setFloorPlanCompany(undefined)} />
      )}
      {customizing && (
        <CompanyCardLayoutDialog
          layout={layout}
          onClose={() => setLayoutOwner(undefined)}
          onSave={(value) => {
            setLayout(value);
            setLayoutOwner(undefined);
            notifications.show({ message: 'Η προσωπική διάταξη αποθηκεύτηκε.', color: 'green' });
          }}
        />
      )}
      {company && activeEditor?.kind === 'merge' && (
        <MergeCompanyDialog company={company} onClose={closeForm} onSaved={saved} />
      )}
      {company && activeEditor?.kind === 'remove' && (
        <RemoveCompanyItemDialog
          companyCode={company.code}
          item={activeEditor.item}
          onClose={closeForm}
          onSaved={(message) => {
            saved(message);
            if (activeEditor.item.table === 'companies') onClose();
          }}
        />
      )}
      {company && activeEditor?.kind === 'contact' && (
        <ContactForm company={company} contact={activeEditor.contact} onClose={closeForm} onSaved={saved} />
      )}
      {company && activeEditor?.kind === 'action' && (
        <ActionForm
          company={company}
          action={activeEditor.action}
          leadYear={activeEditor.year}
          onClose={closeForm}
          onSaved={saved}
        />
      )}
      {company && activeEditor?.kind === 'reminder' && (
        <FollowUpForm
          company={company}
          initialLead={leads.find((lead) => lead.id === activeEditor.leadId)}
          onClose={closeForm}
          onSaved={saved}
        />
      )}
      {company && historyLead && (
        <OfferHistory
          key={historyLead.id}
          leadId={historyLead.id}
          year={historyLead.year}
          onClose={() => setHistory(undefined)}
          onCopy={
            readOnly
              ? undefined
              : (version) => {
                  setHistory(undefined);
                  setEditing({ code: company.code, kind: 'offer', lead: historyLead.row, version });
                }
          }
        />
      )}
      {company && activeEditor?.kind === 'offer' && offerLead && (
        <OfferForm
          userId={userId}
          lead={offerLead}
          version={activeEditor.version}
          seed={{
            company: company.name,
            hall: activeEditor.lead.hall ?? '',
            stand: activeEditor.lead.stand ?? '',
            sqm: activeEditor.lead.sqm ?? '',
          }}
          onClose={closeForm}
        />
      )}
      {activeEditor?.kind === 'booking' && (
        <StandBookingDialog
          lead={activeEditor.lead}
          onClose={closeForm}
          onSaved={() => {
            onBookingSaved();
            saved('Η κράτηση ενημερώθηκε.');
          }}
        />
      )}
      {company && activeEditor?.kind === 'lead' && (
        <LeadForm
          company={company}
          lead={activeEditor.lead}
          onClose={closeForm}
          onSaved={saved}
          onBookingSaved={onBookingSaved}
        />
      )}
      {company && (activeEditor?.kind === 'company' || activeEditor?.kind === 'rename') && (
        <CompanyDetailsForm
          company={company.row}
          rename={activeEditor.kind === 'rename'}
          onClose={closeForm}
          onSaved={saved}
        />
      )}
    </>
  );
}

function CompanyContacts({
  readOnly,
  company,
  fields,
  onEdit,
  onRemove,
}: {
  readOnly: boolean;
  company: Company;
  fields: string[];
  onEdit: (contact: ContactRow) => void;
  onRemove: (contact: ContactRow) => void;
}) {
  return (
    <section className={classes.section}>
      <h3>Επαφές ({company.contacts.length})</h3>
      {!company.contacts.length && <p className={classes.muted}>Καμία επαφή.</p>}
      {company.contacts.map((contact) => (
        <article className={classes.card} key={contact.id}>
          <div className={classes.cardHeader}>
            <strong>{contact.name}</strong>
            {contact.is_primary && (
              <Badge variant="light" size="sm">
                Κύρια
              </Badge>
            )}
            {!readOnly && (
              <>
                <Button
                  ml="auto"
                  variant="default"
                  size="compact-sm"
                  aria-label={`Επεξεργασία επαφής ${contact.name}`}
                  onClick={() => onEdit(contact)}
                >
                  Επεξεργασία
                </Button>
                <Button
                  variant="default"
                  size="compact-sm"
                  aria-label={`Αφαίρεση επαφής ${contact.name}`}
                  onClick={() => onRemove(contact)}
                >
                  Αφαίρεση
                </Button>
              </>
            )}
          </div>
          <dl className={classes.grid}>
            {orderedFields(
              fields,
              {
                Θέση: contact.role,
                Τηλέφωνο: contact.phone,
                Email: contact.email ? <Emails value={contact.email} /> : null,
                Σημειώσεις: contact.notes,
              },
              ['Σημειώσεις'],
            )}
          </dl>
        </article>
      ))}
    </section>
  );
}
