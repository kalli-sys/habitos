'use client';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Archive, ArchiveRestore, ChevronDown, Minus, Pause, Pencil, Play, Plus, SmilePlus, Trash2, X } from 'lucide-react';
import {
  addDays, AREA_IDS, areaNames, areaOf, consistency, isEmoji, nextText, ownCategories, ownKinds, pickEmoji, stepFor, unitChoices, formatDay, formatNumber, isBinary, kindInfo, ruleText, scheduleOn, startPicks, startText, statusNames, statusOn, streakOf,
  targetOn, targetText, valueOn, weekStart, withSchedule, withStart, type AreaId, type Habit, type HabitKind, type Rule,
} from '@habitos/core';
import { DayMark, StatusKey } from './charts';
import { useUi } from './context';
import { HabitIcon, habitIcons } from './icons';

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current; if (!d || d.open) return;
    // Al abrir, el navegador enfoca «Cerrar» y lo encierra en un aro. El foco va al título o, con teclado, al campo que lo pidió.
    const field = matchMedia('(pointer: fine)').matches && d.contains(document.activeElement) ? document.activeElement as HTMLElement : null;
    d.showModal(); (field ?? d.querySelector<HTMLElement>('header h2'))?.focus();
  }, []);
  // Solo cierra si el toque empezó fuera: el mismo toque que abre la hoja no debe cerrarla.
  const outside = useRef(false);
  // En el teléfono la hoja se cierra arrastrándola hacia abajo desde su encabezado.
  const from = useRef<{ y: number; t: number } | null>(null);
  const drag = {
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => { if (!matchMedia('(max-width: 719px)').matches || (e.target as HTMLElement).closest('button')) return; from.current = { y: e.clientY, t: e.timeStamp }; e.currentTarget.setPointerCapture(e.pointerId); ref.current!.dataset.drag = '1'; },
    onPointerMove: (e: React.PointerEvent) => { if (from.current) ref.current!.style.transform = `translateY(${Math.max(0, e.clientY - from.current.y)}px)`; },
    onPointerUp: (e: React.PointerEvent) => { const f = from.current, d = ref.current; if (!f || !d) return; from.current = null; delete d.dataset.drag; const y = e.clientY - f.y; if (y > 110 || (y > 30 && y / Math.max(1, e.timeStamp - f.t) > 0.6)) { d.style.transform = 'translateY(100%)'; setTimeout(() => d.close(), 180); } else d.style.transform = ''; },
    onPointerCancel: () => { from.current = null; if (ref.current) { delete ref.current.dataset.drag; ref.current.style.transform = ''; } },
  };
  return (
    <dialog ref={ref} className="sheet" aria-label={title} onClose={onClose} onPointerDown={(e) => { outside.current = e.target === ref.current; }} onClick={(e) => { if (e.target === ref.current && outside.current) ref.current?.close(); }}>
      <div className="sheet-in">
        <header {...drag}><i className="sheet-grab" aria-hidden /><h2 tabIndex={-1}>{title}</h2><button className="icon-btn" aria-label="Cerrar" onClick={() => ref.current?.close()}><X size={20} /></button></header>
        {children}
      </div>
    </dialog>
  );
}

export const streakText = (n: number, unit: string) => `${n} ${n === 1 ? { días: 'día', semanas: 'semana', meses: 'mes' }[unit] : unit}`;

/** Detalle de un hábito: registro de cualquier día, racha y acciones. */
export function HabitSheet({ id, onClose }: { id: string; onClose: () => void }) {
  const { state, idx, today, store, editHabit, toast } = useUi();
  const [day, setDay] = useState(today), [sure, setSure] = useState(false);
  const h = state.habits.find((x) => x.id === id);
  if (!h) return null;
  const s = streakOf(h, idx, today);
  const rate = consistency(h, idx, addDays(today, -29), today, today);
  const v = valueOn(h, idx, day);
  const target = targetOn(h, day);
  const first = addDays(weekStart(today), -28);
  const paused = h.pauses.find((p) => p.from <= today && today <= p.to);
  const st = statusOn(h, idx, day, today);
  const set = (n: number | null) => store.setDay(h.id, day, n);
  return (
    <Sheet title={h.name} onClose={onClose}>
      <div className="hs">
        <p className="muted">{[startText(h, today), ruleText(scheduleOn(h, today).rule), targetText(h, today), h.kindName, areaOf(h)].filter(Boolean).join(' · ')}</p>
        {h.motivation && <p className="why">{h.motivation}</p>}
        <dl className="trio">
          <div><dt>Racha actual</dt><dd>{streakText(s.current, s.unit)}</dd></div>
          <div><dt>Mejor racha</dt><dd>{streakText(s.best, s.unit)}</dd></div>
          <div><dt>Últimos 30 días</dt><dd>{rate.pct === null ? 'Sin datos' : `${rate.pct}%`}</dd></div>
        </dl>
        <div className="cal" role="group" aria-label="Elige un día para registrarlo o corregirlo">
          {['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((d, i) => <span key={i} aria-hidden>{d}</span>)}
          {Array.from({ length: 35 }, (_, i) => addDays(first, i)).map((d) => {
            const x = statusOn(h, idx, d, today);
            const off = d > today || d < h.start;
            return <button key={d} disabled={off} aria-pressed={d === day} aria-label={`${formatDay(d)}: ${statusNames[x]}`} onClick={() => setDay(d)}>
              <DayMark status={x} size={18} /><small>{Number(d.slice(8))}</small></button>;
          })}
        </div>
        <StatusKey only={['completed', 'partial', 'missed', 'rest', 'paused']} />
        {h.start <= today && <section className="dayedit">
          <div><b>{day === today ? 'Hoy' : formatDay(day)}</b><span className="muted">{statusNames[st]}</span></div>
          {isBinary(h.kind)
            ? <button className={v ? 'btn' : 'btn accent'} onClick={() => store.toggle(h, day, !v)}>{v ? 'Quitar registro' : h.kind === 'abstain' ? 'Lo cumplí' : 'Marcar completado'}</button>
            : <Amount key={`${day}:${v}`} h={h} value={v} target={target} onSet={set} />}
        </section>}
        <div className="row">
          <button className="btn" onClick={() => editHabit(h)}><Pencil size={17} />Editar</button>
          {paused
            ? <button className="btn" onClick={() => store.saveHabit({ ...h, pauses: h.pauses.flatMap((p) => p !== paused ? [p] : p.from < today ? [{ ...p, to: addDays(today, -1) }] : []) })}><Play size={17} />Reanudar</button>
            : <button className="btn" onClick={() => { store.saveHabit({ ...h, pauses: [...h.pauses, { from: today, to: '2999-12-31' }] }); toast(`${h.name} en pausa. Tu racha se conserva.`); }}><Pause size={17} />Pausar</button>}
          <button className="btn" onClick={() => {
            store.saveHabit({ ...h, archived: !h.archived });
            if (!h.archived) { toast(`${h.name} archivado`, () => store.saveHabit({ ...h, archived: false })); onClose(); }
          }}>{h.archived ? <><ArchiveRestore size={17} />Reactivar</> : <><Archive size={17} />Archivar</>}</button>
          {!sure && <button className="btn danger" onClick={() => setSure(true)}><Trash2 size={17} />Eliminar</button>}
        </div>
        {sure && <div className="form" role="alert"><p>¿Eliminar «{h.name}» y todo su historial?{!h.archived && ' Si solo quieres dejar de verlo, archívalo.'}</p>
          <div className="row"><button className="btn danger" onClick={() => { const before = store.getState(); store.removeHabit(h.id); toast(`${h.name} eliminado`, () => store.replace(before)); onClose(); }}>Sí, eliminar</button><button className="btn" onClick={() => setSure(false)}>Cancelar</button></div></div>}
      </div>
    </Sheet>
  );
}

function Amount({ h, value, target, onSet }: { h: Habit; value: number | undefined; target: number; onSet: (n: number | null) => void }) {
  const [text, setText] = useState(value === undefined ? '' : String(value));
  const n = Number(text.replace(',', '.'));
  const ok = text !== '' && Number.isFinite(n) && n >= 0 && n <= 1_000_000;
  return (
    <form className="amount" onSubmit={(e) => { e.preventDefault(); if (ok) onSet(n); }}>
      <button type="button" className="icon-btn" aria-label={`Restar ${h.step}`} disabled={!value} onClick={() => onSet(Math.max(0, (value ?? 0) - h.step))}><Minus size={18} /></button>
      <label><input id="day-amount" inputMode="decimal" value={text} placeholder="0" onChange={(e) => setText(e.target.value)} aria-label={`Cantidad en ${h.unit || 'unidades'}`} /><span>de {formatNumber(target)} {h.unit}</span></label>
      <button type="button" className="icon-btn" aria-label={`Sumar ${h.step}`} onClick={() => onSet((value ?? 0) + h.step)}><Plus size={18} /></button>
      <button className="btn accent" disabled={!ok || n === value}>Guardar</button>
      {value !== undefined && <button type="button" className="btn" onClick={() => onSet(null)}>Quitar registro</button>}
    </form>
  );
}

const DAYS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
const DAY_NAMES = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];

/** Opciones en una sola línea que se desliza, con la elegida a la vista. Con espacio de sobra se acomodan en varias. */
function Strip({ label, icons, children }: { label: string; icons?: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { const d = ref.current, on = d?.querySelector<HTMLElement>('[aria-pressed=true],[data-on=true]'); if (d && on) d.scrollLeft = on.offsetLeft - d.offsetLeft - d.clientWidth / 2 + on.offsetWidth / 2; }, []);
  return <div ref={ref} className={`slide-row${icons ? ' icons' : ''}`} role="group" aria-label={label}>{children}</div>;
}

/** Categorías de la app y las propias. Una nueva se escribe aquí mismo. */
export function CategoryPick({ area, category, onPick }: { area: AreaId; category?: string; onPick: (area: AreaId, category?: string) => void }) {
  const { state } = useUi(), [adding, setAdding] = useState(false), own = ownCategories(state);
  return <><Strip label="Categoría"><button type="button" className="chip" aria-pressed={adding} onClick={() => { setAdding(!adding); onPick('habits'); }}><Plus size={16} aria-hidden />Agregar</button>
    {own.map((n) => <button type="button" key={n} className="chip" aria-pressed={!adding && category === n} onClick={() => { setAdding(false); onPick('habits', n); }}>{n}</button>)}
    {AREA_IDS.map((a) => <button type="button" key={a} className="chip" aria-pressed={!adding && !category && area === a} onClick={() => { setAdding(false); onPick(a); }}>{areaNames[a]}</button>)}</Strip>
    {adding && <label className="field">Nombre de la categoría<input id="own-category" autoFocus maxLength={30} value={category ?? ''} placeholder="Familia" onChange={(e) => onPick('habits', e.target.value)} /></label>}</>;
}

const FREQS = [['daily', 'Diaria'], ['weekdays', 'Días fijos'], ['perWeek', 'Por semana'], ['perMonth', 'Por mes'], ['every', 'Cada…']] as const;

export function HabitForm({ habit, onClose }: { habit: Habit | null; onClose: () => void }) {
  const { state, store, today, toast } = useUi();
  const cur = habit && scheduleOn(habit, today);
  const [kind, setKind] = useState<HabitKind>(habit?.kind ?? 'check');
  const [name, setName] = useState(habit?.name ?? '');
  const [area, setArea] = useState<AreaId>(habit?.area ?? 'habits');
  const [category, setCategory] = useState(habit?.category), [kindName, setKindName] = useState(habit?.kindName), [naming, setNaming] = useState(false), kindsOwn = ownKinds(state.habits), [odd, setOdd] = useState(false);
  const [icon, setIcon] = useState(habit?.icon ?? 'check');
  const [unit, setUnit] = useState(habit?.unit ?? '');
  const [target, setTarget] = useState(habit && !isBinary(habit.kind) ? String(targetOn(habit, today)) : '');
  const [step, setStep] = useState(String(habit?.step ?? 1));
  const [auto, setAuto] = useState(!habit || isBinary(habit.kind));
  const [motivation, setMotivation] = useState(habit?.motivation ?? '');
  const [start, setStart] = useState(habit?.start ?? today);
  const [end, setEnd] = useState(habit?.end ?? '');
  const [freq, setFreq] = useState<Rule['type']>(cur?.rule.type ?? 'daily');
  const [days, setDays] = useState(cur?.rule.type === 'weekdays' ? cur.rule.days : [0, 1, 2, 3, 4]);
  const [times, setTimes] = useState(cur && 'times' in cur.rule ? cur.rule.times : 4);
  const [gap, setGap] = useState(cur?.rule.type === 'every' ? cur.rule.n : 3), [gapUnit, setGapUnit] = useState<'day' | 'week' | 'month'>(cur?.rule.type === 'every' ? cur.rule.unit : 'day');
  const [delta, setDelta] = useState(String(Math.abs(cur?.ramp?.delta ?? 5)));
  const [until, setUntil] = useState(String(cur?.ramp?.until ?? 60));
  const [error, setError] = useState(''), [open, setOpen] = useState('');
  const binary = isBinary(kind), ramped = kind === 'progressive' || kind === 'reduction';
  const num = (s: string) => Number(s.replace(',', '.'));
  /** Con una cantidad, un hábito de marcar pasa a medirse. Una meta que ya cuenta sus días lo impide. */
  const linked = habit && state.goals.find((g) => g.habitId === habit.id), canMeasure = binary && kind !== 'abstain', measured = canMeasure && !linked && target.trim() !== '', amounts = !binary || (canMeasure && !linked);
  function measure(t: string, u: string) { setTarget(t); setUnit(u); if (auto) setStep(String(stepFor(num(t), u.trim()))); }

  const rule: Rule = freq === 'daily' ? { type: 'daily' } : freq === 'weekdays' ? { type: 'weekdays', days: [...days].sort() } : freq === 'every' ? { type: 'every', n: gap, unit: gapUnit } : { type: freq, times: Math.min(times, freq === 'perWeek' ? 7 : 31) };
  function pickKind(k: HabitKind) {
    const i = kindInfo[k];
    setKind(k); setUnit(i.unit); setTarget(isBinary(k) ? '' : String(i.target)); setStep(String(i.step)); setAuto(true);
    if (k === 'frequency') { setFreq('perWeek'); setTimes(4); } else if (kind === 'frequency') setFreq('daily');
    if (k === 'progressive') setUntil('60'); if (k === 'reduction') setUntil('10');
  }
  /** Un tipo propio trae la forma de medir y las cantidades del último hábito que lo usó. */
  function pickOwn(h: Habit) {
    const s = scheduleOn(h, today);
    pickKind(h.kind); setKindName(h.kindName); setNaming(false); setUnit(h.unit); setTarget(isBinary(h.kind) ? '' : String(s.target)); setStep(String(h.step)); setAuto(false);
    if (s.ramp) { setDelta(String(Math.abs(s.ramp.delta))); setUntil(String(s.ramp.until)); }
  }
  function submit(e: React.FormEvent) {
    e.preventDefault();
    const goal = binary && !measured ? 1 : num(target);
    if (amounts && !measured && binary && unit.trim()) { setError('Escribe cuánto, o quita la unidad.'); setOpen('amount'); return; }
    if (!(goal > 0)) { setError('Escribe una cantidad mayor que cero.'); setOpen('amount'); return; }
    if (ramped && (kind === 'progressive' ? num(until) <= goal : num(until) >= goal)) {
      setError(kind === 'progressive' ? 'El objetivo final debe ser mayor que el inicial.' : 'El objetivo final debe ser menor que el inicial.'); return;
    }
    const ramp = ramped ? { delta: kind === 'progressive' ? Math.abs(num(delta)) : -Math.abs(num(delta)), everyWeeks: 1, until: num(until) } : undefined;
    const plan = { rule, target: goal, ...(ramp && { ramp }) };
    const base = { name, area, category: category?.trim() || undefined, kindName: kindName?.trim() || undefined, icon, kind: measured ? 'quantity' as const : kind, unit: binary && !measured ? '' : unit.trim(), step: binary && !measured ? 1 : num(step), motivation, end: end || undefined };
    try {
      if (habit) {
        const same = cur && JSON.stringify([cur.rule, targetOn(habit, today), cur.ramp]) === JSON.stringify([rule, goal, ramp]);
        const moved = withStart({ ...habit, ...base }, start);
        store.saveHabit(same ? moved : withSchedule(moved, plan, today));
      } else {
        store.saveHabit({ ...base, id: crypto.randomUUID(), start, schedules: [{ ...plan, from: start }], pauses: [], archived: false, updatedAt: '' });
      }
      const when = startText({ start }, today);
      toast(habit ? 'Cambios guardados' : `${name.trim()} agregado${when && `. ${when}`}`);
      onClose();
    } catch (err) { setError((err as Error).message); }
  }
  const short = (d: string) => formatDay(d, { day: 'numeric', month: 'short', ...(d.slice(0, 4) !== today.slice(0, 4) && { year: 'numeric' }) });
  /** Un renglón dice lo elegido; al tocarlo se abre para cambiarlo y se cierra el anterior. */
  const row = (id: string, label: string, value: string, body: ReactNode) => <section data-open={open === id}>
    <button type="button" className="opt" aria-expanded={open === id} onClick={() => setOpen(open === id ? '' : id)}><b>{label}</b><span>{value}</span><ChevronDown size={18} aria-hidden /></button>
    {open === id && <div className="opt-in">{body}</div>}</section>;
  return (
    <Sheet title={habit ? 'Editar hábito' : 'Nuevo hábito'} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <div className="h-top"><button type="button" className="h-icon" aria-label="Cambiar icono" aria-expanded={open === 'icon'} onClick={() => setOpen(open === 'icon' ? '' : 'icon')}><HabitIcon name={icon} size={24} /></button>
          <label className="field">Nombre<input id="h-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder={kindInfo[kind].example} autoFocus={!habit} /></label></div>
        {open === 'icon' && <div className="h-icons"><Strip label="Icono" icons>
          <label className="chip emo-pick" data-on={isEmoji(icon)}><input className="emo-in" aria-label="Emoji de tu teclado" autoComplete="off" value={isEmoji(icon) ? icon : ''} onChange={(e) => { const x = pickEmoji(e.target.value, icon); setOdd(!x && e.target.value !== ''); if (x) setIcon(x); else if (!e.target.value) setIcon('check'); }} /><SmilePlus size={20} strokeWidth={1.9} aria-hidden /></label>
          {Object.entries(habitIcons).map(([k, { label }]) => <button type="button" key={k} className="chip" aria-label={label} aria-pressed={icon === k} onClick={() => { setIcon(k); setOdd(false); }}><HabitIcon name={k} /></button>)}</Strip>
          <p className="hint" aria-live="polite">{odd ? 'Eso no es un emoji. Cambia al teclado de emojis y elige uno.' : 'En la carita puedes poner cualquier emoji de tu teclado.'}</p></div>}
        <div className="opts">
          {!habit && row('kind', 'Tipo', kindName?.trim() || kindInfo[kind].label, <>
            <Strip label="Tipo"><button type="button" className="chip" aria-pressed={naming} onClick={() => { setNaming(!naming); setKindName(undefined); }}><Plus size={16} aria-hidden />Agregar</button>
              {kindsOwn.map((h) => <button type="button" key={h.id} className="chip" aria-pressed={!naming && kindName === h.kindName} onClick={() => pickOwn(h)}>{h.kindName}</button>)}
              {(Object.keys(kindInfo) as HabitKind[]).map((k) => <button type="button" key={k} className="chip" aria-pressed={kind === k && (naming || !kindName)} onClick={() => { pickKind(k); if (!naming) setKindName(undefined); }}>{kindInfo[k].label}</button>)}</Strip>
            {naming && <label className="field">Nombre del tipo<input id="own-kind" autoFocus maxLength={30} value={kindName ?? ''} placeholder="Reto" onChange={(e) => setKindName(e.target.value)} /></label>}
            <p className="hint" aria-live="polite">{naming && `Se mide como ${kindInfo[kind].label}; elige otra forma si va mejor. `}{kindInfo[kind].about} Ejemplo: {kindInfo[kind].example.toLowerCase()}.</p></>)}
          {(amounts || canMeasure) && row('amount', 'Cantidad', linked && canMeasure ? 'Suma días a tu meta' : target.trim() ? `${kind === 'limit' ? 'máximo ' : ''}${target} ${ramped ? `a ${until} ` : ''}${unit}`.trim() : 'Solo marcar', amounts ? <>
            <div className="h-three"><label className="field">{kind === 'limit' ? 'Máximo' : ramped ? 'Al inicio' : 'Por día'}<input id="h-target" inputMode="decimal" value={target} placeholder={binary ? '20' : undefined} onChange={(e) => measure(e.target.value, unit)} /></label>
              <label className="field">Unidad<input id="h-unit" value={unit} maxLength={20} placeholder="páginas" onChange={(e) => measure(target, e.target.value)} /></label>
              {(!binary || measured) && <label className="field">Por toque<input id="h-step" inputMode="decimal" value={step} onChange={(e) => { setStep(e.target.value); setAuto(false); }} /></label>}</div>
            <Strip label="Unidades comunes">{unitChoices(state.habits).map((u) => <button type="button" key={u} className="chip" aria-pressed={unit.trim() === u} onClick={() => measure(target, unit.trim() === u ? '' : u)}>{u}</button>)}</Strip>
            {ramped && <div className="h-three"><label className="field">{kind === 'progressive' ? 'Sube por semana' : 'Baja por semana'}<input id="h-delta" inputMode="decimal" value={delta} onChange={(e) => setDelta(e.target.value)} /></label>
              <label className="field">Hasta llegar a<input id="h-until" inputMode="decimal" value={until} onChange={(e) => setUntil(e.target.value)} /></label></div>}
            {binary && !measured && <p className="hint">Déjalo vacío si solo quieres marcarlo como hecho.</p>}</>
            : <p className="hint">Este hábito suma días a tu meta «{linked?.name}». Para ponerle cantidad, primero quítalo de esa meta.</p>)}
          {row('freq', 'Frecuencia', freq === 'weekdays' && !days.length ? 'Elige los días' : ruleText(rule), <>
            <Strip label="Frecuencia">{FREQS.map(([k, l]) => <button type="button" key={k} className="chip" aria-pressed={freq === k} onClick={() => setFreq(k)}>{l}</button>)}</Strip>
            {freq === 'weekdays' && <div className="chips week">{DAYS.map((d, i) => <button type="button" key={i} className="chip" aria-label={DAY_NAMES[i]} aria-pressed={days.includes(i)}
              onClick={() => setDays((x) => x.includes(i) ? x.filter((y) => y !== i) : [...x, i])}>{d}</button>)}</div>}
            {(freq === 'perWeek' || freq === 'perMonth') && <div className="stepper">
              <button type="button" className="icon-btn" aria-label="Menos veces" disabled={times <= 1} onClick={() => setTimes(times - 1)}><Minus size={18} /></button>
              <output>{ruleText(rule)}</output>
              <button type="button" className="icon-btn" aria-label="Más veces" disabled={times >= (freq === 'perWeek' ? 7 : 31)} onClick={() => setTimes(times + 1)}><Plus size={18} /></button></div>}
            {freq === 'every' && <><div className="h-every"><div className="stepper"><button type="button" className="icon-btn" aria-label="Más seguido" disabled={gap <= 1} onClick={() => setGap(gap - 1)}><Minus size={18} /></button>
              <output aria-label={ruleText(rule)}>{gap}</output>
              <button type="button" className="icon-btn" aria-label="Menos seguido" disabled={gap >= 365} onClick={() => setGap(gap + 1)}><Plus size={18} /></button></div>
              {([['day', 'Días'], ['week', 'Semanas'], ['month', 'Meses']] as const).map(([k, l]) => <button type="button" key={k} className="chip" aria-pressed={gapUnit === k} onClick={() => setGapUnit(k)}>{l}</button>)}</div>
              {start && <p className="hint">{nextText(rule, start, today)}. Se cuenta desde el día de inicio.</p>}</>}
            {habit && <p className="hint">Los cambios de frecuencia y cantidad valen desde hoy. Tu historial se conserva.</p>}</>)}
          {row('start', 'Empieza', `${start === today ? 'Hoy' : start ? short(start) : 'Elige el día'}${end ? `, hasta el ${short(end)}` : ''}`, <>
            <Strip label="¿Cuándo empieza?">{startPicks(today).map(([d, l]) => <button type="button" key={d} className="chip" aria-pressed={start === d} onClick={() => setStart(d)}>{l}</button>)}</Strip>
            <div className="h-three"><label className="field">Inicio<input id="h-start" type="date" required value={start} onChange={(e) => setStart(e.target.value)} /></label>
              <label className="field">Fin (opcional)<input id="h-end" type="date" value={end} min={start} onChange={(e) => setEnd(e.target.value)} /></label></div>
            <p className="hint">{habit && start > habit.start ? 'Lo que registraste antes de esa fecha se conserva, pero ya no cuenta.' : 'Antes de esa fecha no aparece en tu día ni afecta tu racha.'}</p></>)}
          {row('area', 'Categoría', areaOf({ area, category: category?.trim() }), <CategoryPick area={area} category={category} onPick={(a, c) => { setArea(a); setCategory(c); }} />)}
          {row('why', 'Motivo', motivation.trim() || 'Opcional', <label className="field">¿Por qué te importa?<textarea id="h-why" rows={2} maxLength={500} value={motivation} onChange={(e) => setMotivation(e.target.value)} /></label>)}
        </div>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn accent wide">{habit ? 'Guardar cambios' : 'Crear hábito'}</button>
      </form>
    </Sheet>
  );
}
