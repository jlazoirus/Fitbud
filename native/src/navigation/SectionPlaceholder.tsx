import type { ReactNode } from 'react';
import { EmptyState, Screen, ScreenHeader, type IconName } from '../ui';

type SectionPlaceholderProps = {
  title: string;
  icon?: IconName;
  message?: { title: string; description: string };
  children?: ReactNode;
};

/** Contenido provisional de una pestaña; cada tarea NAT-32..46 lo reemplaza. */
export function SectionPlaceholder({
  title,
  icon,
  message = {
    title: 'Muy pronto aquí',
    description: 'Estamos preparando esta sección en el teléfono.',
  },
  children,
}: SectionPlaceholderProps) {
  return (
    // La barra superior y la de pestañas ya respetan el área segura.
    <Screen edges={['left', 'right']}>
      <ScreenHeader title={title} />
      <EmptyState icon={icon} {...message} />
      {children}
    </Screen>
  );
}
