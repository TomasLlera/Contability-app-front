import { describe, expect, it } from 'vitest';
import { paramsPeriodo, sumarMeses } from '../../src/utils/sumatoria';

describe('sumarMeses', () => {
  it.each([
    ['2026-12', 1, '2027-01'],
    ['2026-01', -1, '2025-12'],
    ['2026-10', -12, '2025-10'],
    ['2026-10', 0, '2026-10'],
  ])('%s %i meses → %s', (mes, n, esperado) => {
    expect(sumarMeses(mes, n)).toBe(esperado);
  });
});

describe('paramsPeriodo', () => {
  it('por mes manda solo el mes', () => {
    expect(paramsPeriodo({ modo: 'mes', mes: '2026-10', desde: '2026-01-01' })).toEqual({ mes: '2026-10' });
  });

  it('por rango deja afuera los extremos vacíos', () => {
    expect(paramsPeriodo({ modo: 'rango', desde: '2026-10-01', hasta: '' })).toEqual({ desde: '2026-10-01', hasta: undefined });
  });

  it('todo el historial no manda filtros', () => {
    expect(paramsPeriodo({ modo: 'todo', mes: '2026-10' })).toEqual({});
  });
});
