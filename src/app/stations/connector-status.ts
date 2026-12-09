import { BadgeStatus } from '../kit/badge';

/** connectorStatus puts an OCPP connector status on the one status palette. */
export function connectorStatus(status: string | null | undefined): BadgeStatus {
  switch ((status ?? '').toLowerCase()) {
    case 'available':
      return 'ok';
    case 'charging':
      return 'active';
    case 'preparing':
    case 'suspendedev':
    case 'suspendedevse':
    case 'finishing':
    case 'reserved':
    case 'occupied':
      return 'warning';
    case 'faulted':
      return 'fault';
    default:
      return 'offline';
  }
}
