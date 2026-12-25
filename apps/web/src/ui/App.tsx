'use client';
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { Plus, Settings as Gear } from 'lucide-react';
import { resolveRoute, TABS, usedFiles, type Goal, type Habit, type Store } from '@habitos/core';
import { Link, logIndex, UiContext, useStoreState, useToday, type Host, type Ui } from './context';
import { HabitForm, HabitSheet } from './HabitDialogs';
import { tabIcons } from './icons';
import { GoalMap } from './GoalMap';
import { Goals, GoalSheet } from './Goals';
import { Home } from './panels';
import { Activity, All, Planned, Stats, Today } from './screens';
import { Routines, TimerBar, type Timing } from './Routines';
import { Settings } from './Settings';
import { Journal } from './Journal';
import { Emotions, Health } from './Wellness';
import { cleanPhotos } from './photos';
import { Vision } from './Vision';
import { Wheel } from './Wheel';
import { Widgets } from './Widgets';

const noop = () => () => {};

/** Espera a estar en el navegador: los datos viven en el dispositivo y el servidor no los conoce. */
export function App(props: { host: Host; route: [string?, string?] }) {
  const ready = useSyncExternalStore(noop, () => true, () => false);
  return ready ? <Ready {...props} /> : <div className="boot" role="status">Cargando…</div>;
}

function Ready({ host, route }: { host: Host; route: [string?, string?] }) {
  const store: Store = host.getStore();
  const state = useStoreState(store);
  const today = useToday();
  const [open, setOpen] = useState<string | null>(null);
  const [edit, setEdit] = useState<{ h: Habit | null } | null>(null);
  const [goal, setGoal] = useState<{ g: Goal | null; seed?: string } | null>(null);
  const [msg, setMsg] = useState<{ text: string; undo?: () => void; n: number } | null>(null);
  const [timer, setTimer] = useState<Timing | null>(null);
  const settings = route[0] === 'ajustes';
  const { tab, sub } = resolveRoute(route[0], route[1]);
  const { theme, motion } = state.settings;

  useEffect(() => {
    const el = document.documentElement;
    el.dataset.mode = theme; el.dataset.motion = motion;
  }, [theme, motion]);
  // Si algo no se pudo leer, no se borra ningún archivo: podría pertenecer a lo que falta.
  useEffect(() => { if (!store.saveError()) void cleanPhotos(usedFiles(store.getState())).catch(() => {}); }, [store]);
  useEffect(() => { if (!msg) return; const t = setTimeout(() => setMsg(null), 6000); return () => clearTimeout(t); }, [msg]);
  useEffect(() => {
    const sync = (e: StorageEvent) => { if (e.key?.startsWith('habitos.state')) store.reload(); };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, [store]);
  useEffect(() => { document.getElementById('main')?.scrollTo(0, 0); window.scrollTo(0, 0); }, [tab.id, sub.id, settings]);

  const ui = useMemo<Ui>(() => ({
    host, store, state, idx: logIndex(state), today,
    openHabit: setOpen, editHabit: (h) => setEdit({ h }), editGoal: (g, seed) => setGoal({ g, seed }),
    startTimer: (habitId, minutes) => setTimer({ habitId, minutes, endsAt: Date.now() + minutes * 60_000 }),
    toast: (text, undo) => setMsg({ text, undo, n: Date.now() }),
  }), [host, store, state, today]);

  const key = `${tab.id}/${sub.id}`;
  const screens: Record<string, React.ReactNode> = {
    'inicio/resumen': <Home />, 'inicio/actividad': <Activity />, 'inicio/widgets': <Widgets />,
    'habitos/hoy': <Today />, 'habitos/todos': <All />, 'habitos/rutinas': <Routines />, 'habitos/estadisticas': <Stats />,
    'metas/objetivos': <Goals />, 'metas/mapa': <GoalMap />, 'metas/vision': <Vision />,
    'bienestar/salud': <Health />, 'bienestar/emociones': <Emotions />, 'bienestar/rueda': <Wheel />,
    'diario/entradas': <Journal key="e" mode="entries" />, 'diario/fotografias': <Journal key="p" mode="photos" />, 'diario/favoritos': <Journal key="f" mode="favorites" />,
  };
  const error = store.saveError();
  return (
    <UiContext.Provider value={ui}>
      <div className="shell">
        <a className="skip" href="#main" onClick={(e) => { e.preventDefault(); document.getElementById('main')?.focus(); }}>Ir al contenido</a>
        <header className="bar-top">
          <Link tab="inicio" className="brand"><Mark /><span>Habitos</span></Link>
          <nav className="pills" aria-label="Principal">{TABS.map((t) => { const I = tabIcons[t.id]; return <Link key={t.id} tab={t.id} aria-current={!settings && t.id === tab.id ? 'page' : undefined}><I size={17} strokeWidth={2} aria-hidden />{t.label}</Link>; })}</nav>
          <div className="row end"><Clock />{(tab.id === 'habitos' || tab.id === 'inicio') && !settings && <button className="round lit" aria-label="Nuevo hábito" onClick={() => setEdit({ h: null })}><Plus size={19} /></button>}
            {tab.id === 'metas' && !settings && <button className="round lit" aria-label="Nueva meta" onClick={() => setGoal({ g: null })}><Plus size={19} /></button>}
            <Link tab="ajustes" className="round" aria-label="Ajustes" aria-current={settings ? 'page' : undefined}><Gear size={18} /></Link></div>
        </header>
        <main id="main" tabIndex={-1} data-calm={!settings && (tab.id === 'inicio' || tab.id === 'habitos')}>
          {host.notice}
          {error && <p className="banner" role="alert">{error}</p>}
          <div className="top">{key !== 'inicio/resumen' || settings ? <h1>{settings ? 'Ajustes' : sub.label}</h1> : null}
            {!settings && <nav className="subs" aria-label={`Secciones de ${tab.label}`}>{tab.subs.map((s) => <Link key={s.id} tab={tab.id} sub={s.id} aria-current={s.id === sub.id ? 'page' : undefined}>{s.label}</Link>)}</nav>}</div>
          {settings ? <Settings /> : screens[key] ?? <Planned sub={sub} />}
        </main>
        <nav className="dock" aria-label="Principal">
          {TABS.map((t) => { const I = tabIcons[t.id]; return <Link key={t.id} tab={t.id} aria-current={!settings && t.id === tab.id ? 'page' : undefined}><I size={22} strokeWidth={1.9} aria-hidden /><span>{t.label}</span></Link>; })}
        </nav>
        <div className="toast-area">{timer && <TimerBar key={timer.endsAt} timer={timer} onEnd={() => setTimer(null)} />}<div role="status">{msg && <div className="toast" key={msg.n}><span>{msg.text}</span>{msg.undo && <button onClick={() => { msg.undo!(); setMsg(null); }}>Deshacer</button>}</div>}</div></div>
        {open && !edit && <HabitSheet key={open} id={open} onClose={() => setOpen(null)} />}
        {goal && <GoalSheet key={goal.g?.id ?? 'nueva'} goal={goal.g} seed={goal.seed} onClose={() => setGoal(null)} />}
        {edit && <HabitForm habit={edit.h} onClose={() => { setEdit(null); }} />}
      </div>
    </UiContext.Provider>
  );
}

function Clock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 10_000); return () => clearInterval(t); }, []);
  return <time className="mono clock">{now.toLocaleTimeString('es-MX', { hour: 'numeric', minute: '2-digit' })}</time>;
}

/** Cinco arcos, uno por pestaña. */
export function Mark({ size = 34 }: { size?: number }) {
  const c = 2 * Math.PI * 12;
  return (
    <svg className="logo" width={size} height={size} viewBox="0 0 40 40" aria-hidden><rect width="40" height="40" rx="11" fill="var(--glow)" />
      <g fill="none" stroke="var(--pill)" strokeWidth="4.6" strokeLinecap="round" transform="rotate(-90 20 20)">{[0, 1, 2, 3, 4].map((i) => <circle key={i} cx="20" cy="20" r="11" strokeDasharray={`${c * 0.085} 999`} strokeDashoffset={-i * ((2 * Math.PI * 11) / 5)} />)}</g></svg>
  );
}
