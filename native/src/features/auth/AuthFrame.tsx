import type { ReactNode } from 'react';
import { KeyboardAvoidingView, StyleSheet, View } from 'react-native';
import { BrandLockup, Screen, Text, colors, spacing, type TextTone } from '../../ui';

type AuthFrameProps = { title: string; body?: string; children?: ReactNode; testID?: string };

/** Marco de las pantallas de acceso: marca, título y contenido que sube con el teclado. */
export function AuthFrame({ title, body, children, testID }: AuthFrameProps) {
  return (
    <KeyboardAvoidingView behavior="padding" style={styles.fill}>
      <Screen contentStyle={styles.content} testID={testID}>
        <BrandLockup size={36} />
        <View style={styles.intro}>
          <Text variant="display">{title}</Text>
          {body ? <Text tone="muted">{body}</Text> : null}
        </View>
        {children}
      </Screen>
    </KeyboardAvoidingView>
  );
}

/** Mensaje de la pantalla; se anuncia al aparecer. */
export function Message({ tone, children }: { tone: TextTone; children: string }) {
  return (
    <Text
      variant="bodyStrong"
      tone={tone}
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
    >
      {children}
    </Text>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: colors.bg },
  content: { flexGrow: 1, justifyContent: 'center', gap: spacing.xl },
  intro: { gap: spacing.xs },
});

export const authStyles = StyleSheet.create({
  form: { gap: spacing.md },
  actions: { gap: spacing.xs },
});
