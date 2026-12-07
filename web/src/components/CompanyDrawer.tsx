import { Anchor, Badge, Button, Drawer, Group } from '@mantine/core';
import { useState, type ReactNode } from 'react';
import { notifications } from '@mantine/notifications';
import { store } from '../data/store';
import { countryOf } from '../domain/countries';
import { formatDay } from '../domain/text';
import type { ActionRow, Company, ContactRow, LeadRow } from '../domain/types';
import { ActionForm } from './ActionForm';
import { CompanyDetailsForm } from './CompanyDetailsForm';
import classes from './CompanyDrawer.module.css';
import { ContactForm } from './ContactForm';
import { Emails } from './Emails';
import { MergeCompanyDialog } from './MergeCompanyDialog';
import { OfferForm } from './OfferForm';
import { StandBookingDialog } from './StandBookingDialog';
import { LeadForm } from './LeadForm';
import { RemoveCompanyItemDialog, type CompanyItemToRemove } from './RemoveCompanyItemDialog';

const euros = new Intl.NumberFormat('el-GR', { style: 'currency', currency: 'EUR' });

type Editor =
  | { code: number; kind: 'contact'; contact?: ContactRow }
  | { code: number; kind: 'action'; action?: ActionRow; year?: number }
  | { code: number; kind: 'booking'; lead: LeadRow }
  | { code: number; kind: 'offer'; lead: LeadRow }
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

export function CompanyDrawer({
  userId,
  readOnly,
  opened,
  company,
  onBookingSaved,
  onClose,
}: {
  userId: string;
  readOnly: boolean;
  opened: boolean;
  company?: Company;
  onBookingSaved: () => void;
  onClose: () => void;
}) {
  const [editing, setEditing] = useState<Editor | null>(null);
  const activeEditor = !readOnly && opened && company && editing?.code === company.code ? editing : null;
  const offerLead =
    activeEditor?.kind === 'offer' ? company?.leads.find((item) => item.id === activeEditor.lead.id)?.row : undefined;
  const link = company?.row.files_link;
  const leads = [...(company?.leads ?? [])].sort((a, b) => b.year - a.year);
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
          onClose();
        }}
        trapFocus={!activeEditor}
        closeOnEscape={!activeEditor}
        closeOnClickOutside={!activeEditor}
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
              {company && !readOnly && (
                <Group gap="xs" className={classes.drawerActions}>
                  <Button
                    size="compact-sm"
                    className={classes.addAction}
                    onClick={() => setEditing({ code: company.code, kind: 'action' })}
                  >
                    + Ενέργεια
                  </Button>
                  <Button
                    size="compact-sm"
                    variant="outline"
                    className={classes.outlineAction}
                    onClick={() => setEditing({ code: company.code, kind: 'lead' })}
                  >
                    + Lead νέας χρονιάς
                  </Button>
                  <Button
                    size="compact-sm"
                    variant="outline"
                    className={classes.outlineAction}
                    onClick={() => setEditing({ code: company.code, kind: 'contact' })}
                  >
                    + Επαφή
                  </Button>
                  <Button
                    size="compact-sm"
                    variant="outline"
                    className={classes.outlineAction}
                    onClick={() => setEditing({ code: company.code, kind: 'rename' })}
                  >
                    Μετονομασία
                  </Button>
                  {import.meta.env.MODE !== 'demo' && (
                    <Button
                      size="compact-sm"
                      variant="outline"
                      className={classes.outlineAction}
                      onClick={() => setEditing({ code: company.code, kind: 'merge' })}
                    >
                      Συγχώνευση
                    </Button>
                  )}
                  <Button
                    size="compact-sm"
                    variant="outline"
                    className={classes.outlineAction}
                    onClick={() =>
                      setEditing({
                        code: company.code,
                        kind: 'remove',
                        item: { table: 'companies', id: company.code, label: company.name },
                      })
                    }
                  >
                    Διαγραφή
                  </Button>
                </Group>
              )}
            </div>
            <Drawer.CloseButton aria-label="Κλείσιμο καρτέλας εταιρείας" />
          </Drawer.Header>
          <Drawer.Body>
            {company ? (
              <>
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
                    <Field label="Κλάδος">{company.row.sector || '—'}</Field>
                    <Field label="Χώρα">
                      {(countryOf(company.row.country ?? '')?.label ?? company.row.country) || '—'}
                    </Field>
                    <Field label="FG/RET">{company.row.fgret || '—'}</Field>
                    <Field label="Tellody">{company.row.tellody || '—'}</Field>
                    <Field label="Αναγνωριστικό List">{company.row.list_id || '—'}</Field>
                    <Field label="Σύνδεσμος αρχείων">
                      {link?.startsWith('https://') ? (
                        <Anchor href={link} target="_blank" rel="noopener noreferrer" fz="inherit">
                          Άνοιγμα
                        </Anchor>
                      ) : (
                        link || '—'
                      )}
                    </Field>
                  </dl>
                </section>
                <CompanyContacts
                  readOnly={readOnly}
                  company={company}
                  onEdit={(contact) => setEditing({ code: company.code, kind: 'contact', contact })}
                  onRemove={(contact) =>
                    setEditing({
                      code: company.code,
                      kind: 'remove',
                      item: { table: 'contacts', id: contact.id, label: contact.name },
                    })
                  }
                />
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
                        {!readOnly && (
                          <>
                            <Button
                              ml="auto"
                              variant="default"
                              size="compact-sm"
                              onClick={() => setEditing({ code: company.code, kind: 'action', year: lead.year })}
                            >
                              + Ενέργεια
                            </Button>
                            <Button
                              variant="default"
                              size="compact-xs"
                              aria-label={`Προσφορά lead ${lead.year}`}
                              onClick={() => setEditing({ code: company.code, kind: 'offer', lead: lead.row })}
                            >
                              Προσφορά
                            </Button>
                            <Button
                              variant="default"
                              size="compact-sm"
                              aria-label={`Κράτηση stand lead ${lead.year}`}
                              onClick={() => setEditing({ code: company.code, kind: 'booking', lead: lead.row })}
                            >
                              Κράτηση stand
                            </Button>
                            <Button
                              variant="default"
                              size="compact-sm"
                              aria-label={`Επεξεργασία lead ${lead.year}`}
                              onClick={() => setEditing({ code: company.code, kind: 'lead', lead: lead.row })}
                            >
                              Επεξεργασία
                            </Button>
                            <Button
                              variant="default"
                              size="compact-sm"
                              aria-label={`Διαγραφή lead ${lead.year}`}
                              onClick={() =>
                                setEditing({
                                  code: company.code,
                                  kind: 'remove',
                                  item: { table: 'leads', id: lead.id, label: company.name, year: lead.year },
                                })
                              }
                            >
                              Διαγραφή
                            </Button>
                          </>
                        )}
                      </div>
                      <dl className={classes.grid}>
                        <Field label="Χειριστής">{lead.handler || '—'}</Field>
                        <Field label="Χορηγία">{lead.sponsor || '—'}</Field>
                        <Field label="Προέλευση">{lead.row.source || '—'}</Field>
                        <Field label="Hall / Stand">
                          {[lead.row.hall, lead.row.stand].filter(Boolean).join(' · ') || '—'}
                        </Field>
                        <Field label="Τ.μ.">{lead.row.sqm === '' ? '—' : lead.row.sqm}</Field>
                        <Field label="Συμφωνημένο ποσό (χωρίς ΦΠΑ)">
                          {lead.row.agreed_amount == null ? '—' : euros.format(lead.row.agreed_amount)}
                        </Field>
                        <Field label="Τελευταία επαφή">{formatDay(lead.lastDay) || 'καμία'}</Field>
                        <Field label="Εκθέτης προηγ. χρονιάς">{lead.prevExhibitor ? 'Ναι' : 'Όχι'}</Field>
                        {lead.row.cancel_reason && <Field label="Λόγος ακύρωσης">{lead.row.cancel_reason}</Field>}
                        {lead.row.notes && (
                          <Field label="Σημειώσεις" full>
                            {lead.row.notes}
                          </Field>
                        )}
                        {lead.row.list_comments && (
                          <Field label="Αρχικά σχόλια List" full>
                            {lead.row.list_comments}
                          </Field>
                        )}
                      </dl>
                    </article>
                  ))}
                </section>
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
              </>
            ) : (
              <p className={classes.muted}>Η εταιρεία δεν είναι διαθέσιμη.</p>
            )}
          </Drawer.Body>
        </Drawer.Content>
      </Drawer.Root>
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
      {company && activeEditor?.kind === 'offer' && offerLead && (
        <OfferForm
          userId={userId}
          lead={offerLead}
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
        <LeadForm company={company} lead={activeEditor.lead} onClose={closeForm} onSaved={saved} />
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
  onEdit,
  onRemove,
}: {
  readOnly: boolean;
  company: Company;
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
            {contact.role && <Field label="Θέση">{contact.role}</Field>}
            {contact.phone && <Field label="Τηλέφωνο">{contact.phone}</Field>}
            {contact.email && (
              <Field label="Email">
                <Emails value={contact.email} />
              </Field>
            )}
            {contact.notes && (
              <Field label="Σημειώσεις" full>
                {contact.notes}
              </Field>
            )}
          </dl>
        </article>
      ))}
    </section>
  );
}
