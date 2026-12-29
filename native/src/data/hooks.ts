// NAT-24 — lectura de los datos de la cuenta desde las pantallas.
import { createContext, useContext, useEffect, useSyncExternalStore } from 'react';
import type { DayState, LocalWeights } from '../core';
import type { Account, Catalog, PlanVersion, Profile } from './offline/account';
import type { DataController, DataState } from './offline/controller';
import type { LogConflict, SyncStatus } from './offline/log-sync';
import type { CopyState } from './offline/remote-copy';
import { data } from './session';

/** Las pruebas pasan aquí su propio controlador; la app usa siempre el real. */
export const DataContext = createContext<DataController>(data);

function useSelect<T>(select: (account: Account) => T, closed: T): T {
  const controller = useContext(DataContext);
  const read = () => {
    const state = controller.getState();
    return state.status === 'ready' ? select(state.account) : closed;
  };
  return useSyncExternalStore(controller.subscribe, read, read);
}

const EMPTY: CopyState<never> = { value: null, fetchedAt: null, failed: false };
const NO_WEIGHTS: LocalWeights = {};
const NO_CONFLICTS: LogConflict[] = [];
const IDLE: SyncStatus = { pending: 0, failed: 0, conflict: 0 };

export function useDataState(): DataState {
  const controller = useContext(DataContext);
  return useSyncExternalStore(controller.subscribe, controller.getState, controller.getState);
}

/** Cuenta abierta, para guardar cambios; `null` mientras se abre. */
export const useAccount = (): Account | null =>
  useSelect<Account | null>((account) => account, null);

/** `undefined` mientras se lee del teléfono; `null` si ese día no tiene nada registrado. */
export function useDay(date: string): DayState | null | undefined {
  const account = useAccount();
  useEffect(() => {
    void account?.logs.loadDay(date).catch(() => undefined);
  }, [account, date]);
  return useSelect<DayState | null | undefined>((open) => open.logs.day(date), undefined);
}

export const useWeights = () => useSelect((account) => account.logs.currentWeights(), NO_WEIGHTS);
export const useSyncStatus = () => useSelect((account) => account.logs.status(), IDLE);
export const useConflicts = () => useSelect((account) => account.logs.conflicts(), NO_CONFLICTS);
export const useProfile = () => useSelect<CopyState<Profile>>((a) => a.profile.get(), EMPTY);
export const usePlanVersions = () =>
  useSelect<CopyState<PlanVersion[]>>((a) => a.planVersions.get(), EMPTY);
export const useCatalog = () => useSelect<CopyState<Catalog>>((a) => a.catalog.get(), EMPTY);
