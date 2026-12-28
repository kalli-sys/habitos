import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { AppState as Lifecycle, Platform, Pressable, View } from 'react-native';
import { authenticateAsync, hasHardwareAsync, isEnrolledAsync } from 'expo-local-authentication';
import { CryptoDigestAlgorithm, digestStringAsync } from 'expo-crypto';
import { Delete, Lock as LockIcon } from 'lucide-react-native';
import { askReset, gate, makeLock, PIN_LENGTH, resetIn, tryPin, waitOf } from '@habitos/core';
import { randomUUID, store } from './storage';
import { Pad as Button, Text, Title, useUi } from './ui';

const hash = (text: string) => digestStringAsync(CryptoDigestAlgorithm.SHA256, text);
/** Verdadero mientras los cuadernos privados están abiertos. */
export const usePrivate = () => useSyncExternalStore(gate.subscribe, gate.get, gate.get);
Lifecycle.addEventListener('change', (x) => { if (x === 'background') gate.away(true); else if (x === 'active') gate.away(false); });

function Keys({ title, note, busy = false, onPin, children }: { title: string; note: string; busy?: boolean; onPin: (pin: string) => void; children?: ReactNode }) {
  const { c } = useUi(), [pin, setPin] = useState('');
  function press(k: string) { if (k === 'del') { setPin(pin.slice(0, -1)); return; } const next = (pin + k).slice(0, PIN_LENGTH); if (next.length === PIN_LENGTH) { setPin(''); onPin(next); } else setPin(next); }
  return (
    <View style={{ alignItems: 'center', gap: 8, paddingTop: 10, paddingBottom: 10 }}><LockIcon size={24} strokeWidth={1.5} color={c.ink3} /><Title size={20}>{title}</Title><Text dim accessibilityLiveRegion="polite" style={{ textAlign: 'center', maxWidth: 300 }}>{note}</Text>
      <View accessible accessibilityLabel={`${pin.length} de ${PIN_LENGTH} números`} style={{ flexDirection: 'row', gap: 18, paddingTop: 14, paddingBottom: 18 }}>{Array.from({ length: PIN_LENGTH }, (_, i) => <View key={i} style={{ width: 13, height: 13, borderRadius: 7, borderWidth: 1.5, borderColor: i < pin.length ? c.ink : c.ink2, backgroundColor: i < pin.length ? c.ink : 'transparent' }} />)}</View>
      <View style={{ width: 248, flexDirection: 'row', flexWrap: 'wrap', columnGap: 25, rowGap: 9, paddingBottom: 12 }}>{['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'].map((k) => k ? <Pressable key={k} accessibilityRole="button" accessibilityLabel={k === 'del' ? 'Borrar un número' : k} disabled={busy} onPress={() => press(k)} style={({ pressed }) => ({ width: 66, height: 66, borderRadius: 33, alignItems: 'center', justifyContent: 'center', opacity: busy ? 0.35 : 1, backgroundColor: pressed ? `${c.ink}38` : k === 'del' ? 'transparent' : `${c.ink}14` })}>{k === 'del' ? <Delete size={22} strokeWidth={1.5} color={c.ink} /> : <Text size={27}>{k}</Text>}</Pressable> : <View key="nada" style={{ width: 66 }} />)}</View>{children}</View>
  );
}
const Link = ({ label, onPress }: { label: string; onPress: () => void }) => <Pressable accessibilityRole="button" onPress={onPress} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 12 }}><Text style={{ textDecorationLine: 'underline' }}>{label}</Text></Pressable>;

/** Crear o cambiar el PIN: se escribe dos veces. */
export function PinCreate({ onDone }: { onDone: () => void }) {
  const { toast } = useUi(), [once, setOnce] = useState(''), [bad, setBad] = useState(false);
  function take(pin: string) {
    if (!once) { setOnce(pin); setBad(false); return; }
    if (pin !== once) { setOnce(''); setBad(true); return; }
    void makeLock(pin, randomUUID(), hash).then((lock) => { store.setSettings({ lock }); gate.set(true); onDone(); }, () => toast('No se pudo guardar el PIN.'));
  }
  return <Keys title={once ? 'Repite el PIN' : 'Crea un PIN'} note={bad ? 'No coincidieron. Escribe un PIN nuevo.' : 'Cuatro números para abrir tus cuadernos privados.'} onPin={take} />;
}
/** Lo que se ve en lugar de un cuaderno privado mientras está cerrado. Abre con la cara, la huella o el PIN. */
export function PinLock({ name }: { name: string }) {
  const { state } = useUi(), lock = state.settings.lock, [now, setNow] = useState(() => Date.now()), [bad, setBad] = useState(false), [fresh, setFresh] = useState(false), [asking, setAsking] = useState(false), [bio, setBio] = useState(false), tried = useRef(false);
  const wait = lock ? waitOf(lock, now) : 0, left = lock ? resetIn(lock, now) : null, set = Boolean(lock);
  useEffect(() => { if (!wait) return; const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, [wait]);
  const ask = async () => { try { if ((await authenticateAsync({ promptMessage: 'Abrir tus cuadernos privados', cancelLabel: 'Usar PIN', disableDeviceFallback: true })).success) gate.set(true); } catch { /* queda el PIN */ } };
  useEffect(() => { if (!set || tried.current || Platform.OS === 'web') return; tried.current = true; void (async () => { if ((await hasHardwareAsync()) && (await isEnrolledAsync())) { setBio(true); await ask(); } })().catch(() => {}); }, [set]);
  if (!lock || (fresh && left === 0)) return <PinCreate onDone={() => setFresh(false)} />;
  async function take(pin: string) { const at = Date.now(), r = await tryPin(lock!, pin, at, hash); store.setSettings({ lock: r.lock }); setNow(at); setBad(!r.ok); if (r.ok) gate.set(true); }
  return (
    <Keys title={name} note={wait ? `Espera ${wait > 90_000 ? `${Math.ceil(wait / 60_000)} minutos` : `${Math.ceil(wait / 1000)} segundos`} para volver a intentar.` : bad ? 'Ese no es el PIN. Inténtalo de nuevo.' : 'Escribe tu PIN'} busy={wait > 0} onPin={(p) => void take(p)}>
      {bio && <Link label="Usar la cara o la huella" onPress={() => void ask()} />}
      {left === 0 ? <Link label="Crear otro PIN" onPress={() => setFresh(true)} />
        : left !== null ? <Text dim>Podrás crear otro PIN en {Math.ceil(left / 3_600_000)} horas.</Text>
        : asking ? <View style={{ gap: 12, alignItems: 'center', maxWidth: 320 }}><Text dim style={{ textAlign: 'center' }}>Podrás crear otro dentro de 24 horas. Si recuerdas el PIN antes, solo escríbelo.</Text><Button label="Pedir otro PIN" onPress={() => { store.setSettings({ lock: askReset(lock, Date.now()) }); setNow(Date.now()); setAsking(false); }} style={{ paddingHorizontal: 20 }} /></View>
        : <Link label="Olvidé mi PIN" onPress={() => setAsking(true)} />}
    </Keys>
  );
}
