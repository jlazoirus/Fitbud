import { Stack } from 'expo-router';
import { session, SessionProvider } from '../../src/data/session';
import { AuthGate } from '../../src/features/auth';
import { colors, UIProvider } from '../../src/ui';

// Al cerrar sesión la pila se monta de nuevo: siempre empieza en iniciar sesión.
export const unstable_settings = { initialRouteName: 'iniciar-sesion' };

// NAT-25 sube UIProvider y SessionProvider a app/_layout.tsx.
export default function AuthLayout() {
  return (
    <UIProvider>
      <SessionProvider session={session}>
        <AuthGate>
          <Stack
            screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}
          />
        </AuthGate>
      </SessionProvider>
    </UIProvider>
  );
}
