import { useFonts } from 'expo-font';
import { fontFamilies, type FontFamily } from './tokens';

/**
 * Archivos de fuentes (SIL OFL 1.1, licencias en `native/assets/fonts/`). Los mismos
 * cortes que carga la web desde Google Fonts: Unbounded para títulos y cifras, Manrope
 * para el texto. Se cargan en tiempo de ejecución con `expo-font`; no hace falta plugin
 * ni tocar `app.config.ts`.
 */
export const fontSources: Record<FontFamily, number> = {
  [fontFamilies.display]: require('../../assets/fonts/Unbounded-ExtraBold.ttf'),
  [fontFamilies.displayBold]: require('../../assets/fonts/Unbounded-Bold.ttf'),
  [fontFamilies.body]: require('../../assets/fonts/Manrope-Regular.ttf'),
  [fontFamilies.bodyMedium]: require('../../assets/fonts/Manrope-Medium.ttf'),
  [fontFamilies.bodySemiBold]: require('../../assets/fonts/Manrope-SemiBold.ttf'),
  [fontFamilies.bodyBold]: require('../../assets/fonts/Manrope-Bold.ttf'),
  [fontFamilies.bodyExtraBold]: require('../../assets/fonts/Manrope-ExtraBold.ttf'),
};

/**
 * Carga las fuentes de Evolv. Devuelve `true` cuando ya se puede pintar: también si
 * la carga falla, porque entonces el sistema usa su fuente por defecto y la app no se
 * queda en blanco.
 */
export function useEvolvFonts(): boolean {
  const [loaded, error] = useFonts(fontSources);
  return loaded || error != null;
}
