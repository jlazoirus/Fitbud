import NetInfo, { useNetInfo } from '@react-native-community/netinfo';

// Solo el estado de la red del teléfono: sin la consulta periódica a un servidor externo.
NetInfo.configure({ reachabilityShouldRun: () => false });

export const useIsOffline = () => useNetInfo().isConnected === false;

/** Avisa al recuperar la conexión, no en cada cambio de red. */
export function onReconnect(listener: () => void): () => void {
  let offline = false;
  return NetInfo.addEventListener(({ isConnected }) => {
    if (isConnected === false) offline = true;
    else if (isConnected && offline) {
      offline = false;
      listener();
    }
  });
}
