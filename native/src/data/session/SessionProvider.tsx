import * as Linking from 'expo-linking';
import { createContext, useContext, useEffect, useSyncExternalStore, type ReactNode } from 'react';
import { AppState } from 'react-native';
import type { SessionController, SessionState } from './controller';

interface SessionValue {
  state: SessionState;
  session: SessionController;
}

const SessionContext = createContext<SessionValue | null>(null);

/**
 * Arranca la sesión y la conecta con el primer plano y los enlaces de correo. NAT-25 lo
 * sube a `app/_layout.tsx`; el controlador es único, así que moverlo no cambia nada más.
 */
export function SessionProvider({
  session,
  children,
}: {
  session: SessionController;
  children: ReactNode;
}) {
  const state = useSyncExternalStore(session.subscribe, session.getState, session.getState);
  const url = Linking.useLinkingURL();

  useEffect(() => {
    void session.start();
    const subscription = AppState.addEventListener('change', (next) => {
      void session.setForeground(next === 'active').catch(() => undefined);
    });
    return () => subscription.remove();
  }, [session]);

  useEffect(() => {
    if (url) void session.handleLink(url);
  }, [session, url]);

  return <SessionContext.Provider value={{ state, session }}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionValue {
  const value = useContext(SessionContext);
  if (!value) throw new Error('useSession necesita SessionProvider.');
  return value;
}
