import { hallKey } from './stands';

export function floorPlanForHall(hall: string, choices: { value: string; label: string; fileName?: string }[]): string {
  const preferred = hallKey(hall);
  if (!preferred) return '';

  const matches = choices.filter(({ label, fileName }) => {
    const halls = new Set(
      [label, fileName?.replace(/\.pdf$/i, '') ?? ''].flatMap((name) => {
        if (hallKey(name) === preferred) return [preferred];
        return Array.from(
          name.matchAll(/(?<![\p{L}\d])(?:hall|περίπτερο|περιπτερο)[\s_-]*(\d+)(?![\d\p{L}])/giu),
          (match) => match[1],
        );
      }),
    );
    return halls.size === 1 && halls.has(preferred);
  });
  return matches.length === 1 ? matches[0].value : '';
}
