import { useImperativeHandle, useRef, type Ref } from 'react';
import WebView from 'react-native-webview';
import type { ToMap } from '@habitos/map';
import { mapPage } from './map-page';

export interface FrameHandle { send: (m: ToMap) => void }
/** La página del mapa. Solo puede mostrar el mapa: no abre otras páginas. */
export function MapFrame({ onText, ref }: { onText: (t: string) => void; ref?: Ref<FrameHandle> }) {
  const web = useRef<WebView<object>>(null);
  useImperativeHandle(ref, () => ({ send: (m) => web.current?.injectJavaScript(`habitosMap(${JSON.stringify(m).replace(/\u2028|\u2029/g, '')});true;`) }), []);
  return <WebView<object> ref={web} source={{ html: mapPage, baseUrl: 'https://localhost/' }} originWhitelist={['https://localhost', 'about:*']} onMessage={(e) => onText(e.nativeEvent.data)} scrollEnabled={false} bounces={false} overScrollMode="never" nestedScrollEnabled setSupportMultipleWindows={false} applicationNameForUserAgent="Habitos/0.1" allowsLinkPreview={false} textInteractionEnabled={false} style={{ flex: 1, backgroundColor: 'transparent' }} />;
}
