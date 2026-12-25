import { useEffect, useState } from 'react';
import { useRouter } from 'expo-router';
import { clearDevice, cloud, sb, useCloud } from './cloud';
import { Inset, InsetRow, Text, useUi } from './ui';

/** Cuenta y sincronización, dentro de Ajustes. No aparece si no hay proyecto de Supabase. */
export function Account() {
  const { area, toast } = useUi(), router = useRouter(), s = useCloud(), [email, setEmail] = useState(''), [error, setError] = useState(''), [leaving, setLeaving] = useState(false);
  useEffect(() => { void sb?.auth.getSession().then(({ data }) => setEmail(data.session?.user.email ?? '')); }, [s.on]);
  if (!sb) return null;
  if (!s.on) return <Inset title="Cuenta" note="Con una cuenta, tus registros se guardan en la nube y aparecen en tus otros dispositivos. Solo tú puedes ver tu Diario."><InsetRow label="Entrar o crear cuenta" onPress={() => router.push('/cuenta')} /></Inset>;
  const leave = async () => { setError(''); setLeaving(true); try { await clearDevice(true); await sb!.auth.signOut({ scope: 'local' }); toast('Sesión cerrada'); } catch (x) { setError((x as Error).message); } setLeaving(false); };
  return <>
    <Inset title="Cuenta" note={s.foreign ? 'Lo que hay en este dispositivo es de otra cuenta, así que no se sincroniza. Entra con esa cuenta o quítalo de aquí; no se borra de la nube.' : `Lo que registras se guarda en tu cuenta y aparece en tus otros dispositivos. Solo tú puedes ver tu Diario.${s.stuck ? ` Falta pasar ${s.stuck === 1 ? '1 archivo' : `${s.stuck} archivos`}; se intentará de nuevo.` : ''}`}>
      <InsetRow label="Correo" value={email} />
      {s.foreign ? <InsetRow bad label="Quitar esos datos y usar mi cuenta" onPress={() => { void clearDevice(false).then(() => sb!.auth.refreshSession()); }} /> : <InsetRow label="Sincronizar ahora" value={s.busy ? 'Sincronizando…' : s.at && new Date(s.at).toLocaleTimeString('es-MX', { timeStyle: 'short' })} onPress={() => void cloud.run()} />}
      <InsetRow label="Cerrar sesión" onPress={() => void sb!.auth.signOut({ scope: 'local' })} />
      {!s.foreign && <InsetRow bad label={leaving ? 'Guardando en tu cuenta…' : 'Cerrar sesión y quitar mis datos de aquí'} onPress={() => { if (!leaving) void leave(); }} />}
    </Inset>
    {(error || s.error) && <Text accessibilityRole="alert" size={15} style={{ color: area('health') }}>{error || s.error}</Text>}
  </>;
}
