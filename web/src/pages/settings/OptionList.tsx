import { ActionIcon, Button, Paper, Text, TextInput, Title } from '@mantine/core';
import { IconArrowDown, IconArrowUp, IconPencil, IconX } from '@tabler/icons-react';
import { useState, type SubmitEvent } from 'react';
import { canMoveList, canRemoveOption, editListOption, type ListOption } from '../../data/listOptions';
import { store } from '../../data/store';
import { supabase } from '../../data/supabase';
import { norm } from '../../domain/text';
import classes from './OptionList.module.css';
import { OptionChangeDialog } from './OptionChangeDialog';

export function OptionList({ label, values, addOnly = false }: { label: string; values: string[]; addOnly?: boolean }) {
  const [input, setInput] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [editing, setEditing] = useState<{ mode: 'rename' | 'remove'; option: ListOption } | null>(null);

  async function add(event: SubmitEvent) {
    event.preventDefault();
    if (pending) return;
    setError('');
    setStatus('');
    const value = input.trim().replace(/\s+/g, ' ');
    if (!value) return setError('Συμπληρώστε μια τιμή.');
    const existing = store.getSnapshot().data.lists[label] ?? [];
    if (existing.some((item) => norm(item) === norm(value))) return setError('Η τιμή υπάρχει ήδη στη λίστα.');
    const position = Array.from({ length: 25 }, (_, index) => index).find((index) => !existing[index]?.trim());
    if (position === undefined) return setError('Η λίστα έχει συμπληρώσει τις 25 διαθέσιμες θέσεις.');

    setPending(true);
    try {
      const row = { list_name: label, position, value };
      const { error } = await supabase.from('lists').insert(row);
      if (error?.code === '23505') {
        await store.load();
        setError('Η θέση χρησιμοποιήθηκε ήδη. Ελέγξτε τη λίστα και δοκιμάστε ξανά.');
        return;
      }
      if (error) {
        setError(error.message);
        return;
      }
      store.apply('lists', 'upsert', row);
      setInput('');
      setStatus('Η τιμή προστέθηκε.');
    } catch {
      setError('Η προσθήκη δεν ολοκληρώθηκε. Δοκιμάστε ξανά.');
    } finally {
      setPending(false);
    }
  }

  async function move(option: ListOption, direction: 'up' | 'down') {
    if (pending) return;
    setError('');
    setStatus('');
    setPending(true);
    try {
      await editListOption(label, option, direction);
      setStatus('Η σειρά ενημερώθηκε.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Η αλλαγή σειράς δεν ολοκληρώθηκε.');
    } finally {
      setPending(false);
    }
  }

  const items = values.flatMap((value, position) => (value.trim() ? [{ value, position }] : []));
  return (
    <Paper component="section" withBorder className={classes.card}>
      <Title order={3} className={classes.title}>
        {addOnly ? 'Νέος χειριστής' : label}
      </Title>
      {!addOnly &&
        (items.length ? (
          <ol className={classes.list}>
            {items.map((option, index) => (
              <li key={option.position}>
                {option.value}
                <span className={classes.actions} role="group" aria-label={`Ενέργειες για «${option.value}»`}>
                  {canMoveList(label) && (
                    <>
                      <ActionIcon
                        variant="default"
                        size={24}
                        disabled={pending || index === 0}
                        aria-label={`Πάνω: ${option.value}`}
                        title="Πάνω"
                        onClick={() => void move(option, 'up')}
                      >
                        <IconArrowUp size={14} />
                      </ActionIcon>
                      <ActionIcon
                        variant="default"
                        size={24}
                        disabled={pending || index === items.length - 1}
                        aria-label={`Κάτω: ${option.value}`}
                        title="Κάτω"
                        onClick={() => void move(option, 'down')}
                      >
                        <IconArrowDown size={14} />
                      </ActionIcon>
                    </>
                  )}
                  <ActionIcon
                    variant="default"
                    size={24}
                    disabled={pending}
                    aria-label={`Μετονομασία: ${option.value}`}
                    title="Μετονομασία"
                    onClick={() => {
                      setStatus('');
                      setError('');
                      setEditing({ mode: 'rename', option });
                    }}
                  >
                    <IconPencil size={14} />
                  </ActionIcon>
                  {canRemoveOption(label, option.position) && (
                    <ActionIcon
                      variant="default"
                      size={24}
                      disabled={pending}
                      aria-label={`Αφαίρεση: ${option.value}`}
                      title="Αφαίρεση"
                      onClick={() => {
                        setStatus('');
                        setError('');
                        setEditing({ mode: 'remove', option });
                      }}
                    >
                      <IconX size={14} />
                    </ActionIcon>
                  )}
                </span>
              </li>
            ))}
          </ol>
        ) : (
          <Text size="sm" c="dimmed">
            Καμία τιμή.
          </Text>
        ))}
      <form className={classes.form} onSubmit={(event) => void add(event)}>
        <TextInput
          aria-label={addOnly ? 'Ονοματεπώνυμο χειριστή' : `Νέα τιμή για «${label}»`}
          placeholder={addOnly ? 'Ονοματεπώνυμο' : 'νέα τιμή'}
          value={input}
          onChange={(event) => setInput(event.currentTarget.value)}
          required
          disabled={pending}
        />
        <Button type="submit" variant={addOnly ? 'filled' : 'default'} size="compact-sm" loading={pending}>
          {addOnly ? 'Προσθήκη χειριστή' : 'Προσθήκη'}
        </Button>
      </form>
      {error && (
        <Text size="sm" c="red" role="alert">
          {error}
        </Text>
      )}
      {status && (
        <Text size="sm" c="green" role="status">
          {status}
        </Text>
      )}
      {editing && (
        <OptionChangeDialog
          list={label}
          option={editing.option}
          mode={editing.mode}
          onClose={() => setEditing(null)}
          onSaved={(message) => {
            setEditing(null);
            setStatus(message);
          }}
        />
      )}
    </Paper>
  );
}
