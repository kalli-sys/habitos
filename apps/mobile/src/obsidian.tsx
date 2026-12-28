import { useEffect, useState, useSyncExternalStore } from 'react';
import { AppState as Lifecycle, Linking, Switch, View } from 'react-native';
import { createVaultLink, VAULT_DIR } from '@habitos/core';
import { chooseFolder, forgetFolder, lastFolder } from './folder';
import { prefs, randomUUID, store } from './storage';
import { Inset, InsetRow, Small, Text, useUi } from './ui';

export const link = createVaultLink(store, { get: () => prefs.get('obsidian'), set: (_, v) => prefs.set('obsidian', v) }, randomUUID);

async function resume() {
  if (!link.status.on) return;
  if (!link.status.paused) { await link.run(); return; }
  const f = lastFolder(); if (f) await link.connect(f.vault, f.name, false);
}
/** Obsidian se pone al día al abrir la app y cada vez que se vuelve a ella. */
export function useVaultSync() {
  useEffect(() => { void resume(); const l = Lifecycle.addEventListener('change', (x) => { if (x === 'active') void resume(); }); return () => l.remove(); }, []);
}
export const openNote = async (id: string): Promise<boolean> => {
  const file = link.pathOf(id), name = link.status.name; if (!file) return false;
  try { await Linking.openURL(`obsidian://open?${name === VAULT_DIR ? '' : `vault=${encodeURIComponent(name)}&`}file=${encodeURIComponent(file)}`); return true; } catch { return false; }
};

/** Conexión con Obsidian, dentro de Ajustes. */
export function Obsidian() {
  const { c } = useUi(), s = useSyncExternalStore(link.subscribe, () => link.status), [error, setError] = useState(''), [sure, setSure] = useState(false);
  async function choose() { setError(''); try { const f = await chooseFolder(); if (f) await link.connect(f.vault, f.name, true); } catch (x) { setError((x as Error).message || 'No se pudo abrir esa carpeta.'); } }
  const again = () => { const f = lastFolder(); return f ? link.connect(f.vault, f.name, false) : choose(); };
  const note = !s.on ? 'Elige la carpeta de tu bóveda. Habitos solo escribe en una carpeta «Habitos» dentro de ella. Las notas se guardan como texto normal, sin cifrar.'
    : `Todo queda en la carpeta «Habitos» de tu bóveda. El diario cambia en los dos lados.${s.record ? ' El registro, en «Registro», se escribe solo desde aquí; empieza por la nota «Resumen». Lo que agregues al final de esas notas se conserva. Actívalo en un solo dispositivo.' : ''} Eliminar en un lado no borra en el otro.${s.failed.length ? ` No se ${s.failed.length === 1 ? 'pudo traer 1 nota' : `pudieron traer ${s.failed.length} notas`}: ${s.failed.slice(0, 3).map((x) => x.split('/').pop()).join(', ')}.` : ''}`;
  return <>
    <Inset title="Obsidian" note={note}>
      {!s.on ? <InsetRow label="Conectar mi bóveda de Obsidian" onPress={() => void choose()} /> : <>
        <InsetRow label={s.paused ? 'Conexión en pausa' : 'Conectado'} value={s.name} />
        {s.paused ? <InsetRow label="Volver a conectar" onPress={() => void again()} /> : <InsetRow label="Sincronizar ahora" value={s.busy ? 'Sincronizando…' : s.at && new Date(s.at).toLocaleTimeString('es-MX', { timeStyle: 'short' })} onPress={() => void link.run()} />}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingVertical: 12 }}><View style={{ flex: 1, gap: 2 }}><Text>Incluir todo mi registro</Text><Small>Hábitos, metas, mapa, agua, sueño y ánimo, con una nota por día.</Small></View><Switch accessibilityLabel="Incluir todo mi registro" value={s.record} disabled={s.busy} onValueChange={(v) => void link.setRecord(v)} trackColor={{ true: c.glow, false: c.track }} thumbColor="#fff" ios_backgroundColor={c.track} /></View>
        <InsetRow label={sure ? 'Sí, desconectar. Mis notas se quedan' : 'Desconectar'} onPress={() => { if (!sure) { setSure(true); return; } setSure(false); link.disconnect(); forgetFolder(); }} /></>}
    </Inset>
    {(error || s.error) && <Text accessibilityRole="alert" size={15} style={{ color: c.bad }}>{error || s.error}</Text>}
  </>;
}
