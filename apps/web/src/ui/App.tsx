'use client';
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { Plus, Settings as Gear } from 'lucide-react';
import { formatDay, resolveRoute, TABS, type Habit, type Store } from '@habitos/core';
import { areaVar } from './charts';
import { Link, logIndex, UiContext, useStoreState, useToday, type Host, type Ui } from './context';
import { HabitForm, HabitSheet } from './HabitDialogs';
import { tabIcons } from './icons';
import { Activity, All, Home, Planned, Stats, Today } from './screens';
import { Settings } from './Settings';

const noop = () => () => {};

/** Espera a estar en el navegador: los datos viven en el dispositivo y el servidor no los conoce. */
export function App(props: { host: Host; route: [string?, string?] }) {
  const ready = useSyncExternalStore(noop, () => true, () => false);
  return ready ? <Ready {...props} /> : <div className="boot" role="status">Cargando…</div>;
}

const greeting = (name: string) => {
  const h = new Date().getHours();
  const g = h < 5 ? 'Buenas noches' : h < 12 ? 'Buenos días' : h < 19 ? 'Buenas tardes' : 'Buenas noches';
  return name ? `${g}, ${name}` : g;
};

function Ready({ host, route }: { host: Host; route: [string?, string?] }) {
  const store: Store = host.getStore();
  const state = useStoreState(store);
  const today = useToday();
  const [open, setOpen] = useState<string | null>(null);
  const [edit, setEdit] = useState<{ h: Habit | null } | null>(null);
  const [msg, setMsg] = useState<{ text: string; undo?: () => void; n: number } | null>(null);
  const settings = route[0] === 'ajustes';
  const { tab, sub } = resolveRoute(route[0], route[1]);
  const { theme, motion, name } = state.settings;

  useEffect(() => {
    const el = document.documentElement;
    el.dataset.mode = theme; el.dataset.motion = motion;
  }, [theme, motion]);
  useEffect(() => { if (!msg) return; const t = setTimeout(() => setMsg(null), 6000); return () => clearTimeout(t); }, [msg]);
  useEffect(() => {
    const sync = (e: StorageEvent) => { if (e.key?.startsWith('habitos.state')) store.reload(); };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, [store]);
  useEffect(() => { document.getElementById('main')?.scrollTo(0, 0); window.scrollTo(0, 0); }, [tab.id, sub.id, settings]);

  const ui = useMemo<Ui>(() => ({
    host, store, state, idx: logIndex(state), today,
    openHabit: setOpen, editHabit: (h) => setEdit({ h }),
    toast: (text, undo) => setMsg({ text, undo, n: Date.now() }),
  }), [host, store, state, today]);

  const key = `${tab.id}/${sub.id}`;
  const screens: Record<string, React.ReactNode> = {
    'inicio/resumen': <Home />, 'inicio/actividad': <Activity />,
    'habitos/hoy': <Today />, 'habitos/todos': <All />, 'habitos/estadisticas': <Stats />,
  };
  const error = store.saveError();
  return (
    <UiContext.Provider value={ui}>
      <div className="shell">
        <a className="skip" href="#main" onClick={(e) => { e.preventDefault(); document.getElementById('main')?.focus(); }}>Ir al contenido</a>
        <nav className="side" aria-label="Principal">
          <Link tab="inicio" className="brand"><Mark />Habitos</Link>
          {TABS.map((t) => { const I = tabIcons[t.id]; const on = !settings && t.id === tab.id; return (
            <div key={t.id} style={{ '--c': areaVar(t.area) } as React.CSSProperties}>
              <Link tab={t.id} className="side-tab" aria-current={on ? 'page' : undefined}><I size={19} strokeWidth={1.9} aria-hidden />{t.label}</Link>
              {on && <ul>{t.subs.map((s) => <li key={s.id}><Link tab={t.id} sub={s.id} aria-current={s.id === sub.id ? 'page' : undefined}>{s.label}</Link></li>)}</ul>}
            </div>); })}
          <Link tab="ajustes" className="side-tab end" aria-current={settings ? 'page' : undefined}><Gear size={19} strokeWidth={1.9} aria-hidden />Ajustes</Link>
        </nav>
        <main id="main" tabIndex={-1} style={{ '--c': areaVar(tab.area) } as React.CSSProperties}>
          {host.notice}
          {error && <p className="banner" role="alert">{error}</p>}
          <header className="top">
            <div><h1>{settings ? 'Ajustes' : key === 'inicio/resumen' ? greeting(name) : tab.label}</h1>
              {!settings && tab.id === 'inicio' && <p className="muted cap">{formatDay(today)}</p>}</div>
            <div className="row">
              {!settings && (tab.id === 'habitos' || tab.id === 'inicio') && <button className="btn new" onClick={() => setEdit({ h: null })}><Plus size={18} /><span>Nuevo hábito</span></button>}
              <Link tab="ajustes" className="icon-btn only-phone" aria-label="Ajustes"><Gear size={20} /></Link>
            </div>
          </header>
          {!settings && <div className="subs only-phone" role="navigation" aria-label={`Secciones de ${tab.label}`}>{tab.subs.map((s) => <Link key={s.id} tab={tab.id} sub={s.id} aria-current={s.id === sub.id ? 'page' : undefined}>{s.label}</Link>)}</div>}
          {!settings && tab.id !== 'inicio' && <h2 className="subtitle">{sub.label}</h2>}
          {settings ? <Settings /> : screens[key] ?? <Planned sub={sub} color={areaVar(tab.area)} />}
        </main>
        <nav className="dock" aria-label="Principal">
          {TABS.map((t) => { const I = tabIcons[t.id]; return <Link key={t.id} tab={t.id} style={{ '--c': areaVar(t.area) } as React.CSSProperties} aria-current={!settings && t.id === tab.id ? 'page' : undefined}><I size={22} strokeWidth={1.9} aria-hidden /><span>{t.label}</span></Link>; })}
        </nav>
        <div className="toast-area" role="status">{msg && <div className="toast" key={msg.n}><span>{msg.text}</span>{msg.undo && <button onClick={() => { msg.undo!(); setMsg(null); }}>Deshacer</button>}</div>}</div>
        {open && !edit && <HabitSheet key={open} id={open} onClose={() => setOpen(null)} />}
        {edit && <HabitForm habit={edit.h} onClose={() => { setEdit(null); }} />}
      </div>
    </UiContext.Provider>
  );
}

export function Mark({ size = 28 }: { size?: number }) {
  const c = 2 * Math.PI * 19;
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden>
      <g fill="none" strokeWidth="8" strokeLinecap="round" transform="rotate(-90 32 32)">
        {TABS.map((t, i) => <circle key={t.id} cx="32" cy="32" r="22" stroke={areaVar(t.area)} strokeDasharray={`${c * 0.12} 999`} strokeDashoffset={-i * ((2 * Math.PI * 22) / 5)} />)}
      </g>
    </svg>
  );
}
