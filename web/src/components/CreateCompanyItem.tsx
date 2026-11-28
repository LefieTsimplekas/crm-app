import { NativeSelect, Select } from '@mantine/core';
import { useState } from 'react';
import { useData } from '../data/useData';
import { ActionForm } from './ActionForm';
import { CompanyFormDialog } from './CompanyFormDialog';
import { ContactForm } from './ContactForm';
import { RemoveCompanyItemDialog, type CompanyItemToRemove } from './RemoveCompanyItemDialog';

export type CompanyItemRequest = { kind: 'action' | 'contact' | 'remove'; companyCode?: number; year?: number };

export function CreateCompanyItem({
  request,
  onClose,
  onSaved,
}: {
  request: CompanyItemRequest;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const { derived } = useData();
  const [choice, setChoice] = useState<string | null>(null);
  const [leadId, setLeadId] = useState('');
  const [item, setItem] = useState<CompanyItemToRemove | null>(null);
  const [companyCode, setCompanyCode] = useState(request.companyCode);
  const company = companyCode === undefined ? undefined : derived.companies.get(companyCode);
  if (company && request.kind === 'remove' && item) {
    return <RemoveCompanyItemDialog companyCode={company.code} item={item} onClose={onClose} onSaved={onSaved} />;
  }
  if (company && request.kind !== 'remove') {
    return request.kind === 'action' ? (
      <ActionForm company={company} leadYear={request.year} onClose={onClose} onSaved={onSaved} />
    ) : (
      <ContactForm company={company} onClose={onClose} onSaved={onSaved} />
    );
  }

  const options = Array.from(derived.companies.values())
    .filter((row) => request.kind !== 'action' || row.leads.some((lead) => lead.year > 0))
    .map(({ code, name }) => ({ value: String(code), label: `${code} · ${name}` }));

  const picked = choice ? derived.companies.get(Number(choice)) : undefined;
  return (
    <CompanyFormDialog
      title={
        {
          action: 'Επιλογή εταιρείας για νέα ενέργεια',
          contact: 'Επιλογή εταιρείας για νέα επαφή',
          remove: 'Διαγραφή',
        }[request.kind]
      }
      submitLabel="Συνέχεια"
      pending={false}
      onClose={onClose}
      onSubmit={(event) => {
        event.preventDefault();
        if (!picked) return;
        if (request.kind === 'remove') {
          const lead = picked.leads.find((entry) => String(entry.id) === leadId);
          if (leadId && !lead) return;
          setItem(
            lead
              ? { table: 'leads', id: lead.id, label: picked.name, year: lead.year }
              : { table: 'companies', id: picked.code, label: picked.name },
          );
        }
        setCompanyCode(picked.code);
      }}
    >
      <Select
        label="Εταιρεία"
        data={options}
        value={choice}
        onChange={(value) => {
          setChoice(value);
          setLeadId('');
        }}
        data-autofocus
        required
        searchable
        limit={25}
        nothingFoundMessage="Δεν βρέθηκε διαθέσιμη εταιρεία"
        comboboxProps={{ withinPortal: false }}
      />
      {request.kind === 'remove' && (
        <NativeSelect
          label="Τι θα διαγραφεί"
          disabled={!picked}
          value={leadId}
          onChange={(event) => setLeadId(event.currentTarget.value)}
          data={[
            { value: '', label: 'Ολόκληρη η εταιρεία' },
            ...[...(picked?.leads ?? [])]
              .sort((a, b) => b.year - a.year)
              .map(({ id, year }) => ({
                value: String(id),
                label: `Μόνο το lead ${year}`,
              })),
          ]}
        />
      )}
    </CompanyFormDialog>
  );
}
