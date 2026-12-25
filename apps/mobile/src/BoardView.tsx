import { useId, useState, type ComponentRef, type ReactNode, type Ref } from 'react';
import { Image, Text as RNText, View, type ViewProps } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { background, BOARD, goalProgress, inkPath, inkWidth, NOTE, type Board, type BoardItem } from '@habitos/core';
import { photoUri } from './photos';
import { typeface, useUi } from './ui';

/** Dibujo del tablero a cualquier tamaño. `onSize` informa el alto real de cada texto, en unidades del tablero. */
export function BoardView({ board, live, selected, onSize, plain, box, children, ...rest }: { board: Board; live?: BoardItem | null; selected?: string | null; onSize?: (id: string, h: number) => void; /** Sin porcentajes ni selección, para guardarlo como imagen. */ plain?: boolean; box?: Ref<ComponentRef<typeof View>>; children?: ReactNode } & ViewProps) {
  const { state, idx, today } = useUi();
  const [width, setWidth] = useState(0);
  const k = width / BOARD.w, bg = background(board.background), key = `f${useId().replace(/\W/g, "")}`;
  const picture = (id: string | undefined, style: object) => { const uri = photoUri(id); return uri ? <Image source={{ uri }} style={style} resizeMode="cover" /> : <View style={[style, { backgroundColor: '#FFFFFF22' }]} />; };
  return (
    <View {...rest} ref={box} collapsable={false} onLayout={(e) => { setWidth(e.nativeEvent.layout.width); rest.onLayout?.(e); }} style={[{ width: '100%', aspectRatio: BOARD.w / BOARD.h, borderRadius: plain ? 0 : 18, overflow: 'hidden', backgroundColor: bg.to }, rest.style]}>
      <Svg width="100%" height="100%" style={{ position: 'absolute' }}><Defs><LinearGradient id={key} x1="20%" y1="0" x2="80%" y2="100%"><Stop offset="0" stopColor={bg.from} /><Stop offset="1" stopColor={bg.to} /></LinearGradient></Defs><Rect width="100%" height="100%" fill={`url(#${key})`} /></Svg>
      {width > 0 && board.items.map((saved) => {
        const i = live?.id === saved.id ? live : saved, g = state.goals.find((x) => x.id === i.goalId), pct = g && goalProgress(g, state.habits, idx, today).pct;
        const tag = !plain && (i.doneOn ? 'Cumplida' : pct === undefined ? null : `${pct}%`), photo = i.kind === 'photo', note = i.kind === 'note', size = (i.size ?? 80) * k;
        // El texto se centra con un contenedor sin alto propio, porque su altura depende de cuántas líneas ocupe.
        return (
          <View key={i.id} pointerEvents="none" style={{ position: 'absolute', left: (i.x - i.w / 2) * k, top: (i.y - 2000) * k, width: i.w * k, height: 4000 * k, justifyContent: 'center' }}>
            <View accessible={!plain} accessibilityLabel={i.text || (g ? `Foto de ${g.name}` : 'Foto')} onLayout={(e) => onSize?.(i.id, e.nativeEvent.layout.height / k)}
              style={{ transform: [{ rotate: `${i.r}deg` }], ...(photo && { height: i.h * k }), ...(note && { backgroundColor: NOTE.paper, padding: size * NOTE.pad, borderRadius: 14 * k }), ...(selected === i.id && !plain && { outlineWidth: 2, outlineColor: NOTE.paper, outlineStyle: 'solid', outlineOffset: 3 }) }}>
              {photo ? <>{picture(i.real ?? i.photo, { width: '100%', height: '100%', borderRadius: 18 * k })}{i.real && picture(i.photo, { position: 'absolute', left: '5%', bottom: '5%', width: '28%', height: '28%', borderRadius: 10 * k, borderWidth: 5 * k, borderColor: '#fff' })}</>
                : <RNText allowFontScaling={false} style={note ? typeface({ fontSize: size, lineHeight: size * 1.35, color: NOTE.ink, fontWeight: '500' }) : { fontSize: size, lineHeight: size * 1.04, color: i.color, fontFamily: 'BigShoulders_800ExtraBold', textAlign: 'center' }}>{note ? i.text : i.text?.toLocaleUpperCase('es')}</RNText>}
              {tag && <View style={{ position: 'absolute', ...(photo ? { right: 14 * k, top: 14 * k } : { alignSelf: 'center', bottom: -46 * k }), backgroundColor: '#0C110E', borderRadius: 40 * k, paddingHorizontal: 16 * k, paddingVertical: 6 * k }}><RNText allowFontScaling={false} style={typeface({ color: NOTE.paper, fontWeight: '600', fontSize: Math.max(7, 28 * k) })}>{tag}</RNText></View>}
            </View>
          </View>
        );
      })}
      <Svg pointerEvents="none" width="100%" height="100%" viewBox={`0 0 ${BOARD.w} ${BOARD.h}`} style={{ position: 'absolute' }}>{board.strokes.map((x) => <Path key={x.id} d={inkPath(x)} stroke={x.color} strokeWidth={inkWidth(x)} fill="none" strokeLinecap="round" strokeLinejoin="round" />)}</Svg>
      {children}
    </View>
  );
}
