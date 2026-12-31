// NAT-24 — señales del teléfono: conexión y primer plano.
import NetInfo from '@react-native-community/netinfo';
import { AppState } from 'react-native';

// Solo el estado de la red del teléfono: sin la consulta periódica a un servidor externo.
NetInfo.configure({ reachabilityShouldRun: () => false });

let connected = true;
const wakeListeners = new Set<() => void>();
const wake = () => {
  for (const listener of [...wakeListeners]) listener();
};

NetInfo.addEventListener(({ isConnected }) => {
  const next = isConnected !== false;
  const recovered = next && !connected;
  connected = next;
  if (recovered) wake();
});
AppState.addEventListener('change', (state) => {
  if (state === 'active') wake();
});

export const isOnline = () => connected;

export function onWake(listener: () => void): () => void {
  wakeListeners.add(listener);
  return () => void wakeListeners.delete(listener);
}
