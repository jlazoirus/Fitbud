import { useRouter } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useSession } from '../../data/session';
import { Button, Text, colors, spacing } from '../../ui';
import { AuthFrame, authStyles } from './AuthFrame';
import { CreatePasswordScreen } from './CreatePasswordScreen';

/**
 * Lo que se ve en el grupo `(auth)` según la sesión. Las rutas (iniciar sesión, recuperar,
 * sin cuenta) solo aparecen sin sesión. NAT-25 decide a dónde va quien ya entró.
 */
export function AuthGate({ children }: { children: ReactNode }) {
  const { state, session } = useSession();
  switch (state.status) {
    case 'loading':
      return <Waiting label="Cargando…" />;
    case 'opening_link':
      return <Waiting label="Abriendo tu enlace…" />;
    case 'signing_out':
      return <Waiting label="Cerrando sesión…" />;
    case 'unavailable':
      return (
        <AuthFrame
          title="No pudimos abrir tu sesión"
          body="Desbloquea el teléfono e intenta de nuevo. Si sigue igual, cierra la app y vuelve a abrirla."
        >
          <Button label="Reintentar" fullWidth onPress={() => void session.start()} />
        </AuthFrame>
      );
    case 'password':
      return <CreatePasswordScreen reason={state.reason} user={state.user} />;
    case 'disabled':
      return <DisabledScreen />;
    case 'signed_in':
      return <SignedInScreen email={state.user.email} />;
    case 'signed_out':
      return children;
  }
}

function Waiting({ label }: { label: string }) {
  return (
    <View
      style={styles.waiting}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
    >
      <ActivityIndicator color={colors.accent} />
      <Text tone="muted">{label}</Text>
    </View>
  );
}

function DisabledScreen() {
  const { session } = useSession();
  const [busy, setBusy] = useState(false);
  return (
    <AuthFrame
      title="Tu cuenta está desactivada"
      body="Por ahora no puedes entrar con esta cuenta. Si crees que es un error, escribe a hola@evolvapp.club."
    >
      <View style={authStyles.actions}>
        <Button
          label="Volver a comprobar"
          busy={busy}
          fullWidth
          onPress={() => {
            setBusy(true);
            void session.refreshAccount().finally(() => setBusy(false));
          }}
        />
        <Button
          label="Cerrar sesión"
          variant="ghost"
          fullWidth
          onPress={() => void session.signOut()}
        />
      </View>
    </AuthFrame>
  );
}

function SignedInScreen({ email }: { email: string }) {
  const { session } = useSession();
  const router = useRouter();
  return (
    <AuthFrame title="Ya iniciaste sesión" body={email}>
      <View style={authStyles.actions}>
        <Button label="Continuar" fullWidth onPress={() => router.replace('/')} />
        <Button
          label="Cerrar sesión"
          variant="ghost"
          fullWidth
          onPress={() => void session.signOut()}
        />
      </View>
    </AuthFrame>
  );
}

const styles = StyleSheet.create({
  waiting: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    backgroundColor: colors.bg,
  },
});
