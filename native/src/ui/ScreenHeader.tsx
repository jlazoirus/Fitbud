import { StyleSheet, View } from 'react-native';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';
import { colors, spacing } from './tokens';

type ScreenHeaderProps = { title: string; eyebrow?: string; icon?: IconName };

/** Cabecera de pantalla (`screenHeader()`): rótulo, título display y chip de ícono. */
export function ScreenHeader({ title, eyebrow, icon }: ScreenHeaderProps) {
  return (
    <View style={styles.header}>
      <View style={styles.text}>
        {eyebrow ? (
          <Text variant="label" tone="muted">
            {eyebrow}
          </Text>
        ) : null}
        <Text variant="display">{title}</Text>
      </View>
      {icon ? (
        <View style={styles.icon}>
          <Icon name={icon} size={22} color={colors.accent} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingTop: 6,
    paddingBottom: spacing.xxs,
  },
  text: { flex: 1, gap: 4 },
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
});
