import { ActionIcon, Button, Checkbox, Group, Popover, Stack, Text, TextInput } from '@mantine/core';
import { IconFilter } from '@tabler/icons-react';
import { useState } from 'react';
import { fold } from '../domain/text';
import classes from './DataTable.module.css';

const byLabel = new Intl.Collator('el', { numeric: true, sensitivity: 'base' });
const pageSize = 80;

function FilterChoices({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: string[];
  value: string[];
  onChange: (value: string[]) => void;
}) {
  const [search, setSearch] = useState('');
  const [limit, setLimit] = useState(pageSize);
  const query = fold(search);
  const selected = new Set(value);
  const matches = [...new Set([...options, ...value])]
    .filter((option) => fold(option || '(Κενό)').includes(query))
    .sort((a, b) => Number(!a) - Number(!b) || byLabel.compare(a, b));
  return (
    <Stack gap="xs">
      <Group justify="space-between">
        <Text fw={600} size="sm">
          {label}
        </Text>
        <Button variant="subtle" size="compact-xs" disabled={!value.length} onClick={() => onChange([])}>
          Καθαρισμός
        </Button>
      </Group>
      <TextInput
        aria-label={`Αναζήτηση τιμών για ${label}`}
        placeholder="Αναζήτηση τιμών…"
        data-autofocus
        value={search}
        onChange={(event) => {
          setSearch(event.currentTarget.value);
          setLimit(pageSize);
        }}
      />
      <div className={classes.filterValues}>
        {matches.slice(0, limit).map((option) => (
          <Checkbox
            key={option}
            size="xs"
            label={option || '(Κενό)'}
            checked={selected.has(option)}
            onChange={(event) =>
              onChange(event.currentTarget.checked ? [...value, option] : value.filter((item) => item !== option))
            }
          />
        ))}
        {!matches.length && (
          <Text size="sm" c="dimmed" role="status">
            Δεν βρέθηκαν τιμές.
          </Text>
        )}
        {matches.length > limit && (
          <Button variant="default" size="compact-xs" onClick={() => setLimit(limit + pageSize)}>
            Περισσότερες τιμές
          </Button>
        )}
      </div>
    </Stack>
  );
}

export function ColumnFilter({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: () => string[];
  value: string[];
  onChange: (value: string[]) => void;
}) {
  const [opened, setOpened] = useState(false);
  return (
    <Popover opened={opened} onChange={setOpened} position="bottom-end" trapFocus returnFocus withinPortal shadow="md">
      <Popover.Target>
        <ActionIcon
          variant={value.length ? 'filled' : 'subtle'}
          color={value.length ? undefined : 'gray'}
          size={24}
          className={classes.filterIcon}
          aria-label={`Φίλτρο στήλης ${label}`}
          title={`Φίλτρο στήλης ${label}`}
          aria-description={value.length ? `Ενεργό φίλτρο · ${value.length} επιλογές` : undefined}
          onClick={() => setOpened(!opened)}
        >
          <IconFilter size={14} aria-hidden />
          {value.length > 0 && <span className={classes.filterMark} aria-hidden />}
        </ActionIcon>
      </Popover.Target>
      <Popover.Dropdown className={classes.filterDropdown}>
        {opened && <FilterChoices label={label} options={options()} value={value} onChange={onChange} />}
      </Popover.Dropdown>
    </Popover>
  );
}
