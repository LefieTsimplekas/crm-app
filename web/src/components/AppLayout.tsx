import { ActionIcon, Badge, Button, Menu, Title, Tooltip, UnstyledButton } from '@mantine/core';
import { useLocalStorage } from '@mantine/hooks';
import { IconChevronDown, IconPin, IconPinnedOff } from '@tabler/icons-react';
import type { ReactNode } from 'react';
import type { TrackingTabFilters } from '../pages/TrackingPage';
import classes from './AppLayout.module.css';
import { ExportExcelButton } from './ExportExcelButton';

export interface NavItem {
  id: string;
  label: string;
}
export type NavEntry = NavItem | (NavItem & { items: NavItem[] });

interface Props {
  userId: string;
  email: string;
  live: boolean;
  items: NavEntry[];
  current?: string;
  readOnly: boolean;
  trackingFilters?: TrackingTabFilters;
  onNavigate: (id: string) => void;
  onLogout?: () => void;
  onInstall?: () => void;
  toolbar: ReactNode;
  notifications?: ReactNode;
  children: ReactNode;
}

export function AppLayout({
  userId,
  email,
  live,
  items,
  current,
  readOnly,
  trackingFilters,
  onNavigate,
  onLogout,
  onInstall,
  toolbar,
  notifications,
  children,
}: Props) {
  const storageScope = import.meta.env.MODE === 'demo' ? 'demo:' : '';
  const [pinned, setPinned] = useLocalStorage({
    key: `leadscrm:${storageScope}pinned-navigation:${userId}`,
    defaultValue: false,
    getInitialValueInEffect: false,
  });
  const pin = pinned === true;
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
            {readOnly ? (
              <Badge variant="light">Μόνο ανάγνωση</Badge>
            ) : (
              <ExportExcelButton trackingFilters={trackingFilters} />
            )}
            {onLogout && (
              <Button variant="outline" onClick={onLogout}>
                Αποσύνδεση
              </Button>
            )}
          </div>
        </div>
      </header>
      <div className={classes.navigation} data-pinned={pin || undefined}>
        <nav aria-label="Κύρια πλοήγηση" className={classes.nav}>
          {items.map((entry) =>
            'items' in entry ? (
              <Menu key={entry.id} position="bottom-start" withinPortal>
                <Menu.Target>
                  <UnstyledButton
                    className={classes.tab}
                    data-active={entry.items.some((item) => item.id === current) || undefined}
                  >
                    {entry.label}
                    <IconChevronDown size={14} aria-hidden />
                  </UnstyledButton>
                </Menu.Target>
                <Menu.Dropdown>
                  {entry.items.map((item) => (
                    <Menu.Item
                      key={item.id}
                      aria-current={item.id === current ? 'page' : undefined}
                      onClick={() => onNavigate(item.id)}
                    >
                      {item.label}
                    </Menu.Item>
                  ))}
                </Menu.Dropdown>
              </Menu>
            ) : (
              <UnstyledButton
                key={entry.id}
                className={classes.tab}
                aria-current={entry.id === current ? 'page' : undefined}
                onClick={() => onNavigate(entry.id)}
              >
                {entry.label}
              </UnstyledButton>
            ),
          )}
        </nav>
        {notifications}
        <Tooltip
          label={pin ? 'Απόκρυψη μενού στο σκρολάρισμα' : 'Διατήρηση μενού στο σκρολάρισμα'}
          position="bottom-end"
          events={{ hover: true, focus: true, touch: false }}
        >
          <ActionIcon
            variant="subtle"
            className={classes.pin}
            size={32}
            aria-label="Σταθερή μπάρα μενού"
            aria-pressed={pin}
            onClick={() => setPinned(!pin)}
          >
            {pin ? <IconPinnedOff size={18} aria-hidden /> : <IconPin size={18} aria-hidden />}
          </ActionIcon>
        </Tooltip>
      </div>
      {!readOnly && (
        <div className={classes.toolbar} aria-label="Ενέργειες CRM" role="group">
          {toolbar}
        </div>
      )}
      <main className={classes.main}>{children}</main>
    </>
  );
}
