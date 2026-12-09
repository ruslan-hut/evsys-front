import { csvCell, isFaultText, logDay, logTime } from './log-time';
import { levelStatus } from './server-log/server-log';

describe('logTime', () => {
  it.each([
    ['2026-12-09 13:29:51', '2026-12-09T13:29:51'],
    ['08-12-2026 22:25:11', '2026-12-08T22:25:11'],
    ['2026-12-09T13:29:51Z', '2026-12-09T13:29:51Z'],
    ['', ''],
  ])('reads %s as %s', (raw, iso) => {
    expect(logTime(raw)).toBe(iso);
  });

  it('gives the day of either format', () => {
    expect(logDay('08-12-2026 22:25:11')).toBe('2026-12-08');
    expect(logDay('2026-12-09 13:29:51')).toBe('2026-12-09');
  });
});

describe('isFaultText', () => {
  it('flags errors and faults, case aside', () => {
    expect(isFaultText('connector #1: Faulted')).toBe(true);
    expect(isFaultText('ERROR reading meter')).toBe(true);
    expect(isFaultText('connector #1: Available')).toBe(false);
    expect(isFaultText(undefined)).toBe(false);
  });
});

describe('csvCell', () => {
  it('quotes only when needed', () => {
    expect(csvCell('plain')).toBe('plain');
    expect(csvCell('a,b')).toBe('"a,b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell(null)).toBe('');
  });
});

describe('levelStatus', () => {
  it('reads the level marks', () => {
    expect(levelStatus('!').status).toBe('fault');
    expect(levelStatus('?').status).toBe('warning');
    expect(levelStatus('').status).toBe('offline');
  });
});
