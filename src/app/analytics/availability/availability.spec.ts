import { joinAvailability, longDuration, uptimeStatus } from './availability';

describe('joinAvailability', () => {
  it('joins the state now with the uptime by station id, sorted', () => {
    const rows = joinAvailability(
      [{ charge_point_id: 'B', state: 'ONLINE', since: '2026-12-09T10:00:00Z', duration_seconds: 60, last_event_text: 'boot' }],
      [
        { charge_point_id: 'B', online_seconds: 90, offline_seconds: 10, online_minutes: 1.5, offline_minutes: 0.2, uptime_percent: 90, final_state: 'ONLINE' },
        { charge_point_id: 'A', online_seconds: 0, offline_seconds: 100, online_minutes: 0, offline_minutes: 1.7, uptime_percent: 0, final_state: 'OFFLINE' },
      ],
    );
    expect(rows.map(r => r.id)).toEqual(['A', 'B']);
    expect(rows[0]).toMatchObject({ online: null, uptime: 0, offlineSeconds: 100 });
    expect(rows[1]).toMatchObject({ online: true, durationSeconds: 60, lastEvent: 'boot', uptime: 90 });
  });

  it('keeps a station only the status report knows', () => {
    const rows = joinAvailability([{ charge_point_id: 'C', state: 'OFFLINE', since: '', duration_seconds: 5, last_event_text: '' }], []);
    expect(rows).toEqual([
      { id: 'C', online: false, since: null, durationSeconds: 5, lastEvent: '', onlineSeconds: null, offlineSeconds: null, uptime: null },
    ]);
  });
});

describe('uptimeStatus', () => {
  it.each([
    [99.9, 'ok'],
    [95, 'ok'],
    [94.9, 'warning'],
    [80, 'warning'],
    [79.9, 'fault'],
    [null, 'offline'],
  ])('grades %s as %s', (percent, status) => {
    expect(uptimeStatus(percent as number | null)).toBe(status);
  });
});

describe('longDuration', () => {
  it.each([
    [45, '45s'],
    [720, '12m'],
    [3600, '1h'],
    [18420, '5h 7m'],
    [86400, '1d'],
    [2_570_400, '29d 18h'],
    [null, '—'],
  ])('reads %s seconds as %s', (seconds, text) => {
    expect(longDuration(seconds as number | null)).toBe(text);
  });
});
