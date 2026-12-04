import { StyleSheet, View } from 'react-native';
import { Button } from './Button';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';
import { colors, radii, spacing } from './tokens';

type EmptyStateProps = {
  title: string;
  description?: string;
  icon?: IconName;
  /** Acción que resuelve el vacío (p. ej. «Registrar comida»). */
  actionLabel?: string;
  onAction?: () => void;
  testID?: string;
};

/** Estado vacío: dice qué falta y ofrece la acción para llenarlo. */
export function EmptyState({
  title,
  description,
  icon,
  actionLabel,
  onAction,
  testID,
}: EmptyStateProps) {
  return (
    <View style={styles.box} testID={testID}>
      {icon ? (
        <View style={styles.icon}>
          <Icon name={icon} size={24} color={colors.accent} />
        </View>
      ) : null}
      <Text variant="heading" align="center">
        {title}
      </Text>
      {description ? (
        <Text tone="muted" align="center">
          {description}
        </Text>
      ) : null}
      {actionLabel && onAction ? (
        <Button label={actionLabel} onPress={onAction} variant="secondary" style={styles.action} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    alignItems: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.xl,
    paddingHorizontal: spacing.lg,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.border2,
  },
  icon: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: colors.surface2,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xxs,
  },
  action: { alignSelf: 'center', marginTop: spacing.xs },
});
