export type NetworkSnapshot = {
  isConnected?: boolean | null;
  isInternetReachable?: boolean | null;
  type?: string | null;
};

/**
 * True when the phone can reach the network.
 * When the platform reports `isInternetReachable`, that wins.
 * A blank reading is treated as online so a failed check does not
 * trap every visit. A connection type of NONE is offline.
 */
export function isDeviceOnline(state: NetworkSnapshot): boolean {
  if (typeof state.isInternetReachable === 'boolean') return state.isInternetReachable;
  if (typeof state.isConnected === 'boolean') return state.isConnected;
  return state.type !== 'NONE';
}
