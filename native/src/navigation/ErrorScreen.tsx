import type { ErrorBoundaryProps } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import { EmptyState, Screen } from '../ui';

/** Fallo inesperado al pintar una pantalla. El detalle técnico nunca se muestra. */
export function ErrorScreen({ retry }: ErrorBoundaryProps) {
  useEffect(() => void SplashScreen.hideAsync().catch(() => undefined), []);
  return (
    <Screen contentStyle={styles.content}>
      <EmptyState
        icon="alert"
        title="No pudimos mostrar esta pantalla"
        description="Intenta de nuevo. Si sigue igual, cierra la app y vuelve a abrirla."
        actionLabel="Reintentar"
        onAction={() => void retry()}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({ content: { flexGrow: 1, justifyContent: 'center' } });
