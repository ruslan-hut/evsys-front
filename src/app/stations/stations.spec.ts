import { Chargepoint } from '../models/chargepoint';
import { groupByLocation } from '../components/chargepoint-list/chargepoint-list.component';
import { connectorStatus } from './connector-status';
import { sessionSeconds } from './station-sessions';

const cp = (id: string, location_id?: string) => ({ charge_point_id: id, title: id, location_id }) as Chargepoint;

describe('groupByLocation', () => {
  it('groups by location name, keeps order inside, unassigned last', () => {
    const names: Record<string, string> = { ELP: 'El Pedernoso', AAA: 'Albacete' };
    const groups = groupByLocation([cp('3', 'ELP'), cp('1'), cp('2', 'AAA'), cp('4', 'ELP')], id => names[id]);
    expect(groups.map(g => [g.id, g.items.map(i => i.charge_point_id)])).toEqual([
      ['AAA', ['2']],
      ['ELP', ['3', '4']],
      ['', ['1']],
    ]);
  });
});

describe('connectorStatus', () => {
  it.each([
    ['Available', 'ok'],
    ['Charging', 'active'],
    ['SuspendedEV', 'warning'],
    ['Faulted', 'fault'],
    ['Unavailable', 'offline'],
    [undefined, 'offline'],
  ])('maps %s to %s', (status, badge) => {
    expect(connectorStatus(status)).toBe(badge);
  });
});

describe('sessionSeconds', () => {
  it('measures a finished session', () => {
    expect(sessionSeconds({ time_start: '2026-12-09T10:00:00Z', time_stop: '2026-12-09T11:30:00Z' })).toBe(5400);
  });

  it('measures a running one up to now', () => {
    expect(sessionSeconds({ time_start: '2026-12-09T10:00:00Z' }, Date.parse('2026-12-09T10:01:00Z'))).toBe(60);
  });

  it('has nothing without a start', () => {
    expect(sessionSeconds({})).toBeNull();
  });
});
