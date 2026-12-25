import { describe, expect, it } from 'vitest';
import {
  addDays, areaColors, AREA_IDS, consistency, contrast, createStore, credentialsSchema, dayOf, emptyState, indexLogs, resolveRoute,
  sampleState, stateSchema, statusOn, streakOf, surfaces, TABS, targetOn, weekday, withSchedule, activeDayStreak,
  goalProgress, parseQuick, latestWheel, routineToday, moveItem, inkPath, strokeNear, turn, moveTo, boardPhotos, type Board, type BoardItem, DEFAULT_WIDGETS, type Goal, type Habit, type KeyValue, type Log, type Rule,
} from '../src';

const today = '2026-12-24'; // jueves
let n = 0;
const uuid = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;
const habit = (p: Partial<Habit> & { rule?: Rule; target?: number } = {}): Habit => {
  const { rule = { type: 'daily' }, target = 1, ...rest } = p;
  const start = rest.start ?? '2026-12-01';
  return { id: uuid(), name: 'X', motivation: '', icon: 'check', area: 'habits', kind: 'check', unit: '', step: 1, start,
    schedules: [{ from: start, rule, target }], pauses: [], archived: false, updatedAt: '', ...rest };
};
const logs = (h: Habit, days: string[], value = 1) =>
  indexLogs(days.map((day): Log => ({ id: uuid(), habitId: h.id, day, value, at: '', updatedAt: '' })));
const range = (a: string, b: string) => { const r = []; for (let d = a; d <= b; d = addDays(d, 1)) r.push(d); return r; };

describe('fechas', () => {
  it('usa el día local, no el de UTC', () => expect(dayOf(new Date(2026, 11, 24, 23, 30))).toBe('2026-12-24'));
  it('cruza año bisiesto y cambios de horario', () => {
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(range('2026-01-01', '2026-12-31')).toHaveLength(365);
  });
  it('la semana empieza en lunes', () => { expect(weekday('2026-12-21')).toBe(0); expect(weekday('2026-12-27')).toBe(6); });
});

describe('rachas', () => {
  it('lo pendiente de hoy no rompe la racha y los días futuros no cuentan', () => {
    const h = habit(); const idx = logs(h, range('2026-12-10', '2026-12-23'));
    expect(streakOf(h, idx, today)).toEqual({ current: 14, best: 14, unit: 'días' });
    expect(statusOn(h, idx, today, today)).toBe('pending');
    expect(statusOn(h, idx, '2026-12-25', today)).toBe('none');
  });
  it('un día sin cumplir la rompe y se conserva la mejor', () => {
    const h = habit(); const idx = logs(h, [...range('2026-12-01', '2026-12-12'), ...range('2026-12-20', today)]);
    expect(streakOf(h, idx, today)).toMatchObject({ current: 5, best: 12 });
  });
  it('los descansos programados no la rompen', () => {
    const h = habit({ rule: { type: 'weekdays', days: [0, 1, 2, 3, 4] }, start: '2026-12-14' });
    const idx = logs(h, range('2026-12-14', today).filter((d) => weekday(d) < 5));
    expect(streakOf(h, idx, today).current).toBe(9);
    expect(statusOn(h, idx, '2026-12-19', today)).toBe('rest');
    expect(consistency(h, idx, '2026-12-01', today, today).pct).toBe(100);
  });
  it('las pausas no la rompen', () => {
    const h = habit({ pauses: [{ from: '2026-12-11', to: '2026-12-15' }] });
    const idx = logs(h, [...range('2026-12-01', '2026-12-10'), ...range('2026-12-16', today)]);
    expect(streakOf(h, idx, today).current).toBe(19);
    expect(statusOn(h, idx, '2026-12-12', today)).toBe('paused');
  });
  it('un hábito semanal se evalúa por semana', () => {
    const h = habit({ kind: 'frequency', rule: { type: 'perWeek', times: 3 }, start: '2026-11-30' });
    const idx = logs(h, ['2026-11-30', '2026-12-02', '2026-12-05', '2026-12-08', '2026-12-09', '2026-12-13', '2026-12-14', '2026-12-16', '2026-12-18', '2026-12-21']);
    expect(streakOf(h, idx, today)).toEqual({ current: 3, best: 3, unit: 'semanas' });
    expect(statusOn(h, idx, '2026-12-01', today)).toBe('rest');
    expect(consistency(h, idx, '2026-11-30', today, today)).toMatchObject({ done: 9, due: 9 });
  });
  it('una semana incumplida rompe la racha semanal y una pausada no', () => {
    const base = { kind: 'frequency' as const, rule: { type: 'perWeek' as const, times: 2 }, start: '2026-11-30' };
    const days = ['2026-11-30', '2026-12-01', '2026-12-14', '2026-12-15'];
    const a = habit(base); expect(streakOf(a, logs(a, days), today).current).toBe(1);
    const b = habit({ ...base, pauses: [{ from: '2026-12-07', to: '2026-12-13' }] }); expect(streakOf(b, logs(b, days), today).current).toBe(2);
  });
  it('racha general: días con algo cumplido', () => {
    const h = habit(); expect(activeDayStreak([h], logs(h, range('2026-12-20', '2026-12-23')), today).current).toBe(4);
  });
});

describe('objetivos y tipos', () => {
  it('distingue parcial y completo, y suma registros del día', () => {
    const h = habit({ kind: 'quantity', target: 20 });
    expect(statusOn(h, logs(h, [today], 10), today, today)).toBe('partial');
    expect(statusOn(h, logs(h, [today, today], 10), today, today)).toBe('completed');
  });
  it('un límite se cumple por debajo y exige registro', () => {
    const h = habit({ kind: 'limit', target: 30 });
    expect(statusOn(h, logs(h, [today], 0), today, today)).toBe('completed');
    expect(statusOn(h, logs(h, [today], 31), today, today)).toBe('missed');
    expect(statusOn(h, logs(h, []), '2026-12-20', today)).toBe('missed');
  });
  it('el objetivo progresivo avanza y se detiene en su tope', () => {
    const h = habit({ kind: 'progressive' });
    h.schedules = [{ from: '2026-12-01', rule: { type: 'daily' }, target: 20, ramp: { delta: 5, everyWeeks: 1, until: 30 } }];
    expect(['2026-12-01', '2026-12-08', '2026-12-24'].map((d) => targetOn(h, d))).toEqual([20, 25, 30]);
  });
  it('cambiar la frecuencia conserva el historial', () => {
    const h = habit({ kind: 'quantity', target: 10 }); const idx = logs(h, range('2026-12-01', '2026-12-23'), 10);
    const h2 = withSchedule(h, { rule: { type: 'daily' }, target: 50 }, today);
    expect(statusOn(h2, idx, '2026-12-23', today)).toBe('completed');
    expect(targetOn(h2, today)).toBe(50);
    expect(withSchedule(h2, { rule: { type: 'daily' }, target: 60 }, today).schedules).toHaveLength(2);
  });
});

describe('almacén', () => {
  const kv = (): KeyValue & { m: Map<string, string> } => { const m = new Map<string, string>(); return { m, get: (k) => m.get(k) ?? null, set: (k, v) => { m.set(k, v); } }; };
  it('guarda, recupera, borra y deshace', () => {
    const s = kv(); const a = createStore(s, { uuid }); const h = habit(); a.saveHabit(h);
    const l = a.addLog(h.id, today, 1); a.removeLog(l.id);
    expect(indexLogs(a.getState().logs).size).toBe(0);
    a.restoreLog(l.id);
    expect(indexLogs(createStore(s, { uuid }).getState().logs).get(h.id)?.get(today)).toBe(1);
  });
  it('marcar dos veces no duplica', () => {
    const a = createStore(kv(), { uuid }); const h = habit(); a.saveHabit(h); a.toggle(h, today, true); a.toggle(h, today, true);
    expect(indexLogs(a.getState().logs).get(h.id)?.get(today)).toBe(1);
  });
  it('avisa si no puede guardar', () => {
    const a = createStore({ get: () => null, set: () => { throw new Error('lleno'); } }, { uuid }); a.saveHabit(habit());
    expect(a.saveError()).toMatch(/No se pudo guardar/);
  });
  it('conserva una copia si lo guardado es ilegible', () => {
    const s = kv(); s.m.set('habitos.state', '{roto'); const a = createStore(s, { uuid });
    expect(a.getState()).toEqual(emptyState()); expect(s.m.get('habitos.state.recuperacion')).toBe('{roto'); expect(a.saveError()).toBeTruthy();
  });
  it('rechaza hábitos sin nombre', () => expect(() => createStore(kv(), { uuid }).saveHabit(habit({ name: '  ' }))).toThrow('Escribe un nombre'));
  it('los datos de ejemplo son válidos', () => expect(stateSchema.safeParse(sampleState(today)).success).toBe(true));
});

describe('identidad y navegación', () => {
  it('hay exactamente cinco pestañas y una ruta desconocida lleva a Inicio', () => {
    expect(TABS.map((t) => t.label)).toEqual(['Inicio', 'Hábitos', 'Metas', 'Bienestar', 'Diario']);
    expect(resolveRoute('nada').tab.id).toBe('inicio'); expect(resolveRoute('metas', 'nada').sub.id).toBe('objetivos');
  });
  it('contraste: textos 4.5 y color de módulo 3 sobre tarjeta, en ambos temas', () => {
    for (const t of ['dark', 'light'] as const) {
      const s = surfaces[t];
      for (const ink of [s.ink, s.ink2, s.ink3]) for (const bg of [s.bg, s.card, s.raised]) expect(contrast(ink, bg)).toBeGreaterThanOrEqual(4.5);
      for (const [a, b] of [[s.label, s.card], [s.onPill, s.pill], [s.onAccent, s.glow], [s.glow, s.card]] as const) expect(contrast(a, b)).toBeGreaterThanOrEqual(4.5);
      for (const a of AREA_IDS) { expect(contrast(areaColors[t][a], s.card)).toBeGreaterThanOrEqual(3); expect(contrast(s.onAccent, areaColors[t][a])).toBeGreaterThanOrEqual(4.5); }
    }
  });
  it('exige correo válido y contraseña larga', () => {
    expect(credentialsSchema.safeParse({ email: 'a@b.mx', password: 'corta' }).success).toBe(false);
    expect(credentialsSchema.safeParse({ email: 'a@b.mx', password: 'una-frase-larga' }).success).toBe(true);
  });
});

it('10 años de historial se calculan con fluidez', () => {
  const h = habit({ start: '2016-12-24' }); const idx = logs(h, range('2016-12-24', today));
  const t = performance.now(); expect(streakOf(h, idx, today).best).toBe(3653); expect(performance.now() - t).toBeLessThan(150);
});

describe('registro rápido', () => {
  const list = sampleState(today).habits;
  const read = (t: string) => parseQuick(t, list, today).map((x) => (x.type === 'habit' ? [x.habit.name, x.value, x.day] : x.type === 'sleep' ? ['sueño', x.hours, x.day] : x.type === 'mood' ? ['ánimo', x.mood, x.day] : ['?', x.text]));
  it('reconoce varias actividades en una frase', () => expect(read('Hoy leí 35 páginas, tomé dos vasos de agua y medité durante 15 minutos')).toEqual([['Leer', 35, today], ['Beber agua', 500, today], ['Meditar', 15, today]]));
  it('entiende horas, sueño, ánimo y ayer', () => {
    expect(read('Dormí 7 horas y media\nme siento feliz')).toEqual([['sueño', 7.5, today], ['ánimo', 4, today]]);
    expect(read('ayer caminé media hora, bebí 1,500 ml de agua')).toEqual([['Moverme', 30, '2026-12-23'], ['Beber agua', 1500, '2026-12-23']]);
    expect(read('estudié francés una hora')).toEqual([['Aprender francés', 60, today]]);
    expect(read('entrené')).toEqual([['Entrenamiento', 1, today]]);
  });
  it('no adivina lo que no conoce ni lo que se niega', () => expect(read('compré flores, no leí')).toEqual([['?', 'compré flores'], ['?', 'no leí']]));
});

describe('metas, rueda y mapa', () => {
  const mem = () => createStore({ get: () => null, set: () => {} }, { uuid });
  const goal = (p: Partial<Goal>): Goal => ({ id: uuid(), name: 'M', area: 'goals', unit: '', target: 10, manual: 0, start: '2026-12-01', steps: [], archived: false, updatedAt: '', ...p });
  it('avanza con el hábito vinculado y se recalcula al borrar', () => {
    const h = habit({ kind: 'quantity', target: 20 }); const g = goal({ habitId: h.id, target: 100, manual: 5 });
    expect(goalProgress(g, [h], logs(h, ['2026-11-30', '2026-12-02', '2026-12-03'], 20), today)).toMatchObject({ value: 45, pct: 45, done: false });
    expect(goalProgress(g, [h], logs(h, []), today).value).toBe(5);
  });
  it('un hábito de marcar aporta días, y las etapas miden sin cantidad', () => {
    const h = habit(); expect(goalProgress(goal({ habitId: h.id }), [h], logs(h, ['2026-12-02', '2026-12-03']), today).value).toBe(2);
    expect(goalProgress(goal({ steps: [{ id: uuid(), name: 'a', done: true }, { id: uuid(), name: 'b', done: false }] }), [], new Map(), today).pct).toBe(50);
  });
  it('la rueda parte de la evaluación anterior y conserva el historial', () => {
    const s = mem(); s.setScore('2026-12-01', 'salud', 6); s.setScore(today, 'ocio', 12);
    expect(latestWheel(s.getState(), today)?.scores).toEqual({ salud: 6, ocio: 10 }); expect(s.getState().wheels).toHaveLength(2);
  });
  it('quitar una burbuja quita sus ramas', () => {
    const s = mem(); const [a, b, c] = [uuid(), uuid(), uuid()];
    s.saveNode({ id: a, label: 'a', updatedAt: '' }); s.saveNode({ id: b, parent: a, label: 'b', updatedAt: '' }); s.saveNode({ id: c, parent: b, label: 'c', updatedAt: '' });
    s.removeNode(b); expect(s.getState().map.map((n) => n.id)).toEqual([a]);
  });
  it('abre lo guardado por la versión anterior', () => {
    const { version, settings, habits, logs: l } = sampleState(today);
    const r = stateSchema.safeParse({ version, settings, habits, logs: l }); expect(r.success && r.data.areas).toHaveLength(8);
  });
  it('la rutina usa los registros de sus hábitos y no cuenta archivados', () => {
    const a = habit(), b = habit(), c = { ...habit(), archived: true };
    const r = { id: uuid(), name: 'Mañana', items: [a, b, c].map((h) => ({ habitId: h.id })), updatedAt: '' };
    expect(routineToday(r, [a, b, c], logs(a, [today]), today)).toMatchObject({ done: 1, pct: 50 });
    expect(routineToday({ ...r, items: [{ habitId: c.id }] }, [a, b, c], new Map(), today).pct).toBeNull();
  });
  it('valida rutinas y al quitarlas conserva los registros', () => {
    const s = mem(), h = habit(); s.saveHabit(h); s.toggle(h, today, true);
    expect(() => s.saveRoutine({ id: uuid(), name: 'x', items: [], updatedAt: '' })).toThrow('al menos un hábito');
    expect(() => s.saveRoutine({ id: uuid(), name: 'x', at: '25:00', items: [{ habitId: h.id }], updatedAt: '' })).toThrow('hora');
    const id = uuid(); s.saveRoutine({ id, name: 'x', items: [{ habitId: h.id }], updatedAt: '' }); s.removeRoutine(id);
    expect(s.getState().routines).toHaveLength(0); expect(s.getState().logs).toHaveLength(1);
  });
  it('el inicio se reordena y se restablece', () => {
    const s = mem(); s.setWidgets(moveItem(DEFAULT_WIDGETS, 0, 2)); expect(s.getState().widgets![2]!.id).toBe('hero');
    s.setWidgets(undefined); expect(s.getState().widgets).toBeUndefined(); expect(moveItem([1, 2], 0, 5)).toEqual([1, 2]);
  });
  const item = (p: Partial<BoardItem> = {}): BoardItem => ({ id: uuid(), kind: 'photo', x: 500, y: 500, w: 400, h: 300, r: 0, ...p });
  const board = (p: Partial<Board> = {}): Board => ({ id: uuid(), name: 'Mi visión', year: 2027, background: 'noche', items: [], strokes: [], updatedAt: '', ...p });
  it('los elementos del tablero se mueven, giran y escalan dentro de límites', () => {
    expect(moveTo(item(), -80, 9000)).toMatchObject({ x: 0, y: 1250 });
    expect(turn(item(), 2, 3)).toMatchObject({ w: 800, h: 600, r: 0 }); expect(turn(item({ r: 170 }), 1, 30).r).toBe(-160);
    expect(turn(item(), 0.01, 0).w).toBe(90);
  });
  it('el trazo conserva sus puntos y el borrador lo encuentra entre ellos', () => {
    const s = { id: uuid(), color: '#FFFFFF', width: 6, points: [[0, 0, 0.5], [400, 0, 0.5]] as [number, number, number][] };
    expect(strokeNear(s, 200, 10)).toBe(true); expect(strokeNear(s, 200, 90)).toBe(false); expect(inkPath(s)).toBe('M0 0L400 0');
  });
  it('eliminar una meta conserva la foto del tablero y quita solo el vínculo', () => {
    const s = mem(), g = goal({}); s.saveGoal(g); const b = board({ items: [item({ goalId: g.id, photo: 'p1', real: 'p2' })] }); s.saveBoard(b); s.removeGoal(g.id);
    expect(s.getState().boards[0]!.items[0]).toMatchObject({ photo: 'p1', goalId: undefined }); expect([...boardPhotos(s.getState().boards)]).toEqual(['p1', 'p2']);
    expect(() => s.saveBoard(board({ name: ' ' }))).toThrow('nombre');
  });
});
