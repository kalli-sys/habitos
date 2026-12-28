import { useEffect, useImperativeHandle, useRef, type Ref } from 'react';

export interface FrameHandle { send: (m: object) => void }
export function WebPage({ html, title, onText, ref }: { html: string; title: string; /** Verdadero si se escribe con el teclado. */ typing?: boolean; onText: (t: string) => void; ref?: Ref<FrameHandle> }) {
  const box = useRef<HTMLIFrameElement>(null), now = useRef(onText);
  useEffect(() => { now.current = onText; });
  useEffect(() => { const hear = (e: MessageEvent) => { if (e.source === box.current?.contentWindow && typeof e.data === 'string') now.current(e.data); }; addEventListener('message', hear); return () => removeEventListener('message', hear); }, []);
  useImperativeHandle(ref, () => ({ send: (m) => box.current?.contentWindow?.postMessage(m, '*') }), []);
  return <iframe ref={box} title={title} srcDoc={html} sandbox="allow-scripts" style={{ border: 0, width: '100%', height: '100%', display: 'block' }} />;
}
