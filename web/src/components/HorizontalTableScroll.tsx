import { ScrollArea, Table } from '@mantine/core';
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
  const barRef = useRef<HTMLDivElement>(null);
  const barViewportRef = useRef<HTMLDivElement>(null);
  const spacerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const viewport = viewportRef.current;
    const bar = barRef.current;
    const barViewport = barViewportRef.current;
    const spacer = spacerRef.current;
    if (!viewport || !bar || !barViewport || !spacer) return;

    const syncBar = () => {
      barViewport.scrollLeft = viewport.scrollLeft;
    };
    const syncTable = () => {
      viewport.scrollLeft = barViewport.scrollLeft;
    };
    const syncSize = () => {
      const overflow = viewport.scrollWidth - viewport.clientWidth;
      spacer.style.width = `calc(100% + ${overflow}px)`;
      bar.toggleAttribute('data-overflow', overflow > 0);
      syncBar();
    };

    const observer = new ResizeObserver(syncSize);
    observer.observe(viewport);
    const table = viewport.querySelector('table');
    if (table) observer.observe(table);
    viewport.addEventListener('scroll', syncBar, { passive: true });
    barViewport.addEventListener('scroll', syncTable, { passive: true });
    syncSize();
    return () => {
      observer.disconnect();
      viewport.removeEventListener('scroll', syncBar);
      barViewport.removeEventListener('scroll', syncTable);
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
      <ScrollArea
        ref={barRef}
        viewportRef={barViewportRef}
        viewportProps={{
          'aria-label': `Οριζόντια κύλιση – ${label}`,
          role: 'region',
          tabIndex: 0,
          onKeyDown: (event) => {
            const barViewport = event.currentTarget;
            if (event.key === 'Home' || event.key === 'End') {
              event.preventDefault();
              barViewport.scrollLeft = event.key === 'Home' ? 0 : barViewport.scrollWidth;
            }
          },
        }}
        className={classes.bar}
        classNames={{ scrollbar: classes.track, thumb: classes.thumb }}
        type="always"
        scrollbars="x"
        scrollbarSize={14}
      >
        <div ref={spacerRef} className={classes.spacer} aria-hidden="true" />
      </ScrollArea>
    </div>
  );
}
