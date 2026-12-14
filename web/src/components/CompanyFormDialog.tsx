import { Button, Group, Modal, Stack } from '@mantine/core';
import type { ReactNode, SubmitEventHandler } from 'react';
import classes from './CompanyFormDialog.module.css';

export function CompanyFormDialog({
  title,
  submitLabel,
  pending,
  submitDisabled = false,
  danger = false,
  wide = false,
  suspended = false,
  onClose,
  onSubmit,
  children,
}: {
  title: string;
  submitLabel: string;
  pending: boolean;
  submitDisabled?: boolean;
  danger?: boolean;
  wide?: boolean;
  suspended?: boolean;
  onClose: () => void;
  onSubmit: SubmitEventHandler<HTMLFormElement>;
  children: ReactNode;
}) {
  return (
    <Modal
      opened
      onClose={() => {
        if (!pending && !suspended) onClose();
      }}
      title={title}
      size={wide ? 1180 : 720}
      zIndex={300}
      radius="lg"
      overlayProps={{ color: '#051410', backgroundOpacity: 0.5 }}
      closeOnClickOutside={false}
      trapFocus={!suspended}
      closeOnEscape={!pending && !suspended}
      closeButtonProps={{ 'aria-label': 'Κλείσιμο φόρμας', disabled: pending || suspended }}
      classNames={{
        inner: classes.inner,
        content: classes.content,
        header: classes.header,
        title: classes.title,
        body: classes.body,
        close: classes.close,
      }}
    >
      <form onSubmit={onSubmit}>
        <Stack gap="xs" className={classes.fields}>
          {children}
        </Stack>
        <Group justify="flex-end" gap="xs" className={classes.footer}>
          <Button
            type="button"
            variant="default"
            onClick={onClose}
            disabled={pending || suspended}
            data-autofocus={danger || undefined}
          >
            Άκυρο
          </Button>
          <Button
            type="submit"
            loading={pending}
            disabled={submitDisabled || suspended}
            color={danger ? 'red' : undefined}
          >
            {submitLabel}
          </Button>
        </Group>
      </form>
    </Modal>
  );
}
