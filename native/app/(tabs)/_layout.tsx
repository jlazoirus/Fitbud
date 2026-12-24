import { Tabs } from 'expo-router/js-tabs';
import { StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ErrorScreen } from '../../src/navigation/ErrorScreen';
import { TabIcon, type TabName } from '../../src/navigation/TabIcon';
import { TopBar } from '../../src/navigation/TopBar';
import { Text, colors, fontFamilies } from '../../src/ui';

// Mismo menú que la web desde REQ-423/424: Perfil se abre arriba y Coach es pestaña.
const tabs: [TabName, string][] = [
  ['hoy', 'Hoy'],
  ['nutricion', 'Nutrición'],
  ['entreno', 'Entreno'],
  ['progreso', 'Progreso'],
  ['coach', 'Coach'],
];

// Alto sin el área segura: cabe el nombre aunque el teléfono use letra grande.
const BAR_HEIGHT = 62;

export default function TabsLayout() {
  const { bottom } = useSafeAreaInsets();
  return (
    <Tabs
      backBehavior="history"
      // Si una pestaña falla, el menú sigue disponible para ir a otra.
      unstable_screenErrorBoundary={ErrorScreen}
      screenOptions={({ route }) => ({
        header: () => <TopBar onProfile={route.name.startsWith('perfil')} />,
        sceneStyle: { backgroundColor: colors.bg },
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: {
          height: BAR_HEIGHT + bottom,
          backgroundColor: colors.surface1,
          borderTopColor: colors.border,
        },
      })}
    >
      {tabs.map(([name, title], position) => (
        <Tabs.Screen
          key={name}
          name={`${name}/index`}
          options={{
            title,
            tabBarAccessibilityLabel: `${title}, pestaña ${position + 1} de ${tabs.length}`,
            tabBarLabel: ({ color }) => (
              <Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={[styles.label, { color }]}>
                {title}
              </Text>
            ),
            tabBarIcon: ({ color }) => <TabIcon name={name} color={String(color)} />,
          }}
        />
      ))}
      {/* Sin botón en el menú. `href: null` no sirve: también impide abrir la ruta. */}
      <Tabs.Screen
        name="perfil/index"
        options={{
          title: 'Perfil',
          tabBarButton: () => null,
          tabBarItemStyle: { display: 'none' },
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  label: { fontFamily: fontFamilies.bodySemiBold, fontSize: 11, lineHeight: 16 },
});
