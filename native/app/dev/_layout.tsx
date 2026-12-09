import { Redirect, Slot } from 'expo-router';
import { UIProvider } from '../../src/ui';

/**
 * Catálogo de componentes (NAT-22). Solo existe en desarrollo o en builds hechos con
 * `EXPO_PUBLIC_DEV_CATALOG=1` (capturas de CI); en producción redirige al inicio.
 */
const devCatalogEnabled = __DEV__ || process.env.EXPO_PUBLIC_DEV_CATALOG === '1';

export default function DevLayout() {
  if (!devCatalogEnabled) return <Redirect href="/" />;
  return (
    <UIProvider>
      <Slot />
    </UIProvider>
  );
}
