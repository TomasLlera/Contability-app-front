import { describe, expect, it, vi } from 'vitest';
import { fmtFecha, fmtFechaCorta, fmtMesAnio, hoyAR, mesAR, sumarDias } from '../../src/utils/fecha';

describe('hoyAR y mesAR', () => {
  it('a las 23:30 de Argentina sigue siendo el mismo día, aunque en UTC ya sea el siguiente', () => {
    const noche = new Date('2026-10-01T02:30:00Z');
    expect(hoyAR(noche)).toBe('2026-09-30');
    expect(mesAR(noche)).toBe('2026-09');
  });

  it('cambia de día a la medianoche de Argentina', () => {
    expect(hoyAR(new Date('2026-10-14T02:59:59Z'))).toBe('2026-10-13');
    expect(hoyAR(new Date('2026-10-14T03:00:00Z'))).toBe('2026-10-14');
  });

  it('sin argumento usa la fecha actual', () => {
    vi.setSystemTime(new Date('2027-01-01T01:00:00Z'));
    expect(hoyAR()).toBe('2026-12-31');
    expect(mesAR()).toBe('2026-12');
  });
});

describe('sumarDias', () => {
  it.each([
    ['2026-10-31', 1, '2026-11-01'],
    ['2026-01-01', -1, '2025-12-31'],
    ['2028-02-28', 1, '2028-02-29'],
    ['2026-02-28', 1, '2026-03-01'],
    ['2026-10-14', 0, '2026-10-14'],
  ])('%s %i días → %s', (fecha, n, esperado) => {
    expect(sumarDias(fecha, n)).toBe(esperado);
  });
});

describe('formatos de presentación', () => {
  it('fmtFecha devuelve dd/mm/aaaa, también desde un ISO con hora', () => {
    expect(fmtFecha('2026-09-30')).toBe('30/09/2026');
    expect(fmtFecha('2026-09-30T23:00:00Z')).toBe('30/09/2026');
  });

  it('fmtFechaCorta omite el año solo si es el año en curso', () => {
    expect(fmtFechaCorta('2026-09-30')).toBe('30/09');
    expect(fmtFechaCorta('2025-09-30')).toBe('30/09/25');
  });

  it('fmtMesAnio acepta mes o fecha completa', () => {
    expect(fmtMesAnio('2026-09')).toBe('Septiembre 2026');
    expect(fmtMesAnio('2026-01-15')).toBe('Enero 2026');
  });

  it.each([null, undefined, ''])('sin fecha (%s) devuelven texto vacío', valor => {
    expect(fmtFecha(valor)).toBe('');
    expect(fmtFechaCorta(valor)).toBe('');
    expect(fmtMesAnio(valor)).toBe('');
  });

  it('una fecha incompleta devuelve texto vacío', () => {
    expect(fmtFecha('2026-09')).toBe('');
  });
});
