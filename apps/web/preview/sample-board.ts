import { addDays, newEntry, sampleState, type Board, type DayKey } from '@habitos/core';

const svg = (w: number, h: number, body: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`;
/** Ilustraciones de ejemplo: ocupan el lugar de las fotos de la persona. */
export const scenes: Record<string, string> = {
  'ejemplo-mar': svg(600, 750, '<defs><linearGradient id="a" x2="0" y2="1"><stop stop-color="#5663B8"/><stop offset=".6" stop-color="#F2A88E"/><stop offset="1" stop-color="#FFE3A1"/></linearGradient></defs><rect width="600" height="750" fill="url(#a)"/><circle cx="380" cy="400" r="74" fill="#FFF2C4"/><path d="M0 450h600v300H0z" fill="#33479A"/><path d="M300 470h160M270 510h220M320 555h120M290 610h180" stroke="#FFE3A1" stroke-width="9" stroke-linecap="round" opacity=".7"/><path d="M0 640q150-60 300 0t300 0v110H0z" fill="#E9CFA0"/><path d="M150 420l0 90M150 420q60 30 70 80h-70" stroke="#FBF7E8" fill="#FBF7E8" stroke-width="5"/><path d="M95 512h140q-20 34-60 34h-30q-36 0-50-34z" fill="#8A3B4A"/>'),
  'ejemplo-monte': svg(700, 520, '<rect width="700" height="520" fill="#BFD3EE"/><circle cx="545" cy="110" r="48" fill="#FFF2A1"/><path d="M0 400L190 130l130 180 110-150 270 260v100H0z" fill="#6A7FB5"/><path d="M190 130l52 72-34 20-24-18-32 26-14-20zM430 160l54 52-36 14-24-16-30 18z" fill="#fff"/><path d="M0 420q180-90 360-20t340-20v140H0z" fill="#3B6B57"/><path d="M0 470q240-70 700-10v60H0z" fill="#28503F"/><path d="M330 520q10-60 60-80t20-60" stroke="#E9CFA0" stroke-width="13" fill="none"/>'),
  'ejemplo-casa': svg(560, 560, '<rect width="560" height="560" fill="#E8B98B"/><rect y="400" width="560" height="160" fill="#B9794F"/><rect x="60" y="70" width="190" height="230" rx="95" fill="#CFE3F2"/><path d="M60 230q60-50 100-10t90-10v90H60z" fill="#7FA88A"/><path d="M300 300h210v110H300z" fill="#4F5EB0"/><path d="M285 330q-5-30 25-30v110h-25zM500 300q30 0 25 30v80h-25z" fill="#3F4C96"/><path d="M325 410v26M485 410v26" stroke="#5A3420" stroke-width="10"/><path d="M130 420l-14-100M130 420q-60-60-70-120 60 20 70 120zM130 420q50-70 80-100-10 70-80 100z" fill="#2F6B4F" stroke="#2F6B4F" stroke-width="4"/><path d="M95 415h70l-10 60h-50z" fill="#FBF7E8"/><rect x="330" y="150" width="150" height="100" rx="4" fill="#FFF2A1"/><circle cx="405" cy="200" r="28" fill="#D9694F"/>'),
};
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const wave = (x: number, y: number, w: number): [number, number, number][] => Array.from({ length: 25 }, (_, i) => [Math.round(x + (i / 24) * w), Math.round(y + Math.sin(i / 2.4) * 9), 0.5]);
export const sampleBoard: Board = {
  id: id(200), name: 'Mi visión 2027', year: 2027, background: 'noche', updatedAt: '2026-12-25T00:00:00.000Z',
  items: [
    { id: id(201), kind: 'photo', photo: 'ejemplo-mar', x: 275, y: 370, w: 430, h: 538, r: -3, goalId: id(54) },
    { id: id(202), kind: 'photo', photo: 'ejemplo-monte', x: 725, y: 725, w: 470, h: 349, r: 2, goalId: id(52) },
    { id: id(203), kind: 'photo', photo: 'ejemplo-casa', x: 270, y: 940, w: 390, h: 390, r: 3 },
    { id: id(204), kind: 'quote', text: 'Más mar, menos prisa', x: 740, y: 300, w: 430, h: 300, r: 0, size: 122, color: '#FFE86B' },
    { id: id(205), kind: 'note', text: 'Un lugar propio con mucha luz y plantas.', x: 720, y: 1060, w: 390, h: 190, r: -2, size: 40 },
  ],
  strokes: [{ id: id(206), color: '#93A1FF', width: 10, points: wave(565, 505, 350) }],
};
export const sampleEntry = (today: DayKey) => newEntry(id(304), addDays(today, -2), {
  title: 'Fin de semana junto al mar', text: 'Salimos temprano y llegamos con el sol. **Todo se sintió más lento.**', photos: ['ejemplo-mar', 'ejemplo-monte'], mood: 5, place: 'Costa de Oaxaca', tags: ['Viajes'],
  at: '2026-12-25T00:00:00.000Z', updatedAt: '2026-12-25T00:00:00.000Z',
});
export const sampleRoutines = sampleState('2026-12-25').routines;
