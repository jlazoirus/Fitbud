import Svg, { Path } from 'react-native-svg';
import { Icon } from '../ui';

export type TabName = 'hoy' | 'nutricion' | 'entreno' | 'progreso' | 'coach';

/** Íconos de `tabIcon()`. El de Coach (REQ-424) aún no está en el set de `src/ui`. */
export function TabIcon({ name, color }: { name: TabName; color: string }) {
  if (name !== 'coach') return <Icon name={name} color={color} />;
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24" accessible={false}>
      <Path
        d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"
        fill="none"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}
