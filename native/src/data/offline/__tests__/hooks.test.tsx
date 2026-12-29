import { act, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import { DataContext, useDay, useProfile, useSyncStatus } from '../../hooks';
import { addProfile, createPhone, createServer, CYCLE_START } from './phone';

jest.mock('@react-native-community/netinfo', () =>
  jest.requireActual('@react-native-community/netinfo/jest/netinfo-mock'),
);

function Probe() {
  const day = useDay('2026-11-03');
  const profile = useProfile();
  const { pending } = useSyncStatus();
  return (
    <Text>
      {[
        day === undefined ? 'leyendo' : Object.keys(day?.meals ?? {}).join() || 'vacío',
        String(profile.value?.prefs.planStartDate ?? 'sin perfil'),
        pending,
      ].join(' · ')}
    </Text>
  );
}

test('la pantalla sigue los datos de la cuenta y se vacía al cerrar sesión', async () => {
  const server = createServer();
  addProfile(server, 'ana');
  const phone = createPhone(server);
  const app = phone.launch();
  await render(
    <DataContext.Provider value={app.data}>
      <Probe />
    </DataContext.Provider>,
  );
  expect(screen.getByText('leyendo · sin perfil · 0')).toBeTruthy();

  let account!: Awaited<ReturnType<typeof app.signIn>>;
  await act(async () => {
    account = await app.signIn('ana');
  });
  expect(screen.getByText(`vacío · ${CYCLE_START} · 0`)).toBeTruthy();

  phone.online = false;
  await act(() =>
    account.logs.updateDay('2026-11-03', (day) => ({ ...day, meals: { cena: { done: true } } })),
  );
  expect(screen.getByText(`cena · ${CYCLE_START} · 1`)).toBeTruthy();

  await act(() => app.signOut('ana'));
  expect(screen.getByText('leyendo · sin perfil · 0')).toBeTruthy();
});
