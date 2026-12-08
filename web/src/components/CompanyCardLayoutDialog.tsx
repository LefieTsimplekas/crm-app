import { Tabs } from '@mantine/core';
import { useState } from 'react';
import { companyCardChoices, type CompanyCardLayout } from '../domain/companyCardLayout';
import { OrderedChoices } from './ColumnChooser';
import { CompanyFormDialog } from './CompanyFormDialog';

export function CompanyCardLayoutDialog({
  layout,
  onSave,
  onClose,
}: {
  layout: CompanyCardLayout;
  onSave: (layout: CompanyCardLayout) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState(layout);
  const tabs = [
    ['sections', 'Ενότητες'],
    ['details', 'Στοιχεία'],
    ['contacts', 'Επαφές'],
    ['leads', 'Leads'],
  ] as const;
  return (
    <CompanyFormDialog
      title="Εξατομίκευση καρτέλας"
      submitLabel="Αποθήκευση διάταξης"
      pending={false}
      onClose={onClose}
      onSubmit={(event) => {
        event.preventDefault();
        onSave(draft);
      }}
    >
      <Tabs defaultValue="sections" keepMounted={false}>
        <Tabs.List>
          {tabs.map(([key, label]) => (
            <Tabs.Tab key={key} value={key}>
              {label}
            </Tabs.Tab>
          ))}
        </Tabs.List>
        {tabs.map(([key]) => (
          <Tabs.Panel key={key} value={key} pt="sm">
            <OrderedChoices
              all={companyCardChoices[key]}
              defaults={companyCardChoices[key]}
              selected={draft[key]}
              onChange={(selected) => setDraft((current) => ({ ...current, [key]: selected }))}
            />
          </Tabs.Panel>
        ))}
      </Tabs>
    </CompanyFormDialog>
  );
}
