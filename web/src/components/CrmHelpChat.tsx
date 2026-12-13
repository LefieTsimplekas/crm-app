import { ActionIcon, Button, CloseButton, Group, Paper, Portal, Stack, Text, TextInput } from '@mantine/core';
import { IconMessageCircleQuestion, IconSend } from '@tabler/icons-react';
import { useEffect, useRef, useState } from 'react';
import { findHelpQuestions, helpQuestions, type HelpQuestion } from '../domain/helpQuestions';
import classes from './CrmHelpChat.module.css';

type Exchange = { id: number; question: string; answer: string };

export function CrmHelpChat({ readOnly }: { readOnly: boolean }) {
  const [opened, setOpened] = useState(false);
  const [query, setQuery] = useState('');
  const [exchanges, setExchanges] = useState<Exchange[]>([]);
  const [showQuestions, setShowQuestions] = useState(true);
  const launcher = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const viewport = useRef<HTMLDivElement>(null);

  const search = query.trim();
  const matches = search ? findHelpQuestions(search) : [];
  const suggestions = search ? matches : showQuestions ? helpQuestions : [];

  useEffect(() => {
    if (opened) input.current?.focus();
  }, [opened]);

  useEffect(() => {
    const panel = viewport.current;
    if (panel) panel.scrollTop = showQuestions || search ? 0 : panel.scrollHeight;
  }, [opened, exchanges, search, showQuestions]);

  function close() {
    setOpened(false);
    launcher.current?.focus();
  }

  function reply(question: string, match?: HelpQuestion) {
    setExchanges((previous) => [
      ...previous,
      {
        id: previous.length + 1,
        question,
        answer:
          match?.answer ??
          'Δεν βρήκα απάντηση για αυτή τη διατύπωση. Δοκίμασε λέξεις όπως «κράτηση», «προσφορά» ή «Excel».',
      },
    ]);
    setQuery('');
    setShowQuestions(false);
    input.current?.focus();
  }

  return (
    <Portal>
      <div className={classes.dock}>
        {opened && (
          <Paper
            component="section"
            id="crm-help-chat"
            aria-labelledby="crm-help-chat-title"
            role="dialog"
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                event.stopPropagation();
                close();
              }
            }}
            className={classes.panel}
            withBorder
            shadow="md"
          >
            <Group justify="space-between" wrap="nowrap" className={classes.header}>
              <Text id="crm-help-chat-title" fw={700}>
                Βοήθεια CRM
              </Text>
              <CloseButton onClick={close} aria-label="Κλείσιμο βοήθειας CRM" />
            </Group>
            {readOnly && (
              <Text size="xs" c="dimmed" px="sm" pt="xs">
                Με τον ρόλο «Μόνο ανάγνωση» μπορείς να ανοίγεις τις καρτέλες που έχουν οριστεί για τον λογαριασμό σου. Η
                καταχώριση και η επεξεργασία απαιτούν αντίστοιχα δικαιώματα.
              </Text>
            )}
            <Stack gap="xs" className={classes.composer}>
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  if (search && matches.length <= 1) reply(search, matches[0]);
                }}
              >
                <Group gap="xs" wrap="nowrap">
                  <TextInput
                    ref={input}
                    aria-label="Ερώτηση για τη χρήση του CRM"
                    placeholder="Γράψε την ερώτησή σου…"
                    value={query}
                    maxLength={200}
                    onChange={(event) => setQuery(event.currentTarget.value)}
                    flex={1}
                    miw={0}
                  />
                  <ActionIcon
                    type="submit"
                    size="input-sm"
                    disabled={!search || matches.length > 1}
                    aria-label="Αποστολή ερώτησης"
                  >
                    <IconSend size={17} aria-hidden />
                  </ActionIcon>
                </Group>
              </form>
              {(search || !showQuestions) && (
                <Button
                  variant="subtle"
                  size="compact-sm"
                  className={classes.allQuestions}
                  onClick={() => {
                    setQuery('');
                    setShowQuestions(true);
                    input.current?.focus();
                  }}
                >
                  Όλες οι ερωτήσεις
                </Button>
              )}
            </Stack>
            <div ref={viewport} className={classes.content}>
              {(search || showQuestions) && (
                <Stack gap="xs" mb={exchanges.length ? 'sm' : undefined}>
                  <Text size="xs" fw={600} c="dimmed" role="status">
                    {search ? `Σχετικές ερωτήσεις (${suggestions.length})` : 'Διαθέσιμες ερωτήσεις'}
                  </Text>
                  {search && !suggestions.length && (
                    <Text size="sm" c="dimmed">
                      Δοκίμασε μια πιο σύντομη διατύπωση.
                    </Text>
                  )}
                  {suggestions.map((entry) => (
                    <Button
                      key={entry.id}
                      variant="default"
                      size="sm"
                      className={classes.suggestion}
                      classNames={{ label: classes.suggestionLabel }}
                      onClick={() => reply(search || entry.question, entry)}
                    >
                      {entry.question}
                    </Button>
                  ))}
                </Stack>
              )}
              <Stack role="log" aria-label="Συνομιλία βοήθειας CRM" gap="sm">
                {exchanges.map(({ id, question, answer }) => (
                  <Stack key={id} gap="xs">
                    <Text size="sm" className={classes.question}>
                      {question}
                    </Text>
                    <Text size="sm" className={classes.answer}>
                      {answer}
                    </Text>
                  </Stack>
                ))}
              </Stack>
            </div>
          </Paper>
        )}
        <Button
          ref={launcher}
          leftSection={<IconMessageCircleQuestion size={20} aria-hidden />}
          onClick={() => (opened ? close() : setOpened(true))}
          aria-expanded={opened}
          aria-controls={opened ? 'crm-help-chat' : undefined}
          className={classes.launcher}
        >
          Βοήθεια CRM
        </Button>
      </div>
    </Portal>
  );
}
