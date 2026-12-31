'use client';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { PanelLeft, Plus, Settings as Gear } from 'lucide-react';
import { paletteOf, dayProgress, formatDay, greeting, openSubs, resolveRoute, TABS, usedFiles, type Goal, type Habit, type Store, type Tab } from '@habitos/core';
import { Link, logIndex, UiContext, useStoreState, useToday, type Host, type Ui } from './context';
import { HabitForm, HabitSheet } from './HabitDialogs';
import { tabIcons } from './icons';
import { GoalMap } from './GoalMap';
import { Goals, GoalSheet } from './Goals';
import { Home } from './panels';
import { QuickSheet } from './Quick';
import { Planned, MyHabits, Stats } from './screens';
import { TimerBar, type Timing } from './Routines';
import { AsksDot } from './Friends';
import { Letters, useUnread } from './Letters';
import { Settings } from './Settings';
import { Journal, type Compose } from './Journal';
import { Emotions, Health } from './Wellness';
import { cleanPhotos } from './photos';
import { resumeDesktop } from './desktop';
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
  const compose = useRef<Compose>(false), [composed, setComposed] = useState(0);
  const settings = route[0] === 'ajustes';
  const { tab, sub } = resolveRoute(route[0], route[1]);
  const { theme, motion } = state.settings, palette = paletteOf(state.settings);

  useEffect(() => {
    const el = document.documentElement;
    el.dataset.mode = theme; el.dataset.palette = palette; el.dataset.motion = motion;
  }, [theme, motion, palette]);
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
    const d = host.desktop?.fs ? host.desktop : null; if (!d && (!host.files || !canConnect())) return;
    const link = vaultLink(store), sync = () => { if (document.visibilityState === 'visible') void (d ? resumeDesktop(link, d) : resume(link)); };
    sync(); addEventListener('focus', sync); document.addEventListener('visibilitychange', sync);
    return () => { removeEventListener('focus', sync); document.removeEventListener('visibilitychange', sync); };
  }, [host.files, host.desktop, store]);
  useEffect(() => { document.getElementById('main')?.scrollTo(0, 0); window.scrollTo(0, 0); }, [tab.id, sub.id, settings]);

  const ui = useMemo<Ui>(() => ({
    host, store, state, idx: logIndex(state), today,
    openHabit: setOpen, editHabit: (h) => setEdit({ h }), editGoal: (g, seed) => setGoal({ g, seed }),
    startTimer: (habitId, minutes) => setTimer({ habitId, minutes, endsAt: Date.now() + minutes * 60_000 }),
    openQuick: () => setQuick(true), startEntry: (how = 'text') => { compose.current = how; setComposed((n) => n + 1); host.go('diario', 'entradas'); },
    openEntry: (id) => { compose.current = { open: id }; setComposed((n) => n + 1); host.go('diario', 'entradas'); },
    toast: (text, undo) => setMsg({ text, undo, n: Date.now() }),
  }), [host, store, state, today]);

  const [wide, flip] = useSideBar();
  const key = `${tab.id}/${sub.id}`, now = dayProgress(state.habits, ui.idx, today, today);
  const screens: Record<string, React.ReactNode> = {
    'inicio/resumen': <Home />,
    'habitos/hoy': <MyHabits />, 'habitos/estadisticas': <Stats />,
    'metas/objetivos': <Goals />, 'metas/mapa': <GoalMap />, 'metas/vision': <Vision />,
    'bienestar/salud': <Health />, 'bienestar/emociones': <Emotions />, 'bienestar/rueda': <Wheel />,
    'diario/entradas': <Journal key={`e${composed}`} mode="entries" compose={compose} />, 'diario/fotografias': <Journal key="p" mode="photos" />, 'diario/favoritos': <Journal key="f" mode="favorites" />, 'diario/lugares': <Journal key="m" mode="places" />, 'diario/cartas': <Letters />, 'diario/recuerdos': <Journal key="r" mode="memories" />,
  };
  const error = store.saveError(), heading = settings ? 'Ajustes' : tab.label;
  const top = useRef<HTMLHeadingElement>(null), [small, setSmall] = useState(false);
  useEffect(() => { const h = top.current; if (!h) return; const o = new IntersectionObserver(([x]) => setSmall(!x!.isIntersecting && x!.boundingClientRect.top < 60), { rootMargin: '-46px 0px 0px' }); o.observe(h); return () => o.disconnect(); }, []);
  return (
    <UiContext.Provider value={ui}>
      <div className="shell" data-side={wide ? 'open' : undefined}>
        <a className="skip" href="#main" onClick={(e) => { e.preventDefault(); document.getElementById('main')?.focus(); }}>Ir al contenido</a>
        <aside className="side">
          <Link tab="inicio" className="brand" aria-label="Habitos, inicio"><Mark /><span><b>Habitos</b><small>Tu día, a la vista</small></span></Link>
          <nav aria-label="Principal">{TABS.map((t) => { const I = tabIcons[t.id]; return <Link key={t.id} tab={t.id} title={t.label} aria-current={!settings && t.id === tab.id ? 'page' : undefined}><I size={20} strokeWidth={1.6} aria-hidden /><span>{t.label}</span></Link>; })}</nav>
          <button className="btn accent" title="Registrar" aria-label="Registrar o crear" onClick={() => setQuick(true)}><Plus size={18} /><span>Registrar</span></button>
          {state.habits.length > 0 && <dl className="live"><dt>Hoy</dt><dd><i data-k="done" />Completados<b>{now.done}</b></dd><dd><i />Pendientes<b>{now.due.length - now.done}</b></dd></dl>}
          <button className="side-size" aria-expanded={wide} aria-label={wide ? 'Reducir la barra' : 'Ampliar la barra'} title={wide ? 'Reducir la barra' : 'Ampliar la barra'} onClick={flip}><PanelLeft size={19} strokeWidth={1.6} aria-hidden /><span>Reducir</span></button>
          <Link tab="ajustes" title="Ajustes" aria-label="Ajustes" className="to-settings" aria-current={settings ? 'page' : undefined}><i aria-hidden>{state.settings.name.trim() ? state.settings.name.trim().slice(0, 2).toUpperCase() : <Gear size={18} strokeWidth={1.6} />}</i><span><b>{state.settings.name.trim() || 'Ajustes'}</b>{state.settings.name.trim() && <small>Ajustes</small>}</span><AsksDot /></Link>
        </aside>
        <main id="main" tabIndex={-1}>
          {error && <p className="banner" role="alert">{error}</p>}
          <div className="navbar" data-on={small} aria-hidden>{heading}</div>
          <div className="top"><div><p className="crumb" aria-hidden>Habitos / {settings ? 'Ajustes' : openSubs(tab).length > 1 ? `${tab.label} / ${sub.label}` : tab.label}</p><h1 ref={top}>{settings ? 'Ajustes' : key === 'inicio/resumen' ? `${greeting(new Date().getHours())}${state.settings.name.trim() && `, ${state.settings.name.trim()}`}` : tab.label}</h1>
            <p className="muted">{settings ? 'Tu perfil, la apariencia y tus datos.' : key === 'inicio/resumen' ? <span className="cap">{formatDay(today)}</span> : sub.hint}</p>{!settings && key === 'inicio/resumen' && !state.settings.name.trim() && <Link tab="ajustes" className="linkish ask-name">¿Cómo te llamas?</Link>}</div>
            <Link tab="ajustes" className="gear"><span className="sr">Ajustes</span><Gear size={21} strokeWidth={1.6} /><AsksDot /></Link>
            {!settings && openSubs(tab).length > 1 && <Subs key={tab.id} tab={tab} at={sub.id} />}</div>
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

/** Las secciones de una pestaña. Si no caben se deslizan: la elegida queda a la vista y el borde se desvanece donde hay más. */
function Subs({ tab, at }: { tab: Tab; at: string }) {
  const box = useRef<HTMLElement>(null), n = useUnread(), list = openSubs(tab), [more, setMore] = useState('');
  const look = () => { const b = box.current; if (b) setMore(`${b.scrollLeft > 4 ? 'l' : ''}${b.scrollLeft + b.clientWidth < b.scrollWidth - 4 ? 'r' : ''}`); };
  useEffect(() => {
    const b = box.current, on = b?.querySelector<HTMLElement>('[aria-current]'); if (!b) return;
    if (on) b.scrollLeft = on.offsetLeft - (b.clientWidth - on.offsetWidth) / 2;
    const o = new ResizeObserver(look); o.observe(b); return () => o.disconnect();
  }, [at]);
  return <nav ref={box} className="subs" data-many={list.length > 5 || undefined} data-more={more || undefined} onScroll={look} aria-label={`Secciones de ${tab.label}`}>{list.map((s) => <Link key={s.id} tab={tab.id} sub={s.id} aria-current={s.id === at ? 'page' : undefined}>{s.label}{s.id === 'cartas' && n > 0 && <i><span aria-hidden>{n}</span><span className="sr">, {n} sin abrir</span></i>}</Link>)}</nav>;
}

/** La barra lateral empieza reducida a iconos. Ampliarla se recuerda en este dispositivo y solo aplica donde hay espacio. */
const SIDE = 'habitos.barra', ROOM = '(min-width:1081px)', sideSubs = new Set<() => void>();
let sideOpen: boolean | undefined;
const isWide = () => { if (sideOpen === undefined) try { sideOpen = localStorage.getItem(SIDE) === 'amplia'; } catch { sideOpen = false; } return sideOpen && matchMedia(ROOM).matches; };
function useSideBar(): [boolean, () => void] {
  const wide = useSyncExternalStore((f) => { const m = matchMedia(ROOM); sideSubs.add(f); m.addEventListener('change', f); return () => { sideSubs.delete(f); m.removeEventListener('change', f); }; }, isWide, () => false);
  return [wide, () => { sideOpen = !wide; try { localStorage.setItem(SIDE, sideOpen ? 'amplia' : 'reducida'); } catch { /* se recuerda solo mientras está abierta */ } sideSubs.forEach((f) => f()); }];
}

/** Tres columnas de puntos que suben, como la gráfica de Inicio. */
export function Mark({ size = 36 }: { size?: number }) {
  return <svg className="logo" width={size} height={size} viewBox="0 0 40 40" aria-hidden><rect width="40" height="40" rx="12" fill="var(--logo)" />{[1, 2, 3].flatMap((n, x) => Array.from({ length: n }, (_, y) => <circle key={`${x}${y}`} cx={12 + x * 8} cy={28 - y * 8} r="2.7" fill={x === 2 && y === 2 ? 'var(--lime)' : '#fff'} />))}</svg>;
}
