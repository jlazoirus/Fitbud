// NAT-25 — un solo lugar decide qué ve la persona según su sesión y su cuenta.
import { createContext, useContext } from 'react';
import type { SessionState } from '../data/session/controller';
import type { AccessState, TrainingSafety } from './access';

export type Destination =
  | 'loading'
  | 'welcome'
  /** Grupo `(auth)`: también contraseña pendiente, cuenta desactivada y cierre de sesión. */
  | 'auth'
  | 'unavailable'
  | 'onboarding'
  | 'consent'
  | 'app';

export function resolveDestination(session: SessionState, access: AccessState): Destination {
  if (session.status === 'loading') return 'loading';
  if (session.status === 'signed_out') return session.notice ? 'auth' : 'welcome';
  if (session.status !== 'signed_in') return 'auth';
  return access.status === 'ready' ? access.access.stage : access.status;
}

export interface Entry {
  destination: Destination;
  training: TrainingSafety;
  /** Nombre o, si falta, correo: solo para la inicial de la barra superior. */
  displayName: string;
  retry(): Promise<void>;
  signOut(): Promise<void>;
}

const idle = async () => undefined;

/** Sin proveedor equivale a no haber iniciado sesión: nunca abre nada privado. */
export const EntryContext = createContext<Entry>({
  destination: 'welcome',
  training: 'unknown',
  displayName: '',
  retry: idle,
  signOut: idle,
});

export const useEntry = () => useContext(EntryContext);
