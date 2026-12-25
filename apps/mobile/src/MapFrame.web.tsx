import { useEffect, useImperativeHandle, useRef, type Ref } from 'react';
import type { ToMap } from '@habitos/map';
import { mapPage } from './map-page';

export interface FrameHandle { send: (m: ToMap) => void }
export function MapFrame({ onText, ref }: { onText: (t: string) => void; ref?: Ref<FrameHandle> }) {
  const box = useRef<HTMLIFrameElement>(null), now = useRef(onText);
  useEffect(() => { now.current = onText; });
  useEffect(() => { const hear = (e: MessageEvent) => { if (e.source === box.current?.contentWindow && typeof e.data === 'string') now.current(e.data); }; addEventListener('message', hear); return () => removeEventListener('message', hear); }, []);
  useImperativeHandle(ref, () => ({ send: (m) => box.current?.contentWindow?.postMessage(m, '*') }), []);
  return <iframe ref={box} title="Mapa" srcDoc={mapPage} sandbox="allow-scripts" style={{ border: 0, width: '100%', height: '100%', display: 'block' }} />;
}
