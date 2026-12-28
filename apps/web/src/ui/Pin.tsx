'use client';
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Delete, Lock as LockIcon } from 'lucide-react';
import { askReset, gate, makeLock, PIN_LENGTH, resetIn, tryPin, waitOf } from '@habitos/core';
import { useUi } from './context';

const hash = async (text: string) => { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)); return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join(''); };
/** Verdadero mientras los cuadernos privados están abiertos. */
export const usePrivate = () => useSyncExternalStore(gate.subscribe, gate.get, () => false);
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => gate.away(document.hidden));

function Pad({ title, note, busy = false, onPin, children }: { title: string; note: string; busy?: boolean; onPin: (pin: string) => void; children?: ReactNode }) {
  const [pin, setPin] = useState(''), latest = useRef<(k: string) => void>(() => {});
  function press(k: string) { if (busy) return; if (k === 'del') { setPin(pin.slice(0, -1)); return; } const next = (pin + k).slice(0, PIN_LENGTH); if (next.length === PIN_LENGTH) { setPin(''); onPin(next); } else setPin(next); }
  useEffect(() => { latest.current = press; });
  useEffect(() => { const on = (e: KeyboardEvent) => { if ((e.target as HTMLElement).closest?.('input,textarea,select') || e.ctrlKey || e.metaKey) return; if (/^\d$/.test(e.key)) latest.current(e.key); else if (e.key === 'Backspace') latest.current('del'); }; addEventListener('keydown', on); return () => removeEventListener('keydown', on); }, []);
  return (
    <div className="pin"><LockIcon size={24} strokeWidth={1.5} aria-hidden /><h3>{title}</h3><p className="muted" role="status">{note}</p>
      <div className="pin-dots" role="img" aria-label={`${pin.length} de ${PIN_LENGTH} números`}>{Array.from({ length: PIN_LENGTH }, (_, i) => <i key={i} data-on={i < pin.length} />)}</div>
      <div className="pin-keys">{['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'].map((k) => k ? <button type="button" key={k} disabled={busy} aria-label={k === 'del' ? 'Borrar un número' : k} onClick={() => press(k)}>{k === 'del' ? <Delete size={22} strokeWidth={1.5} aria-hidden /> : k}</button> : <span key="nada" />)}</div>{children}</div>
  );
}
/** Crear o cambiar el PIN: se escribe dos veces. */
export function PinCreate({ onDone }: { onDone: () => void }) {
  const { store, toast } = useUi(), [once, setOnce] = useState(''), [bad, setBad] = useState(false);
  function take(pin: string) {
    if (!once) { setOnce(pin); setBad(false); return; }
    if (pin !== once) { setOnce(''); setBad(true); return; }
    void makeLock(pin, crypto.randomUUID(), hash).then((lock) => { store.setSettings({ lock }); gate.set(true); onDone(); }, () => toast('Este navegador no puede guardar un PIN.'));
  }
  return <Pad title={once ? 'Repite el PIN' : 'Crea un PIN'} note={bad ? 'No coincidieron. Escribe un PIN nuevo.' : 'Cuatro números para abrir tus cuadernos privados.'} onPin={take} />;
}
/** Lo que se ve en lugar de un cuaderno privado mientras está cerrado. */
export function PinLock({ name }: { name: string }) {
  const { state, store } = useUi(), lock = state.settings.lock, [now, setNow] = useState(() => Date.now()), [bad, setBad] = useState(false), [fresh, setFresh] = useState(false), [asking, setAsking] = useState(false);
  const wait = lock ? waitOf(lock, now) : 0, left = lock ? resetIn(lock, now) : null;
  useEffect(() => { if (!wait) return; const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, [wait]);
  if (!lock || (fresh && left === 0)) return <PinCreate onDone={() => setFresh(false)} />;
  async function take(pin: string) { const at = Date.now(), r = await tryPin(lock!, pin, at, hash); store.setSettings({ lock: r.lock }); setNow(at); setBad(!r.ok); if (r.ok) gate.set(true); }
  return (
    <Pad title={name} note={wait ? `Espera ${wait > 90_000 ? `${Math.ceil(wait / 60_000)} minutos` : `${Math.ceil(wait / 1000)} segundos`} para volver a intentar.` : bad ? 'Ese no es el PIN. Inténtalo de nuevo.' : 'Escribe tu PIN'} busy={wait > 0} onPin={(p) => void take(p)}>
      {left === 0 ? <button type="button" className="linkish" onClick={() => setFresh(true)}>Crear otro PIN</button>
        : left !== null ? <p className="muted">Podrás crear otro PIN en {Math.ceil(left / 3_600_000)} horas.</p>
        : asking ? <div className="pin-ask"><p className="muted">Podrás crear otro dentro de 24 horas. Si recuerdas el PIN antes, solo escríbelo.</p><button type="button" className="btn" onClick={() => { store.setSettings({ lock: askReset(lock, Date.now()) }); setNow(Date.now()); setAsking(false); }}>Pedir otro PIN</button></div>
        : <button type="button" className="linkish" onClick={() => setAsking(true)}>Olvidé mi PIN</button>}
    </Pad>
  );
}
