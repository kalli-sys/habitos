import { describe, expect, it } from 'vitest';
import {
  branchesOf, homesFor, mapProgress, lineAs, lineOf, recount,
  addDays, AREA_IDS, consistency, contrast, createStore, credentialsSchema, dayOf, emptyState, indexLogs, resolveRoute,
  sampleState, stateSchema, statusOn, streakOf, palettes, TABS, targetOn, weekday, withSchedule, withStart, stepFor, unitChoices, emojisIn, pickEmoji, nextText, ownCategories, ownKinds, areaOf, ruleText, habitSchema, startText, startPicks, activeDayStreak,
  plainText, textOf, placedIn, sourceAt, shownWidgets, strokePath, eraseAt, lasso, transform, straighten, shapePoints, readSheet, isBlank, type PenStroke, sleptHours, hoursText, dayProgress, goalPace, amountText, stepText, openSubs, goalProgress, parseQuick, latestWheel, routineToday, moveItem, inkPath, strokeNear, turn, moveTo, boardPhotos, newEntry, applyFormat, blocksOf, findEntries, byMonth, parseTags, usedFiles, withVersion, type Entry, type Board, type BoardItem, DEFAULT_WIDGETS, type Goal, type Habit, type KeyValue, type Log, type Rule,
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
  it('eliminar un hábito limpia rutinas y conserva el avance de sus metas', () => {
    const a = createStore(kv(), { uuid, now: () => new Date(2026, 11, 24, 12) }), h = habit(), other = habit(); a.saveHabit(h); a.saveHabit(other);
    a.toggle(h, '2026-12-22', true); a.toggle(h, today, true); a.toggle(other, today, true); a.setSettings({ writingHabit: h.id });
    a.saveRoutine({ id: uuid(), name: 'Sola', items: [{ habitId: h.id }], updatedAt: '' }); a.saveRoutine({ id: uuid(), name: 'Dos', items: [{ habitId: h.id }, { habitId: other.id }], updatedAt: '' });
    a.saveGoal({ id: uuid(), name: 'Meta', area: 'goals', unit: 'días', target: 10, manual: 3, habitId: h.id, start: '2026-12-01', steps: [], archived: false, updatedAt: '' });
    const before = a.getState(), pct = goalProgress(before.goals[0]!, before.habits, indexLogs(before.logs), today).pct; a.removeHabit(h.id); const s = a.getState(), g = s.goals[0]!;
    expect(s.habits.map((x) => x.id)).toEqual([other.id]); expect(s.logs).toHaveLength(1); expect(s.routines.map((r) => r.items.length)).toEqual([1]); expect(s.settings.writingHabit).toBeUndefined();
    expect(g.habitId).toBeUndefined(); expect(goalProgress(g, s.habits, indexLogs(s.logs), today).pct).toBe(pct); expect(g.days?.['2026-12-22']).toBe(1);
    a.replace(before); expect(a.getState().habits).toHaveLength(2); expect(a.getState().goals[0]!.habitId).toBe(h.id);
  });
  it('programar el inicio: antes no aparece ni cuenta', () => {
    const h = withStart(habit(), '2026-12-28'), idx = indexLogs([]);
    expect(statusOn(h, idx, today, today)).toBe('none'); expect(dayProgress([h], idx, today, today).due).toEqual([]); expect(consistency(h, idx, '2026-12-01', today, today).due).toBe(0);
    expect(statusOn(h, idx, '2026-12-28', '2026-12-28')).toBe('pending'); expect(h.schedules.map((s) => s.from)).toEqual(['2026-12-28']);
    const two = withSchedule(habit(), { rule: { type: 'daily' }, target: 2 }, '2026-12-10');
    expect(withStart(two, '2026-12-15').schedules).toMatchObject([{ from: '2026-12-15', target: 2 }]); expect(withStart(two, '2026-11-01').schedules.map((s) => s.from)).toEqual(['2026-11-01', '2026-12-10']);
    expect([startText(h, today), startText(h, '2026-12-28')]).toEqual(['Empieza el 28 de diciembre', '']); expect(startPicks('2026-12-27').map((x) => x[0])).toEqual(['2026-12-27', '2026-12-28']);
  });
  it('cada cierto tiempo: solo pide los días que tocan, también a fin de mes', () => {
    const h = habit({ start: '2026-12-15', rule: { type: 'every', n: 3, unit: 'day' } }), idx = logs(h, ['2026-12-15', '2026-12-18', '2026-12-21']);
    expect(['2026-12-16', '2026-12-18', '2026-12-24'].map((d) => statusOn(h, idx, d, today))).toEqual(['rest', 'completed', 'pending']);
    expect(streakOf(h, idx, today).current).toBe(3); expect(consistency(h, idx, '2026-12-01', today, today)).toEqual({ done: 3, due: 3, pct: 100 });
    const m = habit({ start: '2026-10-31', rule: { type: 'every', n: 1, unit: 'month' } }), none = indexLogs([]), due = range('2026-10-31', '2027-03-31').filter((d) => statusOn(m, none, d, '2027-04-01') === 'missed');
    expect(due).toEqual(['2026-10-31', '2026-11-30', '2026-12-31', '2027-01-31', '2027-02-28', '2027-03-31']);
    expect(ruleText({ type: 'every', n: 3, unit: 'day' })).toBe('Cada 3 días'); expect(nextText({ type: 'every', n: 2, unit: 'week' }, '2026-12-15', today)).toBe('Toca el 29 dic, 12 ene y 26 ene');
  });
  it('ponerle cantidad a un hábito de marcar conserva su historial', () => {
    const old = habit(), idx = logs(old, range('2026-12-01', '2026-12-23')), h = withSchedule({ ...old, kind: 'quantity', unit: 'páginas', step: 5 }, { rule: { type: 'daily' }, target: 20 }, today);
    expect(streakOf(h, idx, today).current).toBe(23); expect(statusOn(h, idx, today, today)).toBe('pending'); expect(targetOn(h, today)).toBe(20);
    expect([stepFor(20, 'páginas'), stepFor(2000, 'ml'), stepFor(8, 'vasos'), stepFor(2, 'litros'), stepFor(10000, 'pasos'), stepFor(NaN, '')]).toEqual([5, 500, 1, 0.5, 2000, 1]); expect(unitChoices([habit({ unit: 'acordes' })])[0]).toBe('acordes');
  });
  it('categorías, tipos e iconos propios', () => {
    const a = habit({ category: 'Familia', kindName: 'Reto', kind: 'quantity', icon: '🦷' }), b = habit({ kindName: 'Reto' });
    expect(habitSchema.safeParse(a).success).toBe(true); expect(areaOf(a)).toBe('Familia'); expect(ownCategories({ habits: [a, b], goals: [] })).toEqual(['Familia']); expect(ownKinds([a, b])).toEqual([b]);
    expect(emojisIn('hola 👍🏽 ❤️ 👨‍👩‍👧 🇲🇽')).toEqual(['👍', '❤', '👨‍👩‍👧', '🇲🇽']); expect(emojisIn('Año 3, ok')).toEqual([]); expect([pickEmoji('🎸🦷', '🦷'), pickEmoji('🦷🎸', '🦷'), pickEmoji('a', '🦷')]).toEqual(['🎸', '🎸', undefined]);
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
  it('contraste: textos 4.5 en ambos temas', () => {
    for (const s of Object.values(palettes).flatMap((p) => Object.values(p))) {
      for (const ink of [s.ink, s.ink2, s.ink3]) for (const bg of [s.bg, s.card, s.raised]) expect(contrast(ink, bg)).toBeGreaterThanOrEqual(4.5);
      for (const [a, b] of [[s.label, s.card], [s.onPill, s.pill], [s.onAccent, s.glow], [s.glow, s.card], [s.label, s.bg], [s.onLime, s.lime], [s.onOk, s.ok], [s.onAdd, s.add], [s.ink, s.sunk], [s.ink2, s.sunk], [s.ink, s.key], [s.onPill, s.key1], [s.onPill, s.key2], [s.railInk, s.rail1], ['#FFFFFF', s.railOn], [s.bad, s.card], [s.bad, s.bg]] as const) expect(contrast(a, b)).toBeGreaterThanOrEqual(4.5);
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
  it('lee la hora de dormir y la de despertar', () => {
    const night = (t: string) => parseQuick(t, list, today).map((x) => (x.type === 'sleep' ? [x.from, x.to, x.hours] : x.type === 'habit' ? x.habit.name : x.text));
    expect(night('me dormí a las 11 y desperté a las 7')).toEqual([['23:00', '07:00', 8]]);
    expect(night('Dormí de 12:20 am a 6 y media, leí 20 páginas')).toEqual([['00:20', '06:30', 6.17], 'Leer']);
    expect(night('leí 20 páginas y me dormí a las 1 y me levanté a las 9')).toEqual([['01:00', '09:00', 8], 'Leer']);
    expect(night('me dormí a las 11')).toEqual(['me dormí a las 11']);
  });
  it('calcula la noche aunque cruce la medianoche', () => {
    expect([sleptHours('23:15', '06:45'), sleptHours('00:30', '08:00'), sleptHours('07:00', '07:00')]).toEqual([7.5, 7.5, 0]);
    expect([hoursText(7.5), hoursText(8), hoursText(0.75), hoursText(0), hoursText(6.17)]).toEqual(['7 h 30 min', '8 h', '45 min', '0 h', '6 h 10 min']);
    const st = createStore({ get: () => null, set: () => {} }, { uuid }); st.setSleepTimes(today, '23:15', '06:45');
    expect(st.getState().sleep).toMatchObject([{ day: today, hours: 7.5, from: '23:15', to: '06:45' }]);
    st.setSleep(today, 6); expect(st.getState().sleep[0]!.from).toBeUndefined(); expect(() => st.setSleepTimes(today, '25:00', '07:00')).toThrow();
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
  it('las ideas del mapa se ordenan y no pueden salir de sí mismas', () => {
    const s = mem(), [a, b, c, d] = [uuid(), uuid(), uuid(), uuid()], names = () => branchesOf(s.getState().map, a).map((n) => n.label);
    for (const [id, parent, label] of [[a, undefined, 'a'], [b, a, 'b'], [c, a, 'c'], [d, b, 'd']] as const) s.saveNode({ id, parent, label, updatedAt: '' });
    s.shiftNode(c, -1); expect(names()).toEqual(['c', 'b']); s.shiftNode(c, -1); expect(names()).toEqual(['c', 'b']);
    s.saveNode({ id: uuid(), parent: a, label: 'e', updatedAt: '' }); expect(names()).toEqual(['c', 'b', 'e']);
    expect(homesFor(s.getState().map, b).map((n) => n.label)).toEqual(['a', 'c', 'e']);
    const m = sampleState(today); expect(mapProgress(m, indexLogs(m.logs), today).goals).toBe(4);
  });
  it('quitar una idea quita sus ramas', () => {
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
  const note = (p: Partial<Entry> = {}) => newEntry(uuid(), today, { text: 'Hola', ...p });
  it('las notas anteriores pasan al diario una sola vez', () => {
    const m = new Map<string, string>(), kv = { get: (k: string) => m.get(k) ?? null, set: (k: string, v: string) => void m.set(k, v) };
    m.set('habitos.state', JSON.stringify({ ...emptyState(), entries: undefined, lines: [{ day: today, text: 'Vieja', updatedAt: 'x' }] }));
    const id = createStore(kv, { uuid }).getState().entries[0]!.id, again = createStore(kv, { uuid }).getState();
    expect(again.entries).toHaveLength(1); expect(again.entries[0]).toMatchObject({ id, text: 'Vieja', line: true }); expect(again.lines).toHaveLength(0);
    const s = mem(); s.replace({ ...emptyState(), lines: [{ day: today, text: 'De una copia', updatedAt: 'x' }] }); expect(s.getState().entries[0]!.text).toBe('De una copia');
  });
  it('escribir marca el hábito vinculado sin duplicar y se recalcula al mover o quitar', () => {
    const s = mem(), h = habit(), live = () => s.getState().logs.filter((l) => !l.deleted).map((l) => l.day);
    s.saveHabit(h); s.setSettings({ writingHabit: h.id });
    const a = note({ day: '2026-12-02' }), b = note({ day: '2026-12-02' });
    s.saveEntry(a); s.saveEntry({ ...a, text: 'Hola otra vez' }); s.saveEntry(b); expect(live()).toEqual(['2026-12-02']);
    s.removeEntry(a.id); expect(live()).toEqual(['2026-12-02']);
    s.saveEntry({ ...b, day: '2026-12-03' }); expect(live()).toEqual(['2026-12-03']);
    s.saveEntry({ ...b, day: '2026-12-03', text: ' ' }); expect(live()).toEqual([]); expect(s.getState().entries).toHaveLength(0);
  });
  it('un registro hecho a mano no se borra con la entrada', () => {
    const s = mem(), h = habit(); s.saveHabit(h); s.setSettings({ writingHabit: h.id }); s.toggle(h, '2026-12-02', true);
    const a = note({ day: '2026-12-02' }); s.saveEntry(a); s.removeEntry(a.id); expect(s.getState().logs.filter((l) => !l.deleted)).toHaveLength(1);
  });
  it('el ánimo de la entrada llega a Bienestar sin reemplazar el que ya estaba', () => {
    const s = mem(); s.saveEntry(note({ mood: 5 })); expect(s.getState().checkins[0]!.mood).toBe(5);
    s.setCheckin(today, { mood: 2 }); s.saveEntry(note({ mood: 4 })); expect(s.getState().checkins[0]!.mood).toBe(2);
  });
  it('el formato se pone, se quita y se lee sin HTML', () => {
    const b = applyFormat('hola mundo', 5, 10, 'bold'); expect(b).toEqual({ text: 'hola **mundo**', start: 7, end: 12 });
    expect(applyFormat(b.text, b.start, b.end, 'bold')).toEqual({ text: 'hola mundo', start: 5, end: 10 });
    const l = applyFormat('a\nb', 0, 3, 'item'); expect(l.text).toBe('- a\n- b'); expect(applyFormat(l.text, 0, l.text.length, 'quote').text).toBe('> a\n> b'); expect(applyFormat(l.text, 2, 2, 'item').text).toBe('a\n- b');
    expect(blocksOf('# Día\n<b>x</b> **uno _dos_** mi_nombre_x')).toEqual([{ type: 'title', spans: [{ text: 'Día' }] }, { type: 'text', spans: [{ text: '<b>x</b> ' }, { text: 'uno ', bold: true }, { text: 'dos', bold: true, italic: true }, { text: ' mi_nombre_x' }] }]);
  });
  it('busca sin acentos, filtra y conserva los archivos en uso', () => {
    const a = note({ title: 'Café en Mérida', tags: ['Viajes'], photos: ['p'], audios: [{ id: 'a', seconds: 3 }], day: '2026-11-02' }), b = note({ favorite: true, mood: 4 });
    expect(findEntries([a, b], { q: 'merida CAFE' })).toEqual([a]); expect(findEntries([a, b], { favorite: true })).toEqual([b]); expect(findEntries([a, b], { tag: 'Viajes', mood: 4 })).toEqual([]);
    expect(byMonth(findEntries([a, b])).map((m) => m.month)).toEqual(['2026-12-01', '2026-11-01']); expect(parseTags(' #Viajes, viajes,, Mar ')).toEqual(['Viajes', 'Mar']);
    expect([...usedFiles({ boards: [], entries: [a, b] })]).toEqual(['p', 'a']);
    let e = a; for (let i = 0; i < 12; i++) e = withVersion(e, { title: '', text: String(i), updatedAt: '' }); expect(e.versions).toHaveLength(10); expect(e.versions[0]!.text).toBe('11');
  });
  it('la línea del día es una sola entrada y vacía se quita', () => {
    const s = mem(); s.setLine(today, 'a'); s.setLine(today, 'ab'); expect(s.getState().entries).toMatchObject([{ text: 'ab', line: true }]);
    s.setLine(today, ''); expect(s.getState().entries).toHaveLength(0);
  });
});

describe('día y ritmo', () => {
  it('resume un día con lo parcial incluido', () => {
    const a = habit(), b = habit({ kind: 'quantity', unit: 'páginas', step: 5, target: 20 });
    const idx = indexLogs([{ id: uuid(), habitId: a.id, day: today, value: 1, at: '', updatedAt: '' }, { id: uuid(), habitId: b.id, day: today, value: 10, at: '', updatedAt: '' }]);
    expect(dayProgress([a, b], idx, today, today)).toMatchObject({ done: 1, pct: 75 });
    expect(dayProgress([], idx, today, today)).toMatchObject({ done: 0, pct: 0 });
  });
  it('mide el ritmo solo si hay fecha límite', () => {
    const g = { ...sampleState(today).goals[0]!, start: '2026-01-01', due: '2027-01-01' };
    const p = goalProgress(g, [], new Map(), '2026-07-02');
    expect(goalPace(g, { ...p, pct: 70, done: false }, '2026-07-02')).toBe('ahead');
    expect(goalPace(g, { ...p, pct: 50, done: false }, '2026-07-02')).toBe('steady');
    expect(goalPace(g, { ...p, pct: 20, done: false }, '2026-07-02')).toBe('behind');
    expect(goalPace({ ...g, due: undefined }, { ...p, pct: 20, done: false }, '2026-07-02')).toBeNull();
  });
  it('cuenta el agua en vasos', () => {
    const w = habit({ kind: 'accumulate', unit: 'ml', step: 250 });
    expect(amountText(w, 1250, 2000)).toBe('5 de 8 vasos'); expect(stepText(w)).toBe('+1');
    expect(stepText(habit({ kind: 'quantity', unit: 'páginas', step: 5 }))).toBe('+5');
  });
  it('el cursor cae en la letra que se tocó aunque el renglón tenga formato', () => {
    expect(sourceAt('hola **mundo** azul', 7)).toBe(9); expect(sourceAt('- Pan de elote', 3)).toBe(5); expect(sourceAt('# Hola', 0)).toBe(2);
    expect(sourceAt('hola **mundo**', 10)).toBe(14); expect(sourceAt('', 0)).toBe(0); expect(sourceAt('a _b_ c', 3)).toBe(4);
  });
  it('los bloques se leen y se vuelven a escribir iguales', () => {
    const t = '# Uno\n## Dos\ntexto **fuerte** y _suave_\n- a\n1. b\n2. c\n> cita\n! nota\n---\n![](foto-1)\n[](doc-1)\n';
    expect(textOf(blocksOf(t))).toBe(t); expect(blocksOf(t).map((b) => b.type)).toEqual(['title', 'sub', 'text', 'item', 'num', 'num', 'quote', 'note', 'rule', 'photo', 'file', 'text']);
    expect([...placedIn(t)]).toEqual(['foto-1', 'doc-1']); expect(plainText(t)).not.toContain('foto');
    expect(textOf([{ type: 'text', spans: [{ text: 'hola ', bold: true }, { text: 'x' }] }])).toBe('**hola** x'); expect(sourceAt('12. hola', 2)).toBe(6);
  });
  it('lo que se quitó de la vista no aparece ni se abre', () => {
    expect(TABS.flatMap(openSubs).some((x) => x.id === 'vision')).toBe(false); expect(resolveRoute('metas', 'vision').sub.id).toBe('objetivos');
    expect(shownWidgets([{ id: 'vision', size: 's' }, { id: 'water', size: 's' }]).map((w) => w.id)).toEqual(['water']);
  });
  it('no muestra secciones que aún no funcionan', () => TABS.forEach((t) => { expect(openSubs(t).length).toBeGreaterThan(0); expect(openSubs(t).every((s) => !s.phase)).toBe(true); }));
});

describe('escritura a mano', () => {
  const line = (id: string, pts: [number, number][]): PenStroke => ({ id, tool: 'pen', color: '#1B1E2E', width: 4, alpha: 1, pts: pts.flatMap(([x, y]) => [x, y, 0.5, 0]) });
  let k = 0; const next = () => `n${++k}`;
  it('dibuja puntos y trazos sin valores inválidos', () => {
    for (const p of [[[5, 5]], [[5, 5], [5, 5]], [[0, 0], [50, 0], [0, 0], [50, 50]]] as [number, number][][]) expect(strokePath(line('a', p))).not.toMatch(/NaN|Infinity/);
  });
  it('el borrador corta una recta de dos puntos y deja intacto lo que no toca', () => {
    const s = line('a', [[0, 100], [400, 100]]), cut = eraseAt(s, 200, 100, 20, next);
    expect(cut).toHaveLength(2); expect(Math.max(...cut[0]!.pts.filter((_, i) => i % 4 === 0))).toBeLessThan(180);
    expect(eraseAt(s, 200, 300, 20, next)[0]).toBe(s);
    expect(eraseAt(line('b', [[10, 10], [12, 12]]), 11, 11, 20, next)).toHaveLength(0);
  });
  it('el lazo elige por mayoría, y un toque elige lo de abajo', () => {
    const sheet = { v: 1 as const, strokes: [line('a', [[10, 10], [20, 20], [30, 30]]), line('b', [[300, 300], [320, 300]])], texts: [], items: [] };
    expect([...lasso(sheet, [[0, 0], [100, 0], [100, 100], [0, 100]])]).toEqual(['a']);
    expect([...lasso(sheet, [[310, 302]])]).toEqual(['b']);
    const moved = transform(sheet, new Set(['a']), { k: 2, ox: 10, oy: 10, dx: 5 });
    expect(moved.strokes[0]!.pts.slice(8, 10)).toEqual([55, 50]); expect(moved.strokes[0]!.width).toBe(8); expect(moved.strokes[1]).toBe(sheet.strokes[1]);
  });
  it('endereza líneas, círculos, rectángulos y triángulos, y respeta lo demás', () => {
    const wob = (i: number) => Math.sin(i * 1.7) * 3, path = (v: [number, number][]) => v.slice(1).flatMap((b, j) => Array.from({ length: 20 }, (_, i) => [v[j]![0] + ((b[0] - v[j]![0]) * i) / 20 + wob(i), v[j]![1] + ((b[1] - v[j]![1]) * i) / 20 + wob(i + 3), 0.5, 0])).flat();
    const same = (a: number[] | null, b: number[]) => { expect(a).not.toBeNull(); expect(a!.length).toBe(b.length); };
    same(straighten(path([[0, 0], [300, 20]])), shapePoints('line', 0, 0, 300, 20));
    same(straighten(path([[0, 0], [300, 0], [300, 200], [0, 200], [2, 4]])), shapePoints('rect', 0, 0, 300, 200));
    same(straighten(path([[150, 0], [300, 260], [0, 260], [148, 4]])), shapePoints('triangle', 0, 0, 300, 260));
    same(straighten(Array.from({ length: 60 }, (_, i) => [200 + Math.cos((i / 60) * 6.28) * 120 + wob(i), 200 + Math.sin((i / 60) * 6.28) * 90 + wob(i), 0.5, 0]).flat()), shapePoints('ellipse', 0, 0, 9, 9));
    expect(straighten(path([[0, 0], [100, 100], [200, 0], [300, 100]]))).toBeNull();
  });
  it('un archivo dañado no pasa por hoja vacía, y las hojas cuentan como contenido y archivos en uso', () => {
    expect(readSheet('{"v":1}')).toBeNull(); expect(readSheet(undefined)).toBeNull(); expect(readSheet('{"v":1,"strokes":[],"texts":[]}')).not.toBeNull();
    const e = newEntry(uuid(), today, { pages: [{ id: uuid(), paper: 'lined', tone: 'light', ink: 'i2', old: [{ at: '', ink: 'i1' }] }] });
    expect(isBlank(e)).toBe(false); expect([...usedFiles({ boards: [], entries: [e] })]).toEqual(['i2', 'i1']);
  });
});

describe('renglones del diario', () => {
  it('se separan y se vuelven a armar igual', () => {
    for (const l of ['hola **tú**', '# a', '## b', '- c', '1. d', '> e', '! f', '---']) { const x = lineOf(l); expect(lineAs(x.type, x.body)).toBe(l); }
    expect(lineOf('![](ab-1)')).toEqual({ type: 'photo', body: '', id: 'ab-1' });
  });
  it('las listas numeradas se vuelven a contar', () => expect(recount(['3. a', '1. b', 'c', '7. d'])).toBe('1. a\n2. b\nc\n1. d'));
});
