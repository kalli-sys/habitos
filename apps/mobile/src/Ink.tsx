import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState as Lifecycle, Modal, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path, Rect, Text as SvgText, TSpan } from 'react-native-svg';
import { inkShapes, LINE, PAGE, paperPath, paperText, paperTones, readSheet, type InkPage, type InkSheet, type ToInk } from '@habitos/core';
import { inkPage } from './ink-page';
import { link } from './obsidian';
import { readInk, saveInk, savePicture, sharePage, useArrivals } from './photos';
import { prefs } from './storage';
import { Small, useUi } from './ui';
import { WebPage, type FrameHandle } from './WebPage';

/** Pantalla completa para escribir con el lápiz o el dedo. Es la misma de la web; los archivos se guardan aquí. */
export function InkScreen({ pages, at, paper, onPages, onDone }: { pages: InkPage[]; at: number; paper?: InkPage['paper']; onPages: (p: InkPage[]) => void; onDone: () => void }) {
  const { c, state, still } = useUi(), inset = useSafeAreaInsets(), frame = useRef<FrameHandle>(null), now = useRef(pages), [ready, setReady] = useState(false);
  const send = (m: ToInk) => frame.current?.send(m);
  // Al dejar la app se guarda lo último que se escribió.
  useEffect(() => { const l = Lifecycle.addEventListener('change', (x) => { if (x !== 'active') frame.current?.send({ do: 'save' } satisfies ToInk); }); return () => l.remove(); }, []);
  async function answer(n: number, work: () => Promise<string | void>, error: string) { try { send({ do: 'answer', n, value: (await work()) ?? undefined }); } catch { send({ do: 'answer', n, error }); } }
  function hear(text: string) {
    let m: { ink?: string; value: unknown; n: number }; try { m = JSON.parse(text) as typeof m; } catch { return; }
    const v = m.value as { id: string; json: string; data: string; kind: 'png' | 'pdf' };
    // «open» llega también si el sistema vuelve a cargar la página para ahorrar memoria.
    if (m.ink === 'open') { send({ do: 'start', start: { pages: now.current, at, theme: state.settings.theme, still, prefs: prefs.get('lapiz'), pictures: link.status.on, paper } }); setReady(true); }
    else if (m.ink === 'pages') { now.current = m.value as InkPage[]; onPages(now.current); }
    else if (m.ink === 'prefs') prefs.set('lapiz', m.value as string);
    else if (m.ink === 'done') onDone();
    else if (m.ink === 'get') void answer(m.n, () => readInk(m.value as string), 'No se pudo abrir la hoja.');
    else if (m.ink === 'put') void answer(m.n, () => saveInk(v.id, v.json), 'No se pudo guardar. Revisa el espacio de tu dispositivo.');
    else if (m.ink === 'picture') void answer(m.n, () => savePicture(v.id, v.data), 'No se pudo guardar la imagen.');
    else if (m.ink === 'share') void answer(m.n, () => sharePage(v.kind, v.data), 'No se pudo exportar la hoja.');
  }
  return (
    <Modal visible animationType={still ? 'none' : 'fade'} statusBarTranslucent navigationBarTranslucent onRequestClose={() => send({ do: 'done' })}>
      <View accessibilityViewIsModal style={{ flex: 1, backgroundColor: c.bg, paddingTop: inset.top, paddingBottom: inset.bottom, paddingLeft: inset.left, paddingRight: inset.right }}>
        <WebPage html={inkPage} title="Escribir a mano" typing ref={frame} onText={hear} />
        {!ready && <View style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: c.bg }}><ActivityIndicator color={c.ink2} accessibilityLabel="Abriendo la hoja" /></View>}
      </View>
    </Modal>
  );
}

/** Una hoja ya escrita, para verla sin editarla. */
export function Leaf({ page, top }: { page: InkPage; /** Solo la parte de arriba, para las tarjetas. */ top?: boolean }) {
  const { c } = useUi(), arrivals = useArrivals(), [sheet, setSheet] = useState<InkSheet | null | undefined>(undefined), tone = paperTones[page.tone];
  useEffect(() => { let on = true; void (page.ink ? readInk(page.ink) : Promise.resolve(undefined)).then((json) => { if (on) setSheet(readSheet(json)); }); return () => { on = false; }; }, [page.ink, arrivals]);
  const h = top ? PAGE.w * 0.625 : PAGE.h;
  return (
    <View style={{ width: '100%', aspectRatio: PAGE.w / h, backgroundColor: tone.fill }}>
      <Svg width="100%" height="100%" viewBox={`0 0 ${PAGE.w} ${h}`}>
        <Rect width={PAGE.w} height={h} fill={tone.fill} />
        {page.paper !== 'blank' && <Path d={paperPath(page.paper)} stroke={tone.rule} strokeWidth={page.paper === 'dots' ? 5 : 1.5} strokeLinecap="round" fill="none" />}
        {paperText(page.paper).map((t) => <SvgText key={t.text} x={t.x} y={t.y} fill={tone.soft} fontSize={t.size} fontFamily="Newsreader_400Regular">{t.text}</SvgText>)}
        {sheet && inkShapes(sheet.strokes).map((s, i) => <Path key={i} d={s.d} fill={s.color} fillOpacity={s.alpha} />)}
        {sheet?.texts.map((t) => <SvgText key={t.id} fill={t.color} fontSize={t.size} fontFamily="Newsreader_400Regular">{t.lines.map((l, i) => <TSpan key={i} x={t.x} y={t.y + t.size * (LINE * i + 0.98)}>{l || ' '}</TSpan>)}</SvgText>)}
      </Svg>
      {sheet === null && <Small style={{ position: 'absolute', left: 16, right: 16, top: 16, color: c.ink3 }}>Esta hoja no está en este dispositivo.</Small>}
    </View>
  );
}
