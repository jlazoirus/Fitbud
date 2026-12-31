import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { BrandLockup, Button, Screen, Text, colors, spacing } from '../ui';
import { useEntry, type Destination } from './entry';

export function LoadingScreen() {
  return (
    <View
      style={styles.loading}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel="Cargando…"
    >
      <ActivityIndicator color={colors.accent} />
    </View>
  );
}

type Pending = Extract<Destination, 'unavailable' | 'onboarding' | 'consent'>;

// NAT-30 reemplaza `onboarding` y `consent` por sus pantallas en `(onboarding)`.
const copy: Record<Pending, { title: string; body: string; action: string }> = {
  unavailable: {
    title: 'No pudimos cargar tu cuenta',
    body: 'Revisa tu conexión e intenta de nuevo.',
    action: 'Reintentar',
  },
  onboarding: {
    title: 'Falta completar tu perfil',
    body: 'Lo necesitamos para preparar tu plan. Estamos preparando este paso en el teléfono.',
    action: 'Volver a comprobar',
  },
  consent: {
    title: 'Falta revisar tu privacidad y seguridad',
    body: 'Lo necesitamos antes de mostrarte tu plan. Estamos preparando este paso en el teléfono.',
    action: 'Volver a comprobar',
  },
};

/** Tiene sesión, pero todavía no puede entrar a la app. */
export function PendingScreen({ reason }: { reason: Pending }) {
  const { retry, signOut } = useEntry();
  const [busy, setBusy] = useState(false);
  const { title, body, action } = copy[reason];
  return (
    <Screen contentStyle={styles.content}>
      <BrandLockup size={36} />
      <View style={styles.text}>
        <Text variant="display">{title}</Text>
        <Text tone="muted">{body}</Text>
      </View>
      <View style={styles.text}>
        <Button
          label={action}
          busy={busy}
          fullWidth
          onPress={() => {
            setBusy(true);
            void retry().finally(() => setBusy(false));
          }}
        />
        <Button label="Cerrar sesión" variant="ghost" fullWidth onPress={() => void signOut()} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bg,
  },
  content: { flexGrow: 1, justifyContent: 'center', gap: spacing.xl },
  text: { gap: spacing.xs },
});
