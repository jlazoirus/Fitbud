import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import DevCatalog from '../../../app/dev';
import { ToastProvider } from '..';

const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, right: 0, bottom: 34, left: 0 },
};

async function renderCatalog() {
  return render(
    <SafeAreaProvider initialMetrics={metrics}>
      <ToastProvider>
        <DevCatalog />
      </ToastProvider>
    </SafeAreaProvider>,
  );
}

describe('catálogo de componentes (/dev)', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('muestra todos los componentes base', async () => {
    await renderCatalog();
    expect(screen.getByLabelText('Evolv')).toBeOnTheScreen();
    expect(screen.getByText('Componentes')).toBeOnTheScreen();
    expect(screen.getByRole('progressbar', { name: 'Calorías: 1.450 de 2.100' })).toBeOnTheScreen();
    expect(screen.getByLabelText('Proteínas: 112 de 160 gramos')).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: 'Mis datos, Edad, estatura y objetivo' }),
    ).toBeOnTheScreen();
    expect(screen.getByRole('checkbox', { name: 'Perder grasa' })).toBeChecked();
    expect(screen.getByLabelText('Contraseña')).toBeOnTheScreen();
    expect(screen.getByRole('alert')).toHaveTextContent('Escribe un peso entre 30 y 300 kg.');
    expect(screen.getByText('Aún no registras comidas hoy')).toBeOnTheScreen();
  });

  it('las fichas, la hoja y los avisos responden', async () => {
    await renderCatalog();
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Ganar músculo' }));
    expect(screen.getByRole('checkbox', { name: 'Ganar músculo' })).toBeChecked();

    await fireEvent.press(screen.getByRole('button', { name: 'Abrir hoja' }));
    expect(screen.getByText('Qué son y para qué sirven')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Entendido' }));

    await fireEvent.press(screen.getByRole('button', { name: 'Error' }));
    expect(screen.getByTestId('toast')).toHaveTextContent(
      'No se pudo guardar. Revisa tu conexión.',
    );
    await act(async () => {
      jest.runOnlyPendingTimers();
    });
  });
});
