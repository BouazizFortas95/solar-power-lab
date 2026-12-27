import type { Device } from './types';

/**
 * The energy saver of the controller. If the player switches it on, it asks here before a device may run, and holds
 * the device back if the answer is no. `charge` is the charge of the battery from 0 to 1, `sun` what the panels could
 * give at this moment, in watts. Without the saver every device runs until the controller cuts all of them off at once.
 */
export function mayRun(kind: Device, charge: number, sun: number): boolean {
  // TODO(human): decide which devices give way first, and when. This is a simple start: comfort waits, the rest runs on.
  if (kind === 'heater' || kind === 'fan') return charge > 0.7 || sun > 150;
  return true;
}
