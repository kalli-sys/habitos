'use client';
import { createContext, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { dayOf, logIndex, type AppState, type FriendLink, type Goal, type Habit, type LogIndex, type Store } from '@habitos/core';
import type { Desktop } from './desktop';

/** Lo que cambia según dónde corre la interfaz: Next.js o la vista previa en un solo archivo. */
export interface Host {
  getStore: () => Store;
  href: (tab: string, sub?: string) => string;
  go: (tab: string, sub?: string) => void;
  /** Permite descargar y abrir archivos. */
  files: boolean;
  /** Entrega un archivo creado por la app. Falta donde no se permiten descargas. */
  save?: (name: string, data: Blob) => Promise<void>;
  /** La app de escritorio de Claude, donde la página puede usar una carpeta sin navegador. */
  desktop?: Desktop | null;
  /** Falta cuando ya no hay datos de ejemplo. */
  blank?: () => void;
  /** Falso donde no se pueden cargar calles de internet: el mapa muestra solo lo incluido en la app. */
  streets?: boolean;
  /** Sustituye el aviso cuando no se puede leer la ubicación. */
  locateNote?: string;
  account: ReactNode;
  /** Amigos. Falta donde no hay cuentas. */
  friends?: FriendLink | null;
  /** Aviso arriba de la lista de amigos. */
  friendsNote?: string;
  /** Con cuenta: cierra la sesión y quita los datos de este dispositivo, sin borrarlos de la nube. */
  leave?: () => Promise<void>;
  notice?: ReactNode;
}
export interface Ui {
  host: Host; store: Store; state: AppState; idx: LogIndex; today: string;
  openHabit: (id: string) => void; editHabit: (h: Habit | null) => void;
  /** Abre una meta, o el formulario de una nueva con un nombre sugerido. */
  editGoal: (g: Goal | null, seed?: string) => void;
  /** Al terminar, los minutos se registran en el hábito. */
  startTimer: (habitId: string, minutes: number) => void;
  /** Abre el registro rápido. */
  openQuick: () => void;
  /** Va al diario con una entrada nueva abierta. */
  startEntry: (how?: 'text' | 'ink') => void;
  /** Va al diario y abre una entrada. */
  openEntry: (id: string) => void;
  toast: (text: string, undo?: () => void) => void;
}
export const UiContext = createContext<Ui | null>(null);
export const useUi = () => useContext(UiContext)!;

export function useStoreState(store: Store): AppState {
  return useSyncExternalStore(store.subscribe, store.getState, store.getState);
}
export { logIndex };

/** Día local de hoy; cambia solo a medianoche o al volver a la ventana. */
export function useToday(): string {
  const [today, setToday] = useState(() => dayOf(new Date()));
  useEffect(() => {
    const check = () => setToday(dayOf(new Date()));
    const timer = setInterval(check, 30_000);
    document.addEventListener('visibilitychange', check);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', check); };
  }, []);
  return today;
}

export function Link({ tab, sub, children, ...rest }: { tab: string; sub?: string; children: ReactNode } & React.AnchorHTMLAttributes<HTMLAnchorElement>) {
  const { host } = useUi();
  return (
    <a {...rest} href={host.href(tab, sub)} onClick={(e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
      e.preventDefault(); host.go(tab, sub);
    }}>{children}</a>
  );
}
