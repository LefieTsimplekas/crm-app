import { Badge, Button, Title, UnstyledButton } from '@mantine/core';
import type { ReactNode } from 'react';
import classes from './AppLayout.module.css';
import { ExportExcelButton } from './ExportExcelButton';

export interface NavItem {
  id: string;
  label: string;
}
interface Props {
  email: string;
  live: boolean;
  items: NavItem[];
  current?: string;
  readOnly: boolean;
  onNavigate: (id: string) => void;
  onLogout?: () => void;
  onInstall?: () => void;
  toolbar: ReactNode;
  children: ReactNode;
}

export function AppLayout({
  email,
  live,
  items,
  current,
  readOnly,
  onNavigate,
  onLogout,
  onInstall,
  toolbar,
  children,
}: Props) {
  return (
    <>
      <header className={classes.header}>
        <div className={classes.bar}>
          <Title order={1} className={classes.brand}>
            Leads CRM
          </Title>
          <span className={classes.email} title={email}>
            <span
              className={classes.dot}
              data-live={live || undefined}
              role="img"
              aria-label={live ? 'Ζωντανή ενημέρωση ενεργή' : 'Χωρίς ζωντανή ενημέρωση'}
            />
            {email}
          </span>
          <div className={classes.account}>
            {onInstall && (
              <Button variant="outline" onClick={onInstall}>
                Εγκατάσταση εφαρμογής
              </Button>
            )}
            {readOnly ? <Badge variant="light">Μόνο ανάγνωση</Badge> : <ExportExcelButton />}
            {onLogout && (
              <Button variant="outline" onClick={onLogout}>
                Αποσύνδεση
              </Button>
            )}
          </div>
        </div>
        <nav aria-label="Κύρια πλοήγηση" className={classes.nav}>
          {items.map((it) => (
            <UnstyledButton
              key={it.id}
              className={classes.tab}
              aria-current={it.id === current ? 'page' : undefined}
              onClick={() => onNavigate(it.id)}
            >
              {it.label}
            </UnstyledButton>
          ))}
        </nav>
        {!readOnly && (
          <div className={classes.toolbar} aria-label="Ενέργειες CRM" role="group">
            {toolbar}
          </div>
        )}
      </header>
      <main className={classes.main}>{children}</main>
    </>
  );
}
