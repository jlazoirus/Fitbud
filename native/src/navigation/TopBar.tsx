import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BrandLockup, Text, colors, contentMaxWidth, spacing } from '../ui';
import { useIsOffline } from './connectivity';
import { useEntry } from './entry';

/** Barra superior de las pestañas (REQ-423): marca, Perfil y aviso de conexión. */
export function TopBar({ onProfile }: { onProfile: boolean }) {
  const { displayName } = useEntry();
  const offline = useIsOffline();
  const initial = ([...displayName.trim()][0] ?? '·').toUpperCase();
  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.bar}>
      <View style={styles.row}>
        <BrandLockup size={24} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Perfil"
          accessibilityState={{ selected: onProfile }}
          onPress={() => router.navigate('/perfil')}
          style={({ pressed }) => [
            styles.avatar,
            onProfile && styles.avatarActive,
            pressed && styles.pressed,
          ]}
        >
          <Text
            variant="bodyStrong"
            maxFontSizeMultiplier={1.2}
            tone={onProfile ? 'onAccent' : 'default'}
          >
            {initial}
          </Text>
        </Pressable>
      </View>
      {offline ? (
        <View style={styles.offline} accessibilityLiveRegion="polite" accessibilityRole="alert">
          <Text variant="caption" align="center">
            Sin conexión. Actualizaremos tus datos cuando vuelva.
          </Text>
        </View>
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  bar: { backgroundColor: colors.bg },
  row: {
    width: '100%',
    maxWidth: contentMaxWidth,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface2,
    borderWidth: 1,
    borderColor: colors.border2,
  },
  avatarActive: { backgroundColor: colors.accent, borderColor: colors.accent },
  pressed: { opacity: 0.7 },
  offline: {
    backgroundColor: colors.warnDim,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
});
