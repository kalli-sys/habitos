import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState as Lifecycle, Modal, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { G, Image as SvgImage, Path, Rect, Text as SvgText, TSpan } from 'react-native-svg';
import { paletteOf, frameOf, inkShapes, LINE, pageSize, paperColors, paperPath, paperText, readSheet, stickerOf, stickerParts, tiltOf, type FirstPage, type Geo, type InkPage, type InkSheet, type OwnPaper, type Paste, type PenText, type ToInk } from '@habitos/core';
import { inkPage } from './ink-page';
import { link } from './obsidian';
import { importPhotos, photoData, photoUri, readInk, saveInk, savePicture, sharePage, useArrivals } from './photos';
import { MapPicker } from './Places';
import { prefs, store } from './storage';
import { Small, useUi } from './ui';
import { WebPage, type FrameHandle } from './WebPage';

/** Pantalla completa para escribir con el lápiz o el dedo. Es la misma de la web; los archivos se guardan aquí. */
export function InkScreen({ pages, at, first, place, onPages, onDone }: { pages: InkPage[]; at: number; /** Cómo empieza la primera hoja. */ first?: FirstPage; /** Lugar de la entrada, para abrir ahí el mapa. */ place?: Geo; onPages: (p: InkPage[]) => void; onDone: () => void }) {
  const { c, state, still } = useUi(), inset = useSafeAreaInsets(), frame = useRef<FrameHandle>(null), now = useRef(pages), [ready, setReady] = useState(false), [mapping, setMapping] = useState<number | null>(null);
  const send = (m: ToInk) => frame.current?.send(m);
  // Al dejar la app se guarda lo último que se escribió.
  useEffect(() => { const l = Lifecycle.addEventListener('change', (x) => { if (x !== 'active') frame.current?.send({ do: 'save' } satisfies ToInk); }); return () => l.remove(); }, []);
  async function answer(n: number, work: () => Promise<string | void>, error: string) { try { send({ do: 'answer', n, value: (await work()) ?? undefined }); } catch { send({ do: 'answer', n, error }); } }
  function hear(text: string) {
    let m: { ink?: string; value: unknown; n: number }; try { m = JSON.parse(text) as typeof m; } catch { return; }
    const v = m.value as { id: string; json: string; data: string; kind: 'png' | 'pdf' };
    // «open» llega también si el sistema vuelve a cargar la página para ahorrar memoria.
    if (m.ink === 'open') { send({ do: 'start', start: { pages: now.current, at, theme: state.settings.theme, palette: paletteOf(state.settings), still, prefs: prefs.get('lapiz'), pictures: link.status.on, first, own: state.papers } }); setReady(true); }
    else if (m.ink === 'pages') { now.current = m.value as InkPage[]; onPages(now.current); }
    else if (m.ink === 'prefs') prefs.set('lapiz', m.value as string);
    else if (m.ink === 'done') onDone();
    else if (m.ink === 'get') void answer(m.n, () => readInk(m.value as string), 'No se pudo abrir la hoja.');
    else if (m.ink === 'photo') void answer(m.n, () => photoData(m.value as string), 'No se pudo abrir una foto.');
    else if (m.ink === 'pick') void answer(m.n, async () => JSON.stringify(await importPhotos(m.value as number)), 'No se pudieron agregar las fotos.');
    else if (m.ink === 'map') setMapping(m.n);
    else if (m.ink === 'own') { try { store.savePaper(m.value as OwnPaper); send({ do: 'answer', n: m.n }); } catch (x) { send({ do: 'answer', n: m.n, error: (x as Error).message }); } }
    else if (m.ink === 'disown') store.removePaper(m.value as string);
    else if (m.ink === 'put') void answer(m.n, () => saveInk(v.id, v.json), 'No se pudo guardar. Revisa el espacio de tu dispositivo.');
    else if (m.ink === 'picture') void answer(m.n, () => savePicture(v.id, v.data), 'No se pudo guardar la imagen.');
    else if (m.ink === 'share') void answer(m.n, () => sharePage(v.kind, v.data), 'No se pudo exportar la hoja.');
  }
  return (
    <Modal visible animationType={still ? 'none' : 'fade'} statusBarTranslucent navigationBarTranslucent onRequestClose={() => send({ do: 'done' })}>
      <View accessibilityViewIsModal style={{ flex: 1, backgroundColor: c.bg, paddingTop: inset.top, paddingBottom: inset.bottom, paddingLeft: inset.left, paddingRight: inset.right }}>
        <WebPage html={inkPage} title="Escribir a mano" typing ref={frame} onText={hear} />
        {mapping !== null && <MapPicker at={place} onDone={(v) => { send({ do: 'answer', n: mapping, value: JSON.stringify(v) }); setMapping(null); }} />}
        {!ready && <View style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: c.bg }}><ActivityIndicator color={c.ink2} accessibilityLabel="Abriendo la hoja" /></View>}
      </View>
    </Modal>
  );
}

const spin = (o: PenText | Paste) => { const b = tiltOf(o); return b.r ? `rotate(${(b.r * 180) / Math.PI} ${b.x + b.w / 2} ${b.y + b.h / 2})` : undefined; };
/** Una foto o un sticker pegado en la hoja. */
function Pasted({ i }: { i: Paste }) {
  const st = stickerOf(i.sticker), m = frameOf(i), uri = photoUri(i.photo), at = { x: i.x + m, y: i.y + m, width: i.w - 2 * m, height: i.h - 2 * m };
  if (st) return <G transform={spin(i)}><G transform={`translate(${i.x} ${i.y}) scale(${i.w / st.w} ${i.h / st.h})`}>{stickerParts(st).map((p, k) => <Path key={k} d={p.d} fill={p.fill ?? 'none'} stroke={p.line} strokeWidth={p.width} strokeLinecap="round" strokeLinejoin="round" opacity={p.alpha ?? 1} transform={p.dy ? `translate(0 ${p.dy})` : undefined} />)}</G></G>;
  return <G transform={spin(i)}>{m > 0 && <><Rect x={i.x + 2} y={i.y + 5} width={i.w} height={i.h} fill="#000000" fillOpacity={0.1} /><Rect x={i.x} y={i.y} width={i.w} height={i.h} fill="#FFFFFF" /></>}{uri ? <SvgImage {...at} href={{ uri }} preserveAspectRatio="none" /> : <Rect {...at} fill="#808480" fillOpacity={0.22} />}</G>;
}

/** Una hoja ya escrita, para verla sin editarla. */
export function Leaf({ page, top }: { page: InkPage; /** Solo la parte de arriba, para las tarjetas. */ top?: boolean }) {
  const { c } = useUi(), arrivals = useArrivals(), [sheet, setSheet] = useState<InkSheet | null | undefined>(undefined), tone = paperColors(page), { w, h: full } = pageSize(page);
  useEffect(() => { let on = true; void (page.ink ? readInk(page.ink) : Promise.resolve(undefined)).then((json) => { if (on) setSheet(readSheet(json)); }); return () => { on = false; }; }, [page.ink, arrivals]);
  const h = top ? w * 0.625 : full;
  return (
    <View style={{ width: '100%', aspectRatio: w / h, backgroundColor: tone.fill }}>
      <Svg width="100%" height="100%" viewBox={`0 0 ${w} ${h}`}>
        <Rect width={w} height={h} fill={tone.fill} />
        {page.paper !== 'blank' && <Path d={paperPath(page)} stroke={tone.rule} strokeWidth={page.paper === 'dots' ? 5 : 1.5} strokeLinecap="round" fill="none" />}
        {paperText(page).map((t) => <SvgText key={t.text} x={t.x} y={t.y} fill={tone.soft} fontSize={t.size} fontFamily="Newsreader_400Regular">{t.text}</SvgText>)}
        {sheet?.items.map((i) => <Pasted key={i.id} i={i} />)}
        {sheet && inkShapes(sheet.strokes).map((s, i) => <Path key={i} d={s.d} fill={s.color} fillOpacity={s.alpha} />)}
        {sheet?.texts.map((t) => <SvgText key={t.id} transform={spin(t)} fill={t.color} fontSize={t.size} fontFamily="Newsreader_400Regular">{t.lines.map((l, i) => <TSpan key={i} x={t.x} y={t.y + t.size * (LINE * i + 0.98)}>{l || ' '}</TSpan>)}</SvgText>)}
      </Svg>
      {sheet === null && <Small style={{ position: 'absolute', left: 16, right: 16, top: 16, color: c.ink3 }}>Esta hoja no está en este dispositivo.</Small>}
    </View>
  );
}
