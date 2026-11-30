import { Table } from '@mantine/core';
import { useEffect, useRef, type ReactNode } from 'react';
import classes from './HorizontalTableScroll.module.css';

type Props = {
  label: string;
  className?: string;
  minWidth?: number;
  children: ReactNode;
};

export function HorizontalTableScroll({ label, className, minWidth, children }: Props) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const controlRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const viewport = viewportRef.current;
    const control = controlRef.current;
    if (!viewport || !control) return;

    const syncPosition = () => {
      control.value = String(viewport.scrollLeft);
    };
    const syncSize = () => {
      const max = viewport.scrollWidth - viewport.clientWidth;
      control.max = String(max);
      control.hidden = max < 1;
      syncPosition();
    };

    const observer = new ResizeObserver(syncSize);
    observer.observe(viewport);
    const table = viewport.querySelector('table');
    if (table) observer.observe(table);
    viewport.addEventListener('scroll', syncPosition, { passive: true });
    syncSize();
    return () => {
      observer.disconnect();
      viewport.removeEventListener('scroll', syncPosition);
    };
  }, [minWidth]);

  return (
    <div className={classes.frame}>
      {minWidth === undefined ? (
        <div ref={viewportRef} className={className}>
          {children}
        </div>
      ) : (
        <Table.ScrollContainer minWidth={minWidth} className={className} scrollAreaProps={{ viewportRef }}>
          {children}
        </Table.ScrollContainer>
      )}
      <input
        ref={controlRef}
        type="range"
        min={0}
        step={1}
        defaultValue={0}
        hidden
        aria-label={`Οριζόντια κύλιση – ${label}`}
        className={classes.bar}
        onInput={(event) => {
          const viewport = viewportRef.current;
          if (viewport) viewport.scrollLeft = event.currentTarget.valueAsNumber;
        }}
      />
    </div>
  );
}
