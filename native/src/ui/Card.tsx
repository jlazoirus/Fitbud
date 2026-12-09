import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, radii, spacing } from './tokens';

type CardProps = {
  children: ReactNode;
  /**
   * `default` = tarjeta de lista (`.wk-day`), `raised` = panel protagonista (`.dash`),
   * `accent` = destacada con borde lima (hoy, proteína).
   */
  variant?: 'default' | 'raised' | 'accent';
  onPress?: () => void;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

/** Tarjeta. Si recibe `onPress` es un botón accesible con su contenido como etiqueta. */
export function Card({
  children,
  variant = 'default',
  onPress,
  accessibilityLabel,
  accessibilityHint,
  style,
  testID,
}: CardProps) {
  const base = [styles.base, styles[variant], style];
  if (!onPress) {
    return (
      <View style={base} testID={testID}>
        {children}
      </View>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [base, pressed && styles.pressed]}
    >
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { borderWidth: 1, borderColor: colors.border, gap: spacing.xs },
  default: { backgroundColor: colors.surface1, borderRadius: radii.md, padding: spacing.md },
  raised: {
    backgroundColor: colors.surface2,
    borderRadius: radii.lg,
    padding: spacing.lg,
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  accent: {
    backgroundColor: colors.accentDim,
    borderColor: colors.borderAccent,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  pressed: { opacity: 0.85 },
});
