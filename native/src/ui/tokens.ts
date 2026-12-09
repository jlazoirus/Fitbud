/**
 * Tokens del design system Evolv (NAT-22).
 *
 * Derivados de las variables CSS de `:root` en `app/index.html` (REQ-180, dirección
 * "Escala"): acento lima sobre carbón, azul señal para datos y Unbounded/Manrope.
 * La web conserva nombres heredados (`--purple-*` es la escala lima, `--terra-*` la
 * azul); aquí se usan nombres por función. Si cambia la paleta de la web, se cambia
 * aquí en el mismo PR para que ambas apps se vean igual.
 */

/** Escalas de marca. `lime` = `--purple-*`, `signal` = `--terra-*` en la web. */
export const palette = {
  lime200: '#ecffb0',
  lime300: '#e2ff73',
  lime400: '#d6ff3a',
  lime500: '#bde81c',
  lime600: '#8fb000',
  signal200: '#c2d6ff',
  signal300: '#8fb4ff',
  signal400: '#3a7bff',
  signal500: '#2f66db',
} as const;

export const colors = {
  /** `--black` / `--bg`: fondo de toda pantalla. */
  bg: '#101010',
  /** `--surf1` / `--card`. */
  surface1: '#161616',
  /** `--surf2`: hojas, botones secundarios, tarjetas destacadas. */
  surface2: '#1e1e1e',
  /** `--surf3`: campos de texto, pistas de barras y anillos. */
  surface3: '#262626',
  /** `--surf4`: avisos (toast). */
  surface4: '#303030',

  border: 'rgba(255,255,255,0.08)',
  border2: 'rgba(255,255,255,0.13)',
  borderAccent: 'rgba(214,255,58,0.24)',

  /** `--accent`: acción principal y progreso. */
  accent: palette.lime400,
  /** `--on-accent`: texto sobre el acento. */
  onAccent: '#101010',
  accentDim: 'rgba(214,255,58,0.12)',
  /** `--accent2`: datos (calorías, fases). */
  accent2: palette.signal400,
  accent2Dim: 'rgba(58,123,255,0.16)',

  good: '#22c55e',
  warn: '#f59e0b',
  bad: '#ef4444',
  /** Texto de error: `--bad` no llega a 4.5:1 sobre `surface2` (hojas), este sí. */
  badText: '#f87171',
  goodDim: 'rgba(34,197,94,0.14)',
  warnDim: 'rgba(245,158,11,0.14)',
  badDim: 'rgba(239,68,68,0.14)',

  /** `--txt`. */
  text: '#f2f2ee',
  /** `--muted`: REQ-192, ≥4.5:1 sobre bg/surface1/surface2. */
  muted: '#a8a8a0',
  /** `--muted2`. */
  muted2: '#8f8f87',

  /** `.overlay` de la web: fondo detrás de una hoja. */
  scrim: 'rgba(5,5,9,0.72)',
} as const;

/** Macros, con los mismos colores que `.fill-prot/.fill-carb/.fill-fat/.fill-kcal`. */
export const macroColors = {
  kcal: colors.accent2,
  protein: colors.accent,
  carbs: palette.signal400,
  fat: colors.warn,
} as const;

/** `--r-sm/--r-md/--r-lg` y la píldora de `.btn`. */
export const radii = { sm: 12, md: 16, lg: 22, pill: 999 } as const;

export const spacing = {
  xxs: 4,
  xs: 8,
  sm: 12,
  md: 14,
  lg: 18,
  xl: 24,
  xxl: 32,
} as const;

/** Objetivo táctil mínimo (pt). La web usa 44 px en `pointer:coarse`. */
export const touchTarget = 44;

/** Ancho máximo de la columna de contenido (`#app{max-width:560px}`). */
export const contentMaxWidth = 560;

/**
 * Familias por peso. Cada archivo se registra con su propio nombre (ver `fonts.ts`)
 * y los estilos no usan `fontWeight`: así iOS y Android eligen el mismo corte sin
 * negrita sintética.
 */
export const fontFamilies = {
  display: 'Unbounded-ExtraBold',
  displayBold: 'Unbounded-Bold',
  body: 'Manrope-Regular',
  bodyMedium: 'Manrope-Medium',
  bodySemiBold: 'Manrope-SemiBold',
  bodyBold: 'Manrope-Bold',
  bodyExtraBold: 'Manrope-ExtraBold',
} as const;

export type FontFamily = (typeof fontFamilies)[keyof typeof fontFamilies];

type TextStyleToken = {
  fontFamily: FontFamily;
  fontSize: number;
  lineHeight: number;
  letterSpacing?: number;
  textTransform?: 'uppercase';
};

/**
 * Escala tipográfica. Las equivalencias con la web están en cada comentario; el
 * interletrado en em de la web se pasa a puntos (`em × fontSize`).
 */
export const typography = {
  /**
   * `h1`: título de pantalla. -0,02 em (la regla base de `h1,h2`): con -0,03 em el
   * espacio entre palabras de Unbounded queda demasiado justo en pantallas pequeñas.
   */
  display: {
    fontFamily: fontFamilies.display,
    fontSize: 26,
    lineHeight: 32,
    letterSpacing: -0.52,
  },
  /** `.kcal-big` / `.ring-n`: cifra protagonista. */
  number: {
    fontFamily: fontFamilies.display,
    fontSize: 26,
    lineHeight: 30,
    letterSpacing: -0.52,
  },
  /** `.sheet h3` / `.dtitle .date`. */
  title: {
    fontFamily: fontFamilies.bodyBold,
    fontSize: 18,
    lineHeight: 24,
    letterSpacing: -0.36,
  },
  /** Encabezado de tarjeta o grupo. */
  heading: { fontFamily: fontFamilies.bodyBold, fontSize: 16, lineHeight: 22 },
  body: { fontFamily: fontFamilies.body, fontSize: 15, lineHeight: 22 },
  bodyStrong: { fontFamily: fontFamilies.bodySemiBold, fontSize: 15, lineHeight: 22 },
  /** `.field label` / `.shead-sub`. */
  label: { fontFamily: fontFamilies.bodyMedium, fontSize: 13, lineHeight: 18 },
  /** `.small`. */
  caption: { fontFamily: fontFamilies.body, fontSize: 12, lineHeight: 17 },
  /** `.section-h`: rótulo de sección en mayúsculas. */
  eyebrow: {
    fontFamily: fontFamilies.bodyBold,
    fontSize: 11,
    lineHeight: 16,
    letterSpacing: 1.32,
    textTransform: 'uppercase',
  },
  /** `.btn-accent`. */
  button: { fontFamily: fontFamilies.bodyBold, fontSize: 15, lineHeight: 20 },
} as const satisfies Record<string, TextStyleToken>;

export type TypographyVariant = keyof typeof typography;

/** Tonos de texto disponibles para `Text`. */
export const textTones = {
  default: colors.text,
  muted: colors.muted,
  subtle: colors.muted2,
  accent: colors.accent,
  data: palette.signal300,
  good: colors.good,
  warn: colors.warn,
  bad: colors.badText,
  onAccent: colors.onAccent,
} as const;

export type TextTone = keyof typeof textTones;

/** Duraciones de animación (ms). Con "reducir movimiento" se usa `instant`. */
export const motion = { instant: 0, fast: 150, base: 200, slow: 300 } as const;

/**
 * Relación de contraste WCAG 2.x entre dos colores opacos `#rrggbb`.
 * Se usa en las pruebas para garantizar AA (≥4.5:1 texto, ≥3:1 no textual).
 */
export function contrastRatio(foreground: string, background: string): number {
  const lum = (hex: string) => {
    const value = hex.replace('#', '');
    if (!/^[0-9a-f]{6}$/i.test(value)) throw new Error(`Color no soportado: ${hex}`);
    const [r, g, b] = [0, 2, 4].map((i) => {
      const c = parseInt(value.slice(i, i + 2), 16) / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const a = lum(foreground);
  const b = lum(background);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}
