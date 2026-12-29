// NAT-25 — navegación de la app, conectada a la sesión real.
import { session, userData } from '../data/session';
import { markerStore } from '../data/session/platform-storage';
import { AccessController } from './access';

export const access = new AccessController({
  getClient: () => session.getClient(),
  markers: markerStore,
});
userData.register({ purge: () => access.forget() });

export { session };
export { AppShell } from './AppShell';
export { ErrorScreen } from './ErrorScreen';
