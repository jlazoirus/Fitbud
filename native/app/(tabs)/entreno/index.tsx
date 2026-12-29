import { useEntry } from '../../../src/navigation/entry';
import { SectionPlaceholder } from '../../../src/navigation/SectionPlaceholder';

export default function EntrenoScreen() {
  const { training } = useEntry();
  return (
    <SectionPlaceholder
      title="Entreno"
      icon="entreno"
      message={
        training === 'hold'
          ? {
              title: 'Entrenamiento en pausa',
              description:
                'Tu evaluación tiene una señal de alerta. No entrenes con este plan hasta recibir orientación de un profesional de salud.',
            }
          : undefined
      }
    />
  );
}
