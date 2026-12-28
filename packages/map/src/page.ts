import { mapCss } from './css';
import { MapSurface, type MapOptions } from './surface';
import { pinLooks } from './style';
import type { Geo, MapPin } from '@habitos/core';

// El mapa dentro de una página propia: así la app móvil usa el mismo en iPhone y Android, sin claves de otros servicios.
export type ToMap = { do: 'start'; options: MapOptions } | { do: 'pins'; pins: MapPin[] } | { do: 'pick'; at: Geo | null } | { do: 'here'; at: Geo } | { do: 'go'; at: Geo } | { do: 'theme'; theme: MapOptions['theme'] } | { do: 'zoom'; by: number } | { do: 'fit' } | { do: 'snap' };
const send = (event: string, value: unknown = null, extra: unknown = null) => { const text = JSON.stringify({ map: event, value, extra }), w = window as unknown as { ReactNativeWebView?: { postMessage(t: string): void } }; if (w.ReactNativeWebView) w.ReactNativeWebView.postMessage(text); else parent.postMessage(text, '*'); };

document.head.append(Object.assign(document.createElement('style'), { textContent: `html,body,#map{height:100%;margin:0;background:transparent;font-family:-apple-system,BlinkMacSystemFont,sans-serif}${mapCss}` }));
let map: MapSurface | undefined;
const act = (m: ToMap) => {
  if (m.do === 'start') {
    if (map) return;
    document.documentElement.style.cssText = `--glow:${pinLooks[m.options.theme].note};--card:${m.options.theme.endsWith('light') ? '#fff' : pinLooks[m.options.theme].count}`;
    try { map = new MapSurface(document.getElementById('map')!, m.options, { pins: (v) => send('pins', v), area: (v, camera) => send('area', v, camera), pick: (v) => send('pick', v), streets: (v) => send('streets', v) }); send('ready'); } catch { send('failed'); }
  } else if (m.do === 'pins') map?.setPins(m.pins); else if (m.do === 'pick') map?.setPick(m.at); else if (m.do === 'here') map?.showHere(m.at); else if (m.do === 'go') map?.goTo(m.at); else if (m.do === 'theme') map?.setTheme(m.theme); else if (m.do === 'zoom') map?.zoom(m.by); else if (m.do === 'snap') void map?.snap().then((v) => send('snap', v)).catch(() => send('snap')); else map?.fit();
};
Object.assign(window, { habitosPage: act });
// En el navegador llega por mensajes; solo se atiende a quien contiene esta página.
addEventListener('message', (e) => { if (parent !== window && e.source === parent) act(e.data as ToMap); });
// Mientras un dedo mueve el mapa, la pantalla que lo contiene no debe desplazarse.
for (const [name, on] of [['touchstart', true], ['touchend', false], ['touchcancel', false]] as const) addEventListener(name, (e) => { if (on || !(e as TouchEvent).touches.length) send('hold', on); }, { passive: true, capture: true });
send('open');
