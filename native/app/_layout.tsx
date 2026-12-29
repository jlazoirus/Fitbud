import '../src/core';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { access, AppShell, session } from '../src/navigation';

export { ErrorScreen as ErrorBoundary } from '../src/navigation';

// Se oculta cuando ya se sabe qué mostrar (AppShell) o si algo falla (ErrorScreen).
void SplashScreen.preventAutoHideAsync().catch(() => undefined);

export default function RootLayout() {
  return (
    <>
      <StatusBar style="light" />
      <AppShell session={session} access={access} />
    </>
  );
}
