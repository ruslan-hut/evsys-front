import { periodStart } from './overview.component';

describe('periodStart', () => {
  const now = new Date(2026, 11, 4, 15, 42, 10);

  it('starts today at local midnight', () => {
    expect(periodStart('today', now)).toEqual(new Date(2026, 11, 4, 0, 0, 0, 0));
  });

  it('covers 7 calendar days including today', () => {
    expect(periodStart('week', now)).toEqual(new Date(2026, 10, 28, 0, 0, 0, 0));
  });

  it('covers 30 calendar days including today', () => {
    expect(periodStart('month', now)).toEqual(new Date(2026, 10, 5, 0, 0, 0, 0));
  });
});
