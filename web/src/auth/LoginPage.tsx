import { useState, type FormEvent } from 'react';
import { Alert, Button, Group, Paper, PasswordInput, Stack, Text, TextInput, Title } from '@mantine/core';
import { supabase } from '../data/supabase';
import header from '../components/AppLayout.module.css';
import classes from './LoginPage.module.css';

export function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    const { error: err } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (err) setError(/invalid/i.test(err.message) ? 'Λάθος email ή κωδικός.' : err.message);
  }

  return (
    <>
      <header className={header.header}>
        <div className={header.bar}>
          <Title order={1} className={header.brand}>
            Leads CRM
          </Title>
        </div>
      </header>
      <main className={classes.welcome}>
        <Title order={2} className={classes.title}>
          Σύνδεση
        </Title>
        <Text c="dimmed">Μπείτε με το email και τον κωδικό που σας έδωσε ο διαχειριστής.</Text>
        <Paper component="form" onSubmit={submit} withBorder className={classes.form} noValidate>
          <Stack>
            <TextInput
              label="Email"
              type="email"
              autoComplete="username"
              required
              value={email}
              onChange={(e) => setEmail(e.currentTarget.value)}
            />
            <PasswordInput
              label="Κωδικός"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.currentTarget.value)}
            />
            {error && (
              <Alert color="red" role="alert">
                {error}
              </Alert>
            )}
            <Group>
              <Button type="submit" loading={busy}>
                Σύνδεση
              </Button>
            </Group>
          </Stack>
        </Paper>
      </main>
    </>
  );
}
