import { describe, expect, it } from 'vitest';
import { fmtMoneda, fmtMonedaCompacta, fmtNum, fmtNum2, fmtPct } from '../../src/utils/formato';
import { plano } from '../ayudas';

describe('fmtMoneda', () => {
  it('usa punto de miles y coma decimal, siempre con centavos', () => {
    expect(plano(fmtMoneda(1234567.891))).toBe('$ 1.234.567,89');
    expect(plano(fmtMoneda(5))).toBe('$ 5,00');
  });

  it('con decimales: 0 redondea al peso', () => {
    expect(plano(fmtMoneda(1234.5, { decimales: 0 }))).toBe('$ 1.235');
  });

  it('conserva el signo de los negativos', () => {
    expect(plano(fmtMoneda(-50))).toBe('-$ 50,00');
  });

  it.each([null, undefined, '', 'abc', NaN])('un valor que no es número (%s) se muestra como cero', valor => {
    expect(plano(fmtMoneda(valor))).toBe('$ 0,00');
  });
});

describe('fmtMonedaCompacta', () => {
  it.each([
    [999, '$ 999'],
    [850000, '$ 850 mil'],
    [6170000, '$ 6,17 M'],
    [2000000, '$ 2 M'],
    [3500000000, '$ 3,50 mil M'],
    [-1500000, '−$ 1,50 M'],
    [0, '$ 0'],
  ])('%d → %s', (n, esperado) => {
    expect(fmtMonedaCompacta(n)).toBe(esperado);
  });
});

describe('números y porcentajes', () => {
  it('fmtNum2 fuerza dos decimales y fmtNum no', () => {
    expect(fmtNum2(1234.5)).toBe('1.234,50');
    expect(fmtNum(1234)).toBe('1.234');
  });

  it('fmtPct lleva signo, coma decimal y un decimal', () => {
    expect(fmtPct(3.14)).toBe('+3,1 %');
    expect(fmtPct(-24.2)).toBe('−24,2 %');
    expect(fmtPct(0)).toBe('0,0 %');
  });

  it('fmtPct sin signo muestra el valor absoluto', () => {
    expect(fmtPct(-24.2, { signo: false })).toBe('24,2 %');
  });
});
