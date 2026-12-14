import {
  ActionIcon,
  Alert,
  Badge,
  Button,
  Group,
  Indicator,
  Modal,
  Paper,
  Stack,
  Text,
  TextInput,
  Tooltip,
} from '@mantine/core';
import { IconBell } from '@tabler/icons-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { followUpsChanged, refreshFollowUps } from '../data/followUps';
import { supabase } from '../data/supabase';
import { followUpToday, type FollowUp } from '../domain/followUps';
import { dayFromISO, formatDay } from '../domain/text';
import type { Lead } from '../domain/types';
import classes from './AppLayout.module.css';
import { ErrorView, Loading } from './StateViews';

type Feed = { status: 'loading' } | { status: 'error' } | { status: 'ready'; reminders: FollowUp[]; today: string };

export function FollowUpNotifications({
  leads,
  readOnly,
  onOpenCompany,
}: {
  leads: Lead[];
  readOnly: boolean;
  onOpenCompany: (code: number, year: number) => void;
}) {
  const [opened, setOpened] = useState(false);
  const startupChecked = useRef(false);
  const [feed, setFeed] = useState<Feed>({ status: 'loading' });
  const leadById = useMemo(() => new Map(leads.map((lead) => [lead.id, lead])), [leads]);

  useEffect(() => {
    let request: AbortController | undefined;
    async function load() {
      request?.abort();
      const controller = new AbortController();
      request = controller;
      try {
        const reminders: FollowUp[] = [];
        for (let offset = 0; ; offset += 500) {
          const { data, error } = await supabase
            .from('follow_up_reminders')
            .select('id, lead_id, due_on, note')
            .is('completed_at', null)
            .order('due_on')
            .order('id')
            .range(offset, offset + 499)
            .abortSignal(controller.signal);
          if (controller.signal.aborted) return;
          if (error || !data) throw error ?? new Error();
          reminders.push(...data);
          if (data.length < 500) break;
        }
        const today = followUpToday();
        setFeed({ status: 'ready', reminders, today });
        if (!startupChecked.current) {
          startupChecked.current = true;
          if (reminders.some((row) => row.due_on <= today)) setOpened(true);
        }
      } catch {
        if (!controller.signal.aborted) setFeed({ status: 'error' });
      }
    }

    void load();
    const timer = window.setInterval(load, 60_000);
    window.addEventListener('focus', load);
    window.addEventListener(followUpsChanged, load);
    return () => {
      request?.abort();
      window.clearInterval(timer);
      window.removeEventListener('focus', load);
      window.removeEventListener(followUpsChanged, load);
    };
  }, []);

  const due = feed.status === 'ready' ? feed.reminders.filter((row) => row.due_on <= feed.today).length : 0;

  return (
    <>
      <Indicator label={due > 99 ? '99+' : due} size={16} color="red" disabled={!due} inline>
        <Tooltip label={due ? `${due} υπενθυμίσεις προς ενέργεια` : 'Υπενθυμίσεις επανεπικοινωνίας'}>
          <ActionIcon
            size={32}
            variant="subtle"
            className={classes.pin}
            aria-label={`Υπενθυμίσεις επανεπικοινωνίας${due ? ` (${due} προς ενέργεια)` : ''}`}
            aria-haspopup="dialog"
            onClick={() => {
              setOpened(true);
              refreshFollowUps();
            }}
          >
            <IconBell size={20} aria-hidden />
          </ActionIcon>
        </Tooltip>
      </Indicator>
      <Modal
        opened={opened}
        onClose={() => setOpened(false)}
        title="Υπενθυμίσεις επανεπικοινωνίας"
        size="lg"
        zIndex={300}
        closeButtonProps={{ 'aria-label': 'Κλείσιμο υπενθυμίσεων' }}
      >
        {feed.status === 'loading' ? (
          <Loading label="Φόρτωση υπενθυμίσεων…" />
        ) : feed.status === 'error' ? (
          <ErrorView message="Δεν φορτώθηκαν οι υπενθυμίσεις." onRetry={refreshFollowUps} />
        ) : feed.reminders.length ? (
          <Stack gap="sm">
            {feed.reminders.map((row) => {
              const lead = leadById.get(row.lead_id);
              return (
                <ReminderCard
                  key={row.id}
                  reminder={row}
                  today={feed.today}
                  lead={lead}
                  readOnly={readOnly}
                  onOpenLead={
                    lead
                      ? () => {
                          setOpened(false);
                          onOpenCompany(lead.code, lead.year);
                        }
                      : undefined
                  }
                />
              );
            })}
          </Stack>
        ) : (
          <Text c="dimmed">Δεν υπάρχουν εκκρεμείς υπενθυμίσεις.</Text>
        )}
      </Modal>
    </>
  );
}

function ReminderCard({
  reminder,
  today,
  lead,
  readOnly,
  onOpenLead,
}: {
  reminder: FollowUp;
  today: string;
  lead: Lead | undefined;
  readOnly: boolean;
  onOpenLead?: () => void;
}) {
  const [date, setDate] = useState<string>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  async function save(nextDate?: string) {
    if (pending || readOnly) return;
    if (nextDate !== undefined && (!nextDate || nextDate < followUpToday())) {
      setError('Επίλεξε ημερομηνία από σήμερα και μετά.');
      return;
    }
    setPending(true);
    setError('');
    try {
      const { data, error } = await supabase
        .from('follow_up_reminders')
        .update(nextDate === undefined ? { completed_at: new Date().toISOString() } : { due_on: nextDate })
        .eq('id', reminder.id)
        .eq('due_on', reminder.due_on)
        .is('completed_at', null)
        .select('id')
        .maybeSingle();
      if (error) throw error;
      refreshFollowUps();
      setDate(undefined);
      if (!data) setError('Η υπενθύμιση έχει ήδη αλλάξει από άλλον χρήστη.');
    } catch {
      setError('Η αλλαγή δεν αποθηκεύτηκε. Δοκίμασε ξανά.');
    } finally {
      setPending(false);
    }
  }

  return (
    <Paper withBorder p="sm">
      <Stack gap="xs">
        <Group justify="space-between">
          <Text fw={600}>{lead ? `${lead.companyName} · ${lead.year}` : 'Υπενθύμιση lead'}</Text>
          <Badge color={reminder.due_on < today ? 'red' : reminder.due_on === today ? 'orange' : 'gray'}>
            {reminder.due_on === today ? 'Σήμερα' : formatDay(dayFromISO(reminder.due_on))}
          </Badge>
        </Group>
        <Text size="sm" style={{ overflowWrap: 'anywhere' }}>
          {reminder.note}
        </Text>
        <Group gap="xs">
          {onOpenLead && (
            <Button variant="light" size="compact-sm" onClick={onOpenLead}>
              Άνοιγμα lead
            </Button>
          )}
          {!readOnly && date === undefined && (
            <>
              <Button variant="default" size="compact-sm" disabled={pending} onClick={() => setDate(reminder.due_on)}>
                Αλλαγή ημερομηνίας
              </Button>
              <Button variant="default" size="compact-sm" disabled={pending} onClick={() => void save()}>
                Ολοκληρώθηκε
              </Button>
            </>
          )}
        </Group>
        {!readOnly && date !== undefined && (
          <Group
            component="form"
            gap="xs"
            align="end"
            onSubmit={(event) => {
              event.preventDefault();
              void save(date);
            }}
          >
            <TextInput
              label="Νέα ημερομηνία"
              type="date"
              min={today}
              value={date}
              onChange={(event) => setDate(event.currentTarget.value)}
              required
              disabled={pending}
            />
            <Button type="submit" size="compact-sm" loading={pending}>
              Αποθήκευση
            </Button>
            <Button
              type="button"
              variant="subtle"
              size="compact-sm"
              disabled={pending}
              onClick={() => setDate(undefined)}
            >
              Άκυρο
            </Button>
          </Group>
        )}
        {error && (
          <Alert color="red" role="alert">
            {error}
          </Alert>
        )}
      </Stack>
    </Paper>
  );
}
