import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import {
  BrandLockup,
  Button,
  Card,
  Chip,
  EmptyState,
  Field,
  ListRow,
  MacroMeter,
  MacroRing,
  PasswordField,
  ProgressBar,
  Screen,
  ScreenHeader,
  Sheet,
  Text,
  ToastProvider,
  UIProvider,
  clampPercent,
  ringGeometry,
  toastDuration,
  touchTarget,
  useToast,
} from '..';

const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, right: 0, bottom: 34, left: 0 },
};

function renderUI(ui: ReactElement) {
  return render(<SafeAreaProvider initialMetrics={metrics}>{ui}</SafeAreaProvider>);
}

const flat = (style: unknown) => StyleSheet.flatten(style as never) ?? {};
const noop = () => undefined;

describe('snapshots de componentes', () => {
  const cases: [string, ReactElement][] = [
    [
      'Text',
      <Text key="t" variant="display">
        Hoy
      </Text>,
    ],
    ['BrandLockup', <BrandLockup key="b" />],
    ['ScreenHeader', <ScreenHeader key="h" eyebrow="Martes" title="Hoy" icon="hoy" />],
    ['Button', <Button key="bt" label="Registrar comida" icon="check" onPress={noop} />],
    ['Button ocupado', <Button key="bb" label="Guardando" busy onPress={noop} />],
    [
      'Card',
      <Card key="c" variant="raised">
        <Text>Contenido</Text>
      </Card>,
    ],
    [
      'ListRow',
      <ListRow
        key="l"
        icon="perfil"
        title="Mis datos"
        subtitle="Objetivo"
        value="2"
        onPress={noop}
      />,
    ],
    ['Field con error', <Field key="f" label="Peso (kg)" error="Escribe un peso válido." />],
    ['PasswordField', <PasswordField key="p" label="Contraseña" />],
    [
      'MacroRing',
      <MacroRing key="r" progress={0.5} accessibilityLabel="Calorías">
        <Text variant="number">1.050</Text>
      </MacroRing>,
    ],
    ['MacroMeter', <MacroMeter key="m" label="Proteínas" value={80} goal={160} />],
    ['ProgressBar', <ProgressBar key="pb" progress={0.3} accessibilityLabel="Avance" />],
    ['Chip seleccionable', <Chip key="ch" label="Perder grasa" selected onPress={noop} />],
    ['Chip insignia', <Chip key="cb" label="Pesas" tone="accent" />],
    [
      'EmptyState',
      <EmptyState
        key="e"
        icon="foods"
        title="Sin comidas"
        description="Registra la primera."
        actionLabel="Registrar"
        onAction={noop}
      />,
    ],
  ];

  it.each(cases)('%s', async (_name, ui) => {
    const { toJSON } = await renderUI(ui);
    expect(toJSON()).toMatchSnapshot();
  });
});

describe('objetivos táctiles de al menos 44 pt', () => {
  it('Button compacto y fichas seleccionables', async () => {
    await renderUI(
      <>
        <Button label="Compacto" size="compact" onPress={noop} />
        <Chip label="Ficha" onPress={noop} />
      </>,
    );
    expect(
      flat(screen.getByRole('button', { name: 'Compacto' }).props.style).minHeight,
    ).toBeGreaterThanOrEqual(touchTarget);
    expect(
      flat(screen.getByRole('checkbox', { name: 'Ficha' }).props.style).minHeight,
    ).toBeGreaterThanOrEqual(touchTarget);
  });

  it('el botón de mostrar contraseña y el de cerrar la hoja', async () => {
    await renderUI(
      <>
        <PasswordField label="Contraseña" />
        <Sheet visible title="Hoja" onClose={noop} />
      </>,
    );
    const toggle = flat(screen.getByRole('button', { name: 'Mostrar contraseña' }).props.style);
    expect(toggle.width).toBeGreaterThanOrEqual(touchTarget);
    expect(toggle.height).toBeGreaterThanOrEqual(touchTarget);
    const close = screen
      .getAllByRole('button', { name: 'Cerrar' })
      .map((el) => flat(el.props.style));
    expect(
      close.some((s) => Number(s.width) >= touchTarget && Number(s.height) >= touchTarget),
    ).toBe(true);
  });
});

describe('comportamiento', () => {
  it('Button no responde mientras está ocupado o deshabilitado', async () => {
    const onPress = jest.fn();
    await renderUI(
      <>
        <Button label="Ocupado" busy onPress={onPress} />
        <Button label="Inactivo" disabled onPress={onPress} />
        <Button label="Activo" onPress={onPress} />
      </>,
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Ocupado' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Inactivo' }));
    expect(onPress).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Ocupado' })).toBeBusy();
    expect(screen.getByRole('button', { name: 'Ocupado' })).toBeDisabled();
    await fireEvent.press(screen.getByRole('button', { name: 'Activo' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('PasswordField alterna mostrar/ocultar como passwordField() de la web', async () => {
    await renderUI(<PasswordField label="Contraseña" purpose="new" />);
    const input = screen.getByLabelText('Contraseña');
    expect(input.props.secureTextEntry).toBe(true);
    expect(input.props.autoComplete).toBe('new-password');
    await fireEvent.press(screen.getByRole('button', { name: 'Mostrar contraseña' }));
    expect(screen.getByLabelText('Contraseña').props.secureTextEntry).toBe(false);
    await fireEvent.press(screen.getByRole('button', { name: 'Ocultar contraseña' }));
    expect(screen.getByLabelText('Contraseña').props.secureTextEntry).toBe(true);
  });

  it('Field anuncia el error y marca el campo inválido', async () => {
    await renderUI(<Field label="Peso (kg)" error="Escribe un peso válido." />);
    expect(screen.getByRole('alert')).toHaveTextContent('Escribe un peso válido.');
    expect(screen.getByLabelText('Peso (kg)').props['aria-invalid']).toBe(true);
  });

  it('Sheet se cierra con el botón y respeta el área segura inferior', async () => {
    const onClose = jest.fn();
    await renderUI(
      <Sheet visible title="Proteínas" onClose={onClose}>
        <Text>Detalle</Text>
      </Sheet>,
    );
    expect(screen.getByRole('header')).toHaveTextContent('Proteínas');
    const sheet = screen.getByText('Detalle');
    let node = sheet.parent;
    while (node && flat(node.props.style).paddingBottom == null) node = node.parent;
    expect(flat(node?.props.style).paddingBottom).toBeGreaterThanOrEqual(metrics.insets.bottom);
    const closeButtons = screen.getAllByRole('button', { name: 'Cerrar' });
    await fireEvent.press(closeButtons[closeButtons.length - 1]);
    expect(onClose).toHaveBeenCalled();
  });

  it('Chip seleccionable expone su estado', async () => {
    const onPress = jest.fn();
    await renderUI(<Chip label="Ganar músculo" onPress={onPress} />);
    const chip = screen.getByRole('checkbox', { name: 'Ganar músculo' });
    expect(chip).not.toBeChecked();
    await fireEvent.press(chip);
    expect(onPress).toHaveBeenCalled();
  });

  it('ListRow tocable se anuncia con título, detalle y valor', async () => {
    await renderUI(<ListRow title="Mis comidas" subtitle="Guardadas" value="12" onPress={noop} />);
    expect(screen.getByRole('button', { name: 'Mis comidas, Guardadas, 12' })).toBeOnTheScreen();
  });

  it('MacroRing y ProgressBar informan su valor', async () => {
    await renderUI(
      <>
        <MacroRing progress={1.4} accessibilityLabel="Calorías" />
        <MacroMeter label="Grasas" value={30} goal={60} />
      </>,
    );
    expect(screen.getByRole('progressbar', { name: 'Calorías' })).toHaveAccessibilityValue({
      now: 100,
    });
    expect(screen.getByLabelText('Grasas: 30 de 60 gramos')).toBeOnTheScreen();
  });

  it('Screen respeta las áreas seguras (todas por defecto, sin la inferior bajo pestañas)', async () => {
    await renderUI(
      <>
        <Screen testID="pantalla">
          <Text>Hola</Text>
        </Screen>
        <Screen testID="con-pestanas" edges={['top', 'left', 'right']}>
          <Text>Hoy</Text>
        </Screen>
      </>,
    );
    // El relleno lo aplica la vista nativa de safe-area-context según estos bordes.
    expect(screen.getByTestId('pantalla').props.edges).toEqual({
      top: 'additive',
      right: 'additive',
      bottom: 'additive',
      left: 'additive',
    });
    expect(screen.getByTestId('con-pestanas').props.edges).toMatchObject({
      top: 'additive',
      bottom: 'off',
    });
  });
});

describe('cálculos', () => {
  it('ringGeometry acota el avance como ring() de la web', () => {
    const full = ringGeometry(2, 128, 12);
    expect(full.radius).toBe(58);
    expect(full.offset).toBeCloseTo(0);
    expect(ringGeometry(-1, 128, 12).offset).toBeCloseTo(full.circumference);
    expect(ringGeometry(Number.NaN, 128, 12).progress).toBe(0);
  });

  it('clampPercent no divide por cero', () => {
    expect(clampPercent(50, 0)).toBe(0);
    expect(clampPercent(80, 160)).toBe(50);
    expect(clampPercent(200, 160)).toBe(100);
  });

  it('toastDuration sigue la regla de REQ-382', () => {
    expect(toastDuration('Listo')).toBe(2200);
    expect(toastDuration('x'.repeat(200))).toBe(6500);
    expect(toastDuration('x'.repeat(40))).toBe(2900);
    expect(toastDuration('Listo', 1000)).toBe(1000);
  });
});

describe('Toast', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  function Trigger() {
    const toast = useToast();
    return (
      <Button label="Guardar" onPress={() => toast.show('No se pudo guardar', { tone: 'err' })} />
    );
  }

  it('muestra el aviso y lo retira según su duración', async () => {
    await renderUI(
      <ToastProvider>
        <Trigger />
      </ToastProvider>,
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Guardar' }));
    expect(screen.getByTestId('toast')).toHaveTextContent('No se pudo guardar');
    await act(async () => {
      jest.advanceTimersByTime(toastDuration('No se pudo guardar') + 500);
    });
    expect(screen.queryByTestId('toast')).toBeNull();
  });

  it('useToast fuera del proveedor falla con un mensaje claro', async () => {
    jest.spyOn(console, 'error').mockImplementation(noop);
    await expect(renderUI(<Trigger />)).rejects.toThrow('useToast necesita ToastProvider');
  });
});

describe('UIProvider', () => {
  it('renderiza el contenido cuando las fuentes están listas', async () => {
    await renderUI(
      <UIProvider>
        <Text>Listo</Text>
      </UIProvider>,
    );
    expect(await screen.findByText('Listo')).toBeOnTheScreen();
  });
});
