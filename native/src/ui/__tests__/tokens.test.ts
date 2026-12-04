import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { colors, contrastRatio, palette, textTones, typography } from '../tokens';
import { fontSources } from '../fonts';

const OPAQUE_SURFACES = {
  bg: colors.bg,
  surface1: colors.surface1,
  surface2: colors.surface2,
  surface3: colors.surface3,
};

describe('tokens del design system', () => {
  it('coinciden con las variables CSS de la web (REQ-180)', () => {
    const html = readFileSync(join(__dirname, '../../../../app/index.html'), 'utf8');
    const root = html.slice(html.indexOf(':root{'), html.indexOf('}', html.indexOf(':root{')));
    const cssVar = (name: string) =>
      root.match(new RegExp(`--${name}:\\s*(#[0-9a-f]{6})`, 'i'))?.[1]?.toLowerCase();
    expect(cssVar('purple-400')).toBe(palette.lime400);
    expect(cssVar('terra-400')).toBe(palette.signal400);
    expect(cssVar('black')).toBe(colors.bg);
    expect(cssVar('surf1')).toBe(colors.surface1);
    expect(cssVar('surf2')).toBe(colors.surface2);
    expect(cssVar('surf3')).toBe(colors.surface3);
    expect(cssVar('surf4')).toBe(colors.surface4);
    expect(cssVar('on-accent')).toBe(colors.onAccent);
    expect(cssVar('txt')).toBe(colors.text);
    expect(cssVar('muted')).toBe(colors.muted);
    expect(cssVar('muted2')).toBe(colors.muted2);
    expect(cssVar('good')).toBe(colors.good);
    expect(cssVar('warn')).toBe(colors.warn);
    expect(cssVar('bad')).toBe(colors.bad);
  });

  it.each(Object.entries(textTones).filter(([tone]) => tone !== 'onAccent'))(
    'el tono de texto %s cumple AA (4.5:1) sobre todas las superficies',
    (_tone, color) => {
      for (const surface of Object.values(OPAQUE_SURFACES)) {
        expect(contrastRatio(color, surface)).toBeGreaterThanOrEqual(4.5);
      }
    },
  );

  it('el texto sobre el acento cumple AA', () => {
    expect(contrastRatio(colors.onAccent, colors.accent)).toBeGreaterThanOrEqual(4.5);
  });

  it('los colores de datos cumplen 3:1 como elementos no textuales', () => {
    for (const color of [colors.accent, colors.accent2, colors.good, colors.warn, colors.bad]) {
      expect(contrastRatio(color, colors.surface1)).toBeGreaterThanOrEqual(3);
    }
  });

  it('cada familia tipográfica usada tiene su archivo de fuente', () => {
    for (const style of Object.values(typography)) {
      expect(fontSources).toHaveProperty([style.fontFamily]);
    }
  });

  it('calcula el contraste conocido de blanco sobre negro', () => {
    expect(contrastRatio('#ffffff', '#000000')).toBeCloseTo(21, 5);
    expect(() => contrastRatio('red', '#000000')).toThrow('Color no soportado');
  });
});
