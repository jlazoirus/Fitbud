import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';
import { colors, radii, spacing, touchTarget } from './tokens';

type ListRowProps = {
  title: string;
  subtitle?: string;
  icon?: IconName;
  /** Valor corto a la derecha (p. ej. «2.150 kcal»). */
  value?: string;
  /** Control a la derecha (p. ej. un `Switch`); reemplaza al chevron. */
  trailing?: ReactNode;
  onPress?: () => void;
  accessibilityHint?: string;
  testID?: string;
};

/**
 * Fila de lista para ajustes, historial y menús. Con `onPress` muestra chevron y se
 * anuncia como botón con título, detalle y valor en una sola etiqueta.
 */
export function ListRow({
  title,
  subtitle,
  icon,
  value,
  trailing,
  onPress,
  accessibilityHint,
  testID,
}: ListRowProps) {
  const content = (
    <>
      {icon ? (
        <View style={styles.icon}>
          <Icon name={icon} size={20} color={colors.accent} />
        </View>
      ) : null}
      <View style={styles.text}>
        <Text variant="bodyStrong">{title}</Text>
        {subtitle ? (
          <Text variant="caption" tone="muted">
            {subtitle}
          </Text>
        ) : null}
      </View>
      {value ? (
        <Text variant="label" tone="muted">
          {value}
        </Text>
      ) : null}
      {trailing ?? (onPress ? <Icon name="chevron" size={18} color={colors.muted2} /> : null)}
    </>
  );
  if (!onPress) {
    return (
      <View style={styles.row} testID={testID}>
        {content}
      </View>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[title, subtitle, value].filter(Boolean).join(', ')}
      accessibilityHint={accessibilityHint}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: 10,
    paddingHorizontal: spacing.md,
    backgroundColor: colors.surface1,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
  },
  pressed: { backgroundColor: colors.surface2 },
  icon: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: colors.surface2,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { flex: 1, gap: 2, minHeight: touchTarget - 20, justifyContent: 'center' },
});
