import { compareYears, totals } from './consumption';
import { MonthStats } from '../../models/month-stats';

const m = (year: number, month: number, total: number, count = 1): MonthStats => ({ year, month, total, count, average: total / count });

describe('totals', () => {
  it('averages per session, not per row', () => {
    expect(totals([m(2026, 1, 3000, 1), m(2026, 2, 1000, 3)])).toEqual({ energyWh: 4000, sessions: 4, averageWh: 1000, count: 2 });
  });

  it('is zero for no rows', () => {
    expect(totals([])).toEqual({ energyWh: 0, sessions: 0, averageWh: 0, count: 0 });
  });
});

describe('compareYears', () => {
  const label = (s: MonthStats) => `${s.month}/${s.year}`;

  it('plots the previous year at the month it is compared with, skipping gaps', () => {
    const r = compareYears([m(2026, 1, 2000), m(2026, 2, 3000)], [m(2025, 1, 1000)], label);
    expect(r.points).toEqual([{ name: '1/2026', value: 1, extra: { label: '1/2025' } }]);
    // Only January lines up: 2000 against 1000.
    expect(r.delta).toBe(1);
  });

  it('has no delta when nothing lines up', () => {
    expect(compareYears([m(2026, 1, 2000)], [], label).delta).toBeNull();
  });
});
