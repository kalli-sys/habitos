import { useImperativeHandle, useRef, type Ref } from 'react';
import WebView from 'react-native-webview';

export interface FrameHandle { send: (m: object) => void }
/** Una página incluida en la app. Solo puede mostrarse a sí misma: no abre otras. */
export function WebPage({ html, title, typing, onText, ref }: { html: string; title: string; /** Verdadero si se escribe con el teclado. */ typing?: boolean; onText: (t: string) => void; ref?: Ref<FrameHandle> }) {
  const web = useRef<WebView<object>>(null);
  useImperativeHandle(ref, () => ({ send: (m) => web.current?.injectJavaScript(`habitosPage(${JSON.stringify(m).replace(/\u2028|\u2029/g, '')});true;`) }), []);
  return <WebView<object> ref={web} source={{ html, baseUrl: 'https://localhost/' }} originWhitelist={['https://localhost', 'about:*']} onMessage={(e) => onText(e.nativeEvent.data)} scrollEnabled={false} bounces={false} overScrollMode="never" nestedScrollEnabled setSupportMultipleWindows={false} applicationNameForUserAgent="Habitos/0.1" allowsLinkPreview={false} textInteractionEnabled={Boolean(typing)} keyboardDisplayRequiresUserAction={false} hideKeyboardAccessoryView onContentProcessDidTerminate={() => web.current?.reload()} accessibilityLabel={title} style={{ flex: 1, backgroundColor: 'transparent' }} />;
}
