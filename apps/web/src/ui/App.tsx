'use client';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Plus, Settings as Gear } from 'lucide-react';
import { formatDay, greeting, openSubs, resolveRoute, TABS, usedFiles, type Goal, type Habit, type Store } from '@habitos/core';
import { Link, logIndex, UiContext, useStoreState, useToday, type Host, type Ui } from './context';
import { HabitForm, HabitSheet } from './HabitDialogs';
import { tabIcons } from './icons';
import { GoalMap } from './GoalMap';
import { Goals, GoalSheet } from './Goals';
import { Home } from './panels';
import { QuickSheet } from './Quick';
import { Planned, MyHabits, Stats } from './screens';
import { TimerBar, type Timing } from './Routines';
import { Settings } from './Settings';
import { Journal } from './Journal';
import { Emotions, Health } from './Wellness';
import { cleanPhotos } from './photos';
import { canConnect, resume, vaultLink } from './vault';
import { Vision } from './Vision';
import { Wheel } from './Wheel';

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
  const [quick, setQuick] = useState(false);
  const compose = useRef<false | 'text' | 'ink'>(false), [composed, setComposed] = useState(0);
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
  // Obsidian se pone al día al abrir y cada vez que se vuelve a la app.
  useEffect(() => {
    if (!host.files || !canConnect()) return;
    const link = vaultLink(store), sync = () => { if (document.visibilityState === 'visible') void resume(link); };
    sync(); addEventListener('focus', sync); document.addEventListener('visibilitychange', sync);
    return () => { removeEventListener('focus', sync); document.removeEventListener('visibilitychange', sync); };
  }, [host.files, store]);
  useEffect(() => { document.getElementById('main')?.scrollTo(0, 0); window.scrollTo(0, 0); }, [tab.id, sub.id, settings]);

  const ui = useMemo<Ui>(() => ({
    host, store, state, idx: logIndex(state), today,
    openHabit: setOpen, editHabit: (h) => setEdit({ h }), editGoal: (g, seed) => setGoal({ g, seed }),
    startTimer: (habitId, minutes) => setTimer({ habitId, minutes, endsAt: Date.now() + minutes * 60_000 }),
    openQuick: () => setQuick(true), startEntry: (how = 'text') => { compose.current = how; setComposed((n) => n + 1); host.go('diario', 'entradas'); },
    toast: (text, undo) => setMsg({ text, undo, n: Date.now() }),
  }), [host, store, state, today]);

  const key = `${tab.id}/${sub.id}`;
  const screens: Record<string, React.ReactNode> = {
    'inicio/resumen': <Home />,
    'habitos/hoy': <MyHabits />, 'habitos/estadisticas': <Stats />,
    'metas/objetivos': <Goals />, 'metas/mapa': <GoalMap />, 'metas/vision': <Vision />,
    'bienestar/salud': <Health />, 'bienestar/emociones': <Emotions />, 'bienestar/rueda': <Wheel />,
    'diario/entradas': <Journal key={`e${composed}`} mode="entries" compose={compose} />, 'diario/fotografias': <Journal key="p" mode="photos" />, 'diario/favoritos': <Journal key="f" mode="favorites" />, 'diario/lugares': <Journal key="m" mode="places" />,
  };
  const error = store.saveError(), heading = settings ? 'Ajustes' : tab.label;
  const top = useRef<HTMLHeadingElement>(null), [small, setSmall] = useState(false);
  useEffect(() => { const h = top.current; if (!h) return; const o = new IntersectionObserver(([x]) => setSmall(!x!.isIntersecting && x!.boundingClientRect.top < 60), { rootMargin: '-46px 0px 0px' }); o.observe(h); return () => o.disconnect(); }, []);
  return (
    <UiContext.Provider value={ui}>
      <div className="shell">
        <a className="skip" href="#main" onClick={(e) => { e.preventDefault(); document.getElementById('main')?.focus(); }}>Ir al contenido</a>
        <aside className="side">
          <Link tab="inicio" className="brand" aria-label="Habitos, inicio"><Mark /><span>Habitos</span></Link>
          <nav aria-label="Principal">{TABS.map((t) => { const I = tabIcons[t.id]; return <Link key={t.id} tab={t.id} title={t.label} aria-current={!settings && t.id === tab.id ? 'page' : undefined}><I size={20} strokeWidth={1.6} aria-hidden /><span>{t.label}</span></Link>; })}</nav>
          <button className="btn accent" aria-label="Registrar o crear" onClick={() => setQuick(true)}><Plus size={18} /><span>Registrar</span></button>
          <Link tab="ajustes" title="Ajustes" aria-current={settings ? 'page' : undefined}><Gear size={20} strokeWidth={1.6} aria-hidden /><span>Ajustes</span></Link>
        </aside>
        <main id="main" tabIndex={-1}>
          {error && <p className="banner" role="alert">{error}</p>}
          <div className="navbar" data-on={small} aria-hidden>{heading}</div>
          <div className="top"><div><h1 ref={top}>{settings ? 'Ajustes' : key === 'inicio/resumen' ? `${greeting(new Date().getHours())}${state.settings.name && `, ${state.settings.name}`}` : tab.label}</h1>
            <p className="muted">{settings ? 'Tu perfil, la apariencia y tus datos.' : key === 'inicio/resumen' ? <span className="cap">{formatDay(today)}</span> : sub.hint}</p></div>
            <Link tab="ajustes" className="gear" aria-label="Ajustes"><Gear size={21} strokeWidth={1.6} /></Link>
            {!settings && openSubs(tab).length > 1 && <nav className="subs" aria-label={`Secciones de ${tab.label}`}>{openSubs(tab).map((s) => <Link key={s.id} tab={tab.id} sub={s.id} aria-current={s.id === sub.id ? 'page' : undefined}>{s.label}</Link>)}</nav>}</div>
          {settings ? <Settings /> : screens[key] ?? <Planned sub={sub} />}
          {host.notice}
        </main>
        <div className="dock-area"><nav className="dock" aria-label="Principal">
          {TABS.map((t) => { const I = tabIcons[t.id]; return <Link key={t.id} tab={t.id} aria-current={!settings && t.id === tab.id ? 'page' : undefined}><I size={23} strokeWidth={1.6} aria-hidden /><span>{t.label}</span></Link>; })}
        </nav><button className="add" aria-label="Registrar o crear" onClick={() => setQuick(true)}><Plus size={25} strokeWidth={1.8} /></button></div>
        <div className="toast-area">{timer && <TimerBar key={timer.endsAt} timer={timer} onEnd={() => setTimer(null)} />}<div role="status">{msg && <div className="toast" key={msg.n}><span>{msg.text}</span>{msg.undo && <button onClick={() => { msg.undo!(); setMsg(null); }}>Deshacer</button>}</div>}</div></div>
        {quick && <QuickSheet onClose={() => setQuick(false)} />}
        {open && !edit && <HabitSheet key={open} id={open} onClose={() => setOpen(null)} />}
        {goal && <GoalSheet key={goal.g?.id ?? 'nueva'} goal={goal.g} seed={goal.seed} onClose={() => setGoal(null)} />}
        {edit && <HabitForm habit={edit.h} onClose={() => { setEdit(null); }} />}
      </div>
    </UiContext.Provider>
  );
}

/** Una esfera con las primeras marcas encendidas. */
export function Mark({ size = 30 }: { size?: number }) {
  return <svg className="logo" width={size} height={size} viewBox="0 0 40 40" aria-hidden><g strokeWidth="2.6" strokeLinecap="round">{Array.from({ length: 12 }, (_, i) => <line key={i} x1="20" x2="20" y1="3" y2={i < 8 ? 11 : 8} stroke={i < 8 ? 'var(--glow)' : 'var(--ink3)'} transform={`rotate(${i * 30} 20 20)`} />)}</g></svg>;
}
