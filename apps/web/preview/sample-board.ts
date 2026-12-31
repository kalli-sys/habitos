import { addDays, emptySheet, monthsBefore, newEntry, sampleState, type InkPage, type InkSheet, type Board, type DayKey, type Letter } from '@habitos/core';

const svg = (w: number, h: number, body: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`;
/** Ilustraciones de ejemplo: ocupan el lugar de las fotos de la persona. */
export const scenes: Record<string, string> = {
  'ejemplo-mar': svg(600, 750, '<defs><linearGradient id="a" x2="0" y2="1"><stop offset="0" stop-color="#33505A"/><stop offset="0.45" stop-color="#8E9C94"/><stop offset="0.72" stop-color="#DDBE9C"/><stop offset="1" stop-color="#EBD3B0"/></linearGradient><linearGradient id="b" x2="0" y2="1"><stop offset="0" stop-color="#A79A86"/><stop offset="0.12" stop-color="#5F7B7C"/><stop offset="0.6" stop-color="#2B4A50"/><stop offset="1" stop-color="#1E383D"/></linearGradient><radialGradient id="c"><stop stop-color="#FFF3DC"/><stop offset=".3" stop-color="#F7DFBA" stop-opacity=".55"/><stop offset="1" stop-color="#F0CFA4" stop-opacity="0"/></radialGradient><filter id="d"><feGaussianBlur stdDeviation="5 1.4"/></filter></defs><rect width="600" height="750" fill="url(#a)"/><circle cx="350" cy="372" r="210" fill="url(#c)"/><circle cx="350" cy="372" r="30" fill="#FFF5E2"/><path d="M0 420l90-14 80 8 70-5 60 11z" fill="#5D7271"/><path d="M0 418h600v332H0z" fill="url(#b)"/><g filter="url(#d)" fill="#F6DFBD"><rect x="305.0" y="424" width="90" height="4" opacity="0.8"/><rect x="315.0" y="436" width="70" height="3" opacity="0.6"/><rect x="290.0" y="450" width="120" height="4" opacity="0.5"/><rect x="308.0" y="468" width="84" height="4" opacity="0.42"/><rect x="275.0" y="490" width="150" height="5" opacity="0.34"/><rect x="295.0" y="518" width="110" height="5" opacity="0.26"/><rect x="260.0" y="552" width="180" height="6" opacity="0.2"/><rect x="285.0" y="596" width="130" height="6" opacity="0.14"/><rect x="245.0" y="650" width="210" height="8" opacity="0.1"/></g>'),
  'ejemplo-monte': svg(700, 520, '<defs><linearGradient id="a" x2="0" y2="1"><stop offset="0" stop-color="#8FA3A4"/><stop offset="0.6" stop-color="#D5CFBF"/><stop offset="1" stop-color="#E4DAC6"/></linearGradient><linearGradient id="b" x2="0" y2="1"><stop offset="0" stop-color="#7C9093"/><stop offset="1" stop-color="#B9BFB6"/></linearGradient><linearGradient id="c" x2="0" y2="1"><stop offset="0" stop-color="#4F6A69"/><stop offset="1" stop-color="#8FA19A"/></linearGradient><linearGradient id="d" x2="0" y2="1"><stop offset="0" stop-color="#2C4743"/><stop offset="1" stop-color="#1B302D"/></linearGradient></defs><rect width="700" height="520" fill="url(#a)"/><path d="M0 290L90 220l70 40L300 90l80 90 50-30 130 130 80-40 60 40v240H0z" fill="url(#b)"/><path d="M0 350l120-70 90 50 130-110 110 90 90-50 160 110v150H0z" fill="url(#c)"/><path d="M0 430q120-60 260-30t240-20 200 20v120H0z" fill="url(#d)"/>'),
  'ejemplo-casa': svg(560, 560, '<rect width="560" height="560" fill="#E8B98B"/><rect y="400" width="560" height="160" fill="#B9794F"/><rect x="60" y="70" width="190" height="230" rx="95" fill="#CFE3F2"/><path d="M60 230q60-50 100-10t90-10v90H60z" fill="#7FA88A"/><path d="M300 300h210v110H300z" fill="#4F5EB0"/><path d="M285 330q-5-30 25-30v110h-25zM500 300q30 0 25 30v80h-25z" fill="#3F4C96"/><path d="M325 410v26M485 410v26" stroke="#5A3420" stroke-width="10"/><path d="M130 420l-14-100M130 420q-60-60-70-120 60 20 70 120zM130 420q50-70 80-100-10 70-80 100z" fill="#2F6B4F" stroke="#2F6B4F" stroke-width="4"/><path d="M95 415h70l-10 60h-50z" fill="#FBF7E8"/><rect x="330" y="150" width="150" height="100" rx="4" fill="#FFF2A1"/><circle cx="405" cy="200" r="28" fill="#D9694F"/>'),
};
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
export const sampleBoard: Board = {
  id: id(200), name: 'Mi visión 2027', year: 2027, background: 'noche', updatedAt: '2026-12-25T00:00:00.000Z',
  items: [
    { id: id(201), kind: 'photo', photo: 'ejemplo-mar', x: 340, y: 445, w: 540, h: 750, r: 0, goalId: id(54) },
    { id: id(202), kind: 'photo', photo: 'ejemplo-monte', x: 780, y: 445, w: 300, h: 750, r: 0, goalId: id(52) },
    { id: id(204), kind: 'quote', text: 'Más mar, menos prisa', x: 500, y: 1035, w: 860, h: 110, r: 0, size: 84, color: '#F3F1EA' },
  ],
  strokes: [],
};
/** Una hoja libre de ejemplo, con fotos, stickers y texto. */
export const samplePage: InkPage = { id: id(401), paper: 'blank', tone: 'light', ink: 'ejemplo-hoja', photos: ['ejemplo-mar', 'ejemplo-monte'] };
const text = (n: string, x: number, y: number, w: number, size: number, t: string, r = 0) => ({ id: n, x, y, w, size, color: '#1B201D', text: t, lines: t.split('\n'), r });
export const sampleSheet: InkSheet = { ...emptySheet(),
  items: [
    { id: 'f1', photo: 'ejemplo-mar', x: 80, y: 250, w: 480, h: 600, r: -0.05, frame: true }, { id: 'f2', photo: 'ejemplo-monte', x: 455, y: 760, w: 470, h: 349, r: 0.06, frame: true },
    { id: 'c1', sticker: 'tape-sand', x: 200, y: 232, w: 230, h: 46, r: -0.1 }, { id: 'c2', sticker: 'tape-jade', x: 600, y: 735, w: 210, h: 42, r: 0.09 },
    { id: 's1', sticker: 'sun', x: 690, y: 250, w: 170, h: 170, r: 0 }, { id: 's2', sticker: 'leaf', x: 330, y: 1010, w: 150, h: 150, r: -0.3 }, { id: 's3', sticker: 'heart', x: 820, y: 1170, w: 100, h: 100, r: 0.2 },
  ],
  texts: [text('t1', 90, 90, 820, 78, 'Junto al mar'), text('t2', 630, 470, 300, 38, 'Llegamos justo\ncuando salía\nel sol.', 0.04), text('t3', 90, 1200, 700, 38, 'Volver antes de que termine\nel próximo verano.')],
};
export const sampleEntry = (today: DayKey) => newEntry(id(304), addDays(today, -2), {
  title: 'Fin de semana junto al mar', text: 'Salimos temprano y llegamos con el sol. **Todo se sintió más lento.**', photos: ['ejemplo-mar', 'ejemplo-monte'], pages: [samplePage], mood: 5, place: 'Costa de Oaxaca', geo: { lat: 15.8610, lng: -97.0720 }, tags: ['Viajes'], notebook: '00000000-0000-4000-8000-000000000351',
  at: '2026-12-25T00:00:00.000Z', updatedAt: '2026-12-25T00:00:00.000Z',
});
/** Momentos de otras fechas, para que Recuerdos tenga algo que mostrar. */
export const sampleMemories = (today: DayKey) => [
  newEntry(id(311), monthsBefore(today, 12), { title: 'Cerramos el año en la montaña', text: 'Subimos temprano. Arriba no había señal y nadie la extrañó.', photos: ['ejemplo-monte'], mood: 5, place: 'Valle de Bravo', geo: { lat: 19.1951, lng: -100.1331 }, tags: ['Viajes'], favorite: true }),
  newEntry(id(312), monthsBefore(today, 1), { title: 'La casa por fin huele a café', text: 'Acomodamos los libros y abrimos todas las ventanas.', photos: ['ejemplo-casa'], mood: 4, place: 'Coyoacán', tags: ['Casa'] }),
  newEntry(id(313), addDays(monthsBefore(today, 1), -9), { text: 'Terminé el libro que llevaba meses en la mesa. Me gustó más el camino que el final.', mood: 4 }),
  newEntry(id(314), addDays(monthsBefore(today, 3), 2), { title: 'Primera vez en Guanajuato', text: 'Nos perdimos en los callejones a propósito.', photos: ['ejemplo-casa', 'ejemplo-monte'], mood: 5, place: 'Guanajuato', geo: { lat: 21.0190, lng: -101.2574 }, tags: ['Viajes'], favorite: true }),
  newEntry(id(315), addDays(monthsBefore(today, 3), 3), { title: 'Desayuno en la plaza', text: 'Pan dulce, dos cafés y ninguna prisa.', mood: 5, place: 'Guanajuato', geo: { lat: 21.0170, lng: -101.2530 }, tags: ['Viajes'] }),
].map((e) => ({ ...e, at: '2026-12-25T00:00:00.000Z', updatedAt: '2026-12-25T00:00:00.000Z' }));
/** Una carta que ya se puede abrir y otra sellada, para ver las dos. */
export const sampleLetters = (today: DayKey): Letter[] => [
  { id: id(501), title: 'Carta de ejemplo', text: 'Hola:\n\nTe escribo hace un mes. Quería que supieras que empezar pequeño sí funcionó: diez minutos al día, sin prisa.\n\nSi algo no salió, no pasa nada. Sigue siendo tuyo el camino.\n\nUn abrazo de tu yo de antes.', written: monthsBefore(today, 1), opens: today, updatedAt: '2026-12-25T00:00:00.000Z' },
  { id: id(502), title: 'Ejemplo: para dentro de un año', text: 'Ojalá hayas vuelto al mar.', written: today, opens: monthsBefore(today, -12), updatedAt: '2026-12-25T00:00:00.000Z' },
];
export const sampleRoutines = sampleState('2026-12-25').routines;
