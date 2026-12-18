import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { colors } from './tokens';

type Shape =
  | { d: string }
  | { cx: number; cy: number; r: number }
  | { x: number; y: number; width: number; height: number; rx?: number };

/**
 * Íconos de línea de Evolv: los mismos trazos que `TAB_ICONS` en `app/index.html`
 * (24×24, trazo 2, puntas redondeadas). Sin emojis (REQ-100).
 */
const ICONS = {
  hoy: [{ d: 'M3 10l9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z' }],
  nutricion: [
    { cx: 12, cy: 12, r: 9 },
    { cx: 12, cy: 12, r: 3.2 },
    { d: 'M12 3v3M12 18v3M3 12h3M18 12h3' },
  ],
  entreno: [{ d: 'M6.5 7v10M17.5 7v10M3.5 9.5v5M20.5 9.5v5M6.5 12h11' }],
  progreso: [{ d: 'M3 3v18h18' }, { d: 'M7 14l4-4 3 3 5-6' }],
  perfil: [{ cx: 12, cy: 8, r: 4 }, { d: 'M4 21c0-4 3.6-6 8-6s8 2 8 6' }],
  week: [{ x: 3, y: 4, width: 18, height: 17, rx: 2 }, { d: 'M3 9h18M8 2v4M16 2v4' }],
  foods: [{ d: 'M6 3v6a2 2 0 0 0 4 0V3M8 9v12M16 3c-1.6 1-2.4 3.2-2.4 6 0 2 .6 3 2.4 3M16 12v9' }],
  mail: [{ x: 3, y: 5, width: 18, height: 14, rx: 2 }, { d: 'M3 7l9 6 9-6' }],
  chevron: [{ d: 'M9 6l6 6-6 6' }],
  chevronLeft: [{ d: 'M15 6l-6 6 6 6' }],
  check: [{ d: 'M5 12.5l4.5 4.5L19 7' }],
  close: [{ d: 'M6 6l12 12M18 6L6 18' }],
  alert: [{ d: 'M12 3.5 21.5 20h-19z' }, { d: 'M12 10v4.5M12 17.5v.01' }],
  play: [{ d: 'M9 5l11 7-11 7z' }],
  refresh: [{ d: 'M21 12a9 9 0 1 1-3-6.7' }, { d: 'M21 3v6h-6' }],
  eye: [{ d: 'M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12z' }, { cx: 12, cy: 12, r: 3 }],
  eyeOff: [
    { d: 'M3 3l18 18' },
    { d: 'M10.6 10.6A3 3 0 0 0 12 15a3 3 0 0 0 2.4-4.8' },
    { d: 'M9.9 5.2A10.8 10.8 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.1 4.2' },
    { d: 'M6.1 6.6C3.5 8.4 2 12 2 12s3.5 7 10 7c1.6 0 3-.4 4.2-1' },
  ],
} satisfies Record<string, Shape[]>;

export type IconName = keyof typeof ICONS;
export const iconNames = Object.keys(ICONS) as IconName[];

type IconProps = { name: IconName; size?: number; color?: string; strokeWidth?: number };

/** Ícono decorativo: el control que lo contiene lleva la etiqueta accesible. */
export function Icon({ name, size = 22, color = colors.text, strokeWidth = 2 }: IconProps) {
  const stroke = {
    fill: 'none',
    stroke: color,
    strokeWidth,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  };
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      accessible={false}
      importantForAccessibility="no-hide-descendants"
    >
      {(ICONS[name] as Shape[]).map((shape, i) =>
        'd' in shape ? (
          <Path key={i} d={shape.d} {...stroke} />
        ) : 'r' in shape ? (
          <Circle key={i} cx={shape.cx} cy={shape.cy} r={shape.r} {...stroke} />
        ) : (
          <Rect
            key={i}
            x={shape.x}
            y={shape.y}
            width={shape.width}
            height={shape.height}
            rx={shape.rx}
            {...stroke}
          />
        ),
      )}
    </Svg>
  );
}
