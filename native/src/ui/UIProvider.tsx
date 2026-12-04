import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useEvolvFonts } from './fonts';
import { ToastProvider } from './Toast';
import { colors } from './tokens';

/**
 * Raíz del design system: carga las fuentes y monta el `ToastProvider`. Mientras
 * cargan las fuentes pinta solo el fondo carbón (sin parpadeo blanco ni texto con la
 * fuente del sistema). La navegación (NAT-25) lo monta en `app/_layout.tsx`.
 */
export function UIProvider({ children }: { children: ReactNode }) {
  const ready = useEvolvFonts();
  if (!ready) return <View style={styles.blank} testID="ui-loading" />;
  return <ToastProvider>{children}</ToastProvider>;
}

const styles = StyleSheet.create({ blank: { flex: 1, backgroundColor: colors.bg } });
