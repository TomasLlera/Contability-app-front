import * as XLSX from 'xlsx';
import { describe, expect, it } from 'vitest';
import { fmtSample, isNumericCol, parseWorkbook } from '../../src/utils/excel';

const libro = hojas => {
  const wb = XLSX.utils.book_new();
  for (const [nombre, filas] of Object.entries(hojas)) {
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(filas), nombre);
  }
  return wb;
};

describe('parseWorkbook', () => {
  it('encuentra el encabezado aunque haya filas de título arriba', () => {
    const [hoja] = parseWorkbook(
      libro({
        Proveedor: [['Proveedor de prueba'], [], ['Fecha', 'Factura', 'Importe'], ['01/10/2026', 'A-1', 100], ['02/10/2026', 'A-2', 200]],
      })
    );
    expect(hoja).toEqual({
      name: 'Proveedor',
      headerIdx: 2,
      headers: ['Fecha', 'Factura', 'Importe'],
      samples: [
        ['01/10/2026', '02/10/2026', null],
        ['A-1', 'A-2', null],
        [100, 200, null],
      ].map(c => c.slice(0, 2)),
    });
  });

  it('cada hoja se alinea sola y las vacías se descartan', () => {
    const hojas = parseWorkbook(
      libro({
        Uno: [
          ['Fecha', 'Monto'],
          ['x', 1],
        ],
        Vacia: [],
        Dos: [['Título'], ['Fecha', 'Pago'], ['y', 2]],
      })
    );
    expect(hojas.map(h => [h.name, h.headerIdx])).toEqual([
      ['Uno', 0],
      ['Dos', 1],
    ]);
  });

  it('toma como máximo tres filas de muestra', () => {
    const [hoja] = parseWorkbook(
      libro({
        H: [
          ['Fecha', 'Monto'],
          ['a', 1],
          ['b', 2],
          ['c', 3],
          ['d', 4],
        ],
      })
    );
    expect(hoja.samples[1]).toEqual([1, 2, 3]);
  });

  it('sin palabras conocidas usa la fila indicada como encabezado', () => {
    const [hoja] = parseWorkbook(libro({ H: [['zzz'], ['aaa', 'bbb'], [1, 2]] }), 1);
    expect(hoja.headers).toEqual(['aaa', 'bbb']);
  });

  it('completa las celdas combinadas con el valor de origen', () => {
    const wb = libro({
      H: [
        ['Fecha', 'Monto'],
        ['01/10', 5],
        [null, 6],
      ],
    });
    wb.Sheets.H['!merges'] = [{ s: { r: 1, c: 0 }, e: { r: 2, c: 0 } }];
    expect(parseWorkbook(wb)[0].samples[0]).toEqual(['01/10', '01/10']);
  });
});

describe('isNumericCol', () => {
  it('reconoce números y textos con coma decimal', () => {
    expect(isNumericCol([null, 12])).toBe(true);
    expect(isNumericCol(['12,5'])).toBe(true);
  });

  it('una columna vacía o de texto no es numérica', () => {
    expect(isNumericCol([null, ''])).toBe(false);
    expect(isNumericCol(['Proveedor'])).toBe(false);
  });
});

describe('fmtSample', () => {
  it('muestra vacíos, números y textos largos', () => {
    expect(fmtSample(null)).toBe('—');
    expect(fmtSample(1234.5)).toBe('1.234,5');
    expect(fmtSample('abcdefghijklmnopqrstuvwxyz')).toBe('abcdefghijklmnopqrst');
  });
});
