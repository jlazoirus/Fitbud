import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import type { SessionController } from '../data/session/controller';
import { SessionProvider, useSession } from '../data/session/SessionProvider';
import { UIProvider, colors } from '../ui';
import type { AccessController } from './access';
import { onReconnect } from './connectivity';
import { EntryContext, resolveDestination, type Entry } from './entry';

type AppShellProps = { session: SessionController; access: AccessController };

/** Raíz de la app: diseño, sesión, acceso y las rutas que cada quien puede abrir. */
export function AppShell({ session, access }: AppShellProps) {
  return (
    <UIProvider>
      <SessionProvider session={session}>
        <RootNavigator access={access} />
      </SessionProvider>
    </UIProvider>
  );
}

function RootNavigator({ access }: { access: AccessController }) {
  const { state, session } = useSession();
  const accessState = useSyncExternalStore(access.subscribe, access.getState, access.getState);
  const user = state.status === 'signed_in' ? state.user : null;
  const userId = user?.id ?? null;

  useEffect(() => void access.setUser(userId), [access, userId]);

  useEffect(() => {
    // Al volver a la app o a tener red: quizá completó algo en la web.
    const refresh = () => void access.refresh();
    const foreground = AppState.addEventListener('change', (next) => {
      if (next === 'active') refresh();
    });
    const stopListening = onReconnect(refresh);
    return () => {
      foreground.remove();
      stopListening();
    };
  }, [access]);

  const destination = resolveDestination(state, accessState);
  const ready = accessState.status === 'ready' ? accessState.access : null;
  const training = ready?.training ?? 'unknown';
  const displayName = ready?.name || user?.email || '';

  const entry = useMemo<Entry>(
    () => ({
      destination,
      training,
      displayName,
      retry: () => access.retry(),
      signOut: () => session.signOut(),
    }),
    [destination, training, displayName, access, session],
  );

  // La pantalla de arranque cubre solo la primera decisión. Después, desmontar las rutas
  // perdería dónde estaba la persona.
  const [booted, setBooted] = useState(false);
  if (!booted && destination !== 'loading') setBooted(true);
  useEffect(() => {
    if (booted) void SplashScreen.hideAsync().catch(() => undefined);
  }, [booted]);
  if (!booted) return null;

  return (
    <EntryContext.Provider value={entry}>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
        {/* Si una ruta deja de estar permitida, se vuelve a `index`, que decide a dónde ir. */}
        <Stack.Screen name="index" />
        <Stack.Protected guard={destination === 'welcome' || destination === 'auth'}>
          <Stack.Screen name="(auth)" />
        </Stack.Protected>
        <Stack.Protected guard={destination === 'onboarding' || destination === 'consent'}>
          <Stack.Screen name="(onboarding)" />
        </Stack.Protected>
        <Stack.Protected guard={destination === 'app'}>
          <Stack.Screen name="(tabs)" />
        </Stack.Protected>
      </Stack>
    </EntryContext.Provider>
  );
}
