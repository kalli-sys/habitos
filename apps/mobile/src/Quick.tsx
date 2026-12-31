import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Minus, Plus, X } from 'lucide-react-native';
import { ASKS, entryName, formatDay, habitFrom, interpret, isBinary, itemText, newEntry, quickItem, repeated, saveItems, type QuickItem, type Reply } from '@habitos/core';
import { Area } from './panels';
import { Pages } from './Pages';
import { randomUUID, store } from './storage';
import { Bar, Chip, Pad, s, Small, success, Text, Title, useUi } from './ui';

const wide = { paddingHorizontal: 20 };
const plural = (n: number) => `${n} ${n === 1 ? 'registro guardado' : 'registros guardados'}`;

/** Asistente: entiende una frase, muestra lo que entendió y solo guarda cuando la persona lo confirma. */
export function QuickForm({ onSaved, onReply }: { /** Cierra la pantalla que lo contiene, si la hay. */ onSaved?: () => void; onReply?: (on: boolean) => void }) {
  const { state, idx, today, c, toast } = useUi(), router = useRouter();
  const [text, setText] = useState(''), [reply, setNow] = useState<Reply | null>(null), [open, setOpen] = useState(false);
  const setReply = (r: Reply | null) => { setNow(r); onReply?.(Boolean(r)); };
  const send = (t = text) => { if (t.trim()) setReply(interpret(t, state, idx, today)); };
  const clean = () => { setReply(null); setText(''); setOpen(false); }, done = () => { clean(); onSaved?.(); };
  const undo = (msg: string) => { const old = store.getState(); return () => { success(); toast(msg, () => store.replace(old)); }; };
  // Desde una hoja, la pantalla nueva ocupa su lugar; desde Inicio, se abre encima.
  const visit = (to: Parameters<typeof router.push>[0]) => { clean(); if (onSaved) router.replace(to); else router.push(to); };
  const go = (tab: string, sub: string) => { clean(); const to = { pathname: `/${tab}` as '/habitos', params: { sub, at: String(Date.now()) } }; if (onSaved) { onSaved(); setTimeout(() => router.navigate(to), 60); } else router.navigate(to); };
  function keep(t: string) { const say = undo('Guardado en tu diario'); store.saveEntry(newEntry(randomUUID(), today, { text: t })); say(); }
  if (!reply) return (
    <View style={{ gap: 12 }}><Area value={text} onChange={setText} label="Cuéntame tu día o pregúntame algo" onFocus={() => setOpen(true)} small={!open} placeholder={open ? 'leí 20 páginas y tomé dos vasos de agua' : 'Cuéntame qué hiciste, o pregúntame'} />
      {open && <><ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 8, paddingVertical: 2 }}>{ASKS.map((x) => <Pressable key={x} accessibilityRole="button" onPress={() => { setText(x); send(x); }} style={({ pressed }) => ({ minHeight: 44, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 22, backgroundColor: c.sunk, opacity: pressed ? 0.7 : 1 })}><Text dim size={14.5}>{x}</Text></Pressable>)}</ScrollView>
        <View style={[s.row, { gap: 12 }]}><Text dim size={14} style={{ flex: 1 }}>Para dictar, toca el micrófono de tu teclado.</Text><Pad lit label="Enviar" disabled={!text.trim()} onPress={() => send()} style={wide} /></View></>}</View>
  );
  const head = (t: string, more?: string) => <View accessibilityLiveRegion="polite" style={{ gap: 6 }}><Title size={20}>{t}</Title>{more ? <Text dim>{more}</Text> : null}</View>;
  return (
    <View style={{ gap: 16 }}><Text style={{ alignSelf: 'flex-end', maxWidth: '88%', paddingHorizontal: 16, paddingVertical: 11, borderRadius: 18, borderBottomRightRadius: 5, overflow: 'hidden', backgroundColor: c.sunk }}>{text}</Text>
      {reply.type === 'records' && <Records items={reply.items} onChange={(items) => setReply(items.length ? { type: 'records', items } : null)} onKeep={keep} onDone={done} />}
      {reply.type === 'answer' && <>{head(reply.title, reply.text)}{reply.rows?.map((r) => <View key={r.label} style={{ gap: 7 }}><View style={[s.row, { justifyContent: 'space-between' }]}><Text style={{ flex: 1 }}>{r.label}</Text><Small style={{ color: c.ink2 }}>{r.value}</Small></View>{r.share !== undefined && <Bar value={r.share} height={9} />}</View>)}</>}
      {reply.type === 'entries' && <>{head(reply.entries.length ? `${reply.entries.length} ${reply.entries.length === 1 ? 'entrada' : 'entradas'} con «${reply.q}»` : `Nada con «${reply.q}»`)}{reply.entries.length > 0 && <Pages items={reply.entries} label="entradas encontradas" gap={0}>{(shown) => shown.map((e, i) => <Pressable key={e.id} accessibilityRole="button" onPress={() => visit({ pathname: '/entrada', params: { id: e.id } })} style={{ minHeight: 60, justifyContent: 'center', gap: 3, borderTopWidth: i ? 1 : 0, borderColor: c.line }}><Text bold>{entryName(e)}</Text><Small>{formatDay(e.day, { day: 'numeric', month: 'long', year: 'numeric' })}</Small></Pressable>)}</Pages>}{state.notebooks.some((n) => n.hidden) && <Text dim size={14.5}>No busco en tus cuadernos privados.</Text>}</>}
      {reply.type === 'note' && head('¿La guardo en tu diario?', reply.text)}
      {reply.type === 'propose' && head(reply.habit.name, reply.text)}
      <View style={s.wrap}>
        {reply.type === 'note' && <Pad lit label="Guardar" onPress={() => { keep(reply.text); done(); }} style={wide} />}
        {reply.type === 'propose' && <><Pad lit label="Crear hábito" onPress={() => { const say = undo(`Hábito creado: ${reply.habit.name}`); store.saveHabit(habitFrom(reply.habit, randomUUID(), today)); say(); done(); }} style={wide} />{reply.goal && <Pad label="Crear meta" onPress={() => visit({ pathname: '/meta', params: { seed: reply.goal! } })} style={wide} />}</>}
        {reply.type === 'answer' && reply.go && <Pad lit label={reply.go.label} onPress={() => go(reply.go!.tab, reply.go!.sub)} style={wide} />}
        {reply.type === 'records' ? <Pad label="Corregir" onPress={() => setReply(null)} style={wide} /> : <Pad label="Otra cosa" onPress={() => { setReply(null); setText(''); }} style={wide} />}
      </View>
    </View>
  );
}

/** Lo entendido, para revisar: se elige, se ajusta o se quita antes de guardar. */
function Records({ items, onChange, onKeep, onDone }: { items: QuickItem[]; onChange: (l: QuickItem[]) => void; onKeep: (t: string) => void; onDone: () => void }) {
  const { state, idx, today, c, toast } = useUi();
  const odd = items.filter((i) => i.type === 'unknown'), good = items.filter((i) => i.type !== 'unknown' && i.type !== 'ask'), rest = items.filter((i) => i.type === 'unknown' || i.type === 'ask');
  const set = (n: number, i: QuickItem | null) => onChange(items.flatMap((x, k) => (k === n ? (i ? [i] : []) : [x])));
  const key = (I: typeof X, name: string, run: () => void, off = false) => <Pressable accessibilityRole="button" accessibilityLabel={name} disabled={off} onPress={run} style={({ pressed }) => ({ width: 40, height: 44, alignItems: 'center', justifyContent: 'center', opacity: off ? 0.3 : pressed ? 0.6 : 1 })}><I size={18} color={c.ink2} /></Pressable>;
  function save() { const old = store.getState(), n = saveItems(store, good); success(); toast(plural(n), () => store.replace(old)); if (rest.length) onChange(rest); else onDone(); }
  return (
    <><Pages items={items} label="registros" gap={0}>{(shown, from) => shown.map((i, k) => {
      const n = from + k, [a, b] = itemText(i, today), again = repeated(i, state, idx), h = i.type === 'habit' && !isBinary(i.habit.kind) ? i.habit : null;
      return <View key={n} style={[s.row, { minHeight: 64, gap: 0, paddingVertical: 8, borderBottomWidth: 1, borderColor: c.line }]}><View style={{ flex: 1, gap: 3 }}><Text bold dim={i.type === 'unknown'}>{a}</Text><Small style={{ color: i.type === 'unknown' ? c.ink3 : c.label }}>{b}</Small>{again && <Text dim size={14}>{again}</Text>}{i.type === 'ask' && <View style={[s.wrap, { marginTop: 6 }]}>{i.options.map((o) => <Chip key={o.id} label={o.name} on={false} onPress={() => set(n, quickItem(i.text, o, i.day))} />)}</View>}</View>
        {h && i.type === 'habit' && <>{key(Minus, `Menos ${a}`, () => set(n, { ...i, value: Math.max(h.step, i.value - h.step) }), i.value <= h.step)}{key(Plus, `Más ${a}`, () => set(n, { ...i, value: i.value + h.step }))}</>}{key(X, `Quitar ${a}`, () => set(n, null))}</View>;
    })}</Pages>
      <View style={s.wrap}>{good.length > 0 && <Pad lit label={`Guardar ${good.length}`} onPress={save} style={wide} />}
        {odd.length > 0 && <Pad lit={!good.length} label={odd.length === 1 ? 'Anotarlo en el diario' : 'Anotar lo demás en el diario'} onPress={() => { onKeep(odd.map((i) => i.text.charAt(0).toLocaleUpperCase('es') + i.text.slice(1)).join('\n')); const left = items.filter((i) => i.type !== 'unknown'); if (left.length) onChange(left); else onDone(); }} style={wide} />}</View></>
  );
}
