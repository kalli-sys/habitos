import { describe, expect, it } from 'vitest';
import { emptyState, newEntry, isBlank, parseGeo, placeName, placesOf, readNote, roundGeo, toNote, tripEntry, tripEntryId } from '../src';

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`, geo = { lat: 19.4204, lng: -99.1819 };
describe('lugares', () => {
  it('separa salidas, anotaciones y lo que falta ubicar', () => {
    const trip = tripEntry({ id: 't1', title: 'Oaxaca', from: '2026-12-01', to: '2026-12-03', geo, photos: [], updatedAt: 'x' }, []);
    const s = { ...emptyState(), trips: [{ id: 't1', print: '', updatedAt: 'x' }], entries: [trip, newEntry(id(1), '2026-12-01', { title: 'a', geo }), newEntry(id(2), '2026-12-01', { title: 'b', geo, tags: ['Viajes'] }), newEntry(id(3), '2026-12-01', { title: 'c', place: 'Puebla' }), newEntry(id(4), '2026-12-01', { title: 'd' })] };
    const p = placesOf(s);
    expect(p.pins.map((x) => [x.id, x.trip])).toEqual([[tripEntryId('t1'), true], [id(1), false], [id(2), true]]);
    expect(p.loose.map((e) => e.id)).toEqual([id(3)]);
  });
  it('una ubicación sola no crea una entrada', () => expect(isBlank(newEntry(id(1), '2026-12-01', { geo }))).toBe(true));
  it('va y vuelve de Obsidian', () => {
    expect(readNote(toNote(newEntry(id(1), '2026-12-01', { title: 'a', geo })), 'a.md').geo).toEqual(geo);
    expect(readNote('---\nubicacion: "hola"\n---\nx', 'a.md').geo).toBeUndefined();
  });
  it('lee, redondea y nombra', () => {
    expect(parseGeo('95, 10')).toBeUndefined(); expect(parseGeo('-12.5,-77')).toEqual({ lat: -12.5, lng: -77 });
    expect(roundGeo({ lat: 19.123456, lng: -99.98768 })).toEqual({ lat: 19.1235, lng: -99.9877 });
    expect(placeName({ district: 'Coyoacán', city: 'Ciudad de México' })).toBe('Coyoacán, Ciudad de México'); expect(placeName({ city: 'Puebla', district: 'Puebla' })).toBe('Puebla'); expect(placeName(undefined)).toBeUndefined();
  });
});
