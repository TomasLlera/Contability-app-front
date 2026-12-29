import { readFileSync } from 'node:fs';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import ComprasImportModal from '../../src/components/ComprasImportModal';
import ImportModal from '../../src/components/ImportModal';
import { pedidosA, ruta, servidor } from '../servidor';

// Los Excel de tests/archivos son inventados y están guardados, no se generan acá: si los
// escribiera la misma librería que los lee, un error de fechas podría compensarse solo.
// Las fechas son celdas de fecha de Excel, salvo una escrita como texto (05/07/2026).
const subir = async nombre => {
  const archivo = new File([readFileSync(`tests/archivos/${nombre}`)], nombre);
  await userEvent.setup().upload(document.querySelector('input[type=file]'), archivo);
};

// Una línea por columna: [nombre, muestra de valores, opción elegida].
const columnas = () =>
  [...document.querySelectorAll('select')]
    .map(select => [select, select.parentElement.querySelectorAll('p')])
    .filter(([, textos]) => textos.length === 2)
    .map(([select, [nombre, muestra]]) => [nombre.textContent, muestra.textContent, select.value]);

describe.each(['xlsx', 'xls'])('importar movimientos desde un .%s', extension => {
  const abrir = async () => {
    servidor.use(
      ruta('get', '/rubros/:id/import-config', { mapping: {}, mode: 'skip_duplicates' }),
      ruta('put', '/rubros/:id/import-config', {}),
      ruta('post', '/movimientos/import/:id', { totalCreated: 7, totalSkipped: 0, sheets: [{ name: 'Mayorista Uno', created: 4 }] })
    );
    render(<ImportModal rubro={{ id: 3, nombre: 'Proveedores' }} onClose={vi.fn()} onSuccess={vi.fn()} />);
    await subir(`movimientos.${extension}`);
    await screen.findByText('Asigná un rol a cada columna');
  };

  it('lee fechas, decimales y celdas vacías de todas las hojas', async () => {
    await abrir();
    expect(columnas()).toEqual([
      ['Fecha', '1/10/2026 · 31/12/2026 · 1/3/2026', 'fecha'],
      ['Factura', 'A-0001 · A-0002', 'ignore'],
      ['Importe', '1.234,56 · 0,1 · 1.500.000,75', 'monto'],
      ['Vencimiento', '31/10/2026 · 1/1/2027', 'fecha_vencimiento'],
      ['Detalle', 'Harina · Azúcar', 'ignore'],
      ['Pago', '2.500,5 · 1.234,56 · -300,25', 'pago'],
    ]);
  });

  it('descarta la hoja vacía y manda las otras dos con su mapeo', async () => {
    await abrir();
    await userEvent.click(screen.getByRole('button', { name: 'Importar 2 hojas' }));
    expect(await screen.findByText('7 movimientos importados')).toBeInTheDocument();
    const mapping = { Fecha: 'fecha', Factura: 'ignore', Importe: 'monto', Vencimiento: 'fecha_vencimiento', Detalle: 'ignore', Pago: 'pago' };
    expect(pedidosA('PUT', '/rubros/3/import-config')[0].body).toEqual({ mapping, mode: 'skip_duplicates' });
    const { body } = pedidosA('POST', '/movimientos/import/3')[0];
    expect(body).toContain(JSON.stringify(mapping));
    expect(body).toContain('["Mayorista Uno","Mayorista Dos"]');
  });
});

// Esos dos días Argentina adelantó el reloj a la medianoche. xlsx 0.18.5 los leía como el día
// anterior (29/12/2007 y 18/10/2008); se corrigió al pasar a la 0.20.3.
it('lee bien las fechas en que cambió la hora en Argentina', async () => {
  expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toMatch(/Buenos_Aires$/);
  servidor.use(ruta('get', '/rubros/:id/import-config', { mapping: {} }));
  render(<ImportModal rubro={{ id: 3, nombre: 'Proveedores' }} onClose={vi.fn()} onSuccess={vi.fn()} />);
  await subir('cambio-de-hora.xlsx');
  await screen.findByText('Asigná un rol a cada columna');
  expect(columnas()).toEqual([
    ['Fecha', '30/12/2007 · 19/10/2008', 'fecha'],
    ['Importe', '100,5 · 200,25', 'monto'],
  ]);
});

describe.each(['xlsx', 'xls'])('importar compras de IVA desde un .%s', extension => {
  const abrir = async () => {
    servidor.use(
      ruta('get', '/iva/config', { mapping: {} }),
      ruta('put', '/iva/config', {}),
      ruta('post', '/iva/compras/import', { archivo: 'compras', importadas: 2, duplicadas: 0 })
    );
    render(<ComprasImportModal onClose={vi.fn()} />);
    await subir(`compras.${extension}`);
    await screen.findByText('Asigná la columna de cada campo');
  };
  const asignadas = () => columnas().filter(([, , columna]) => columna);

  it('lee fechas, decimales y celdas vacías de la primera hoja', async () => {
    await abrir();
    expect(asignadas()).toEqual([
      ['Fecha*', '1/7/2026 · 31/7/2026', 'Fecha'],
      ['Tipo', 'Factura A · Nota de Crédito A', 'Tipo'],
      ['Nro Doc Emisor', '30.000.000.017', 'Nro Doc Emisor'],
      ['Razón Social', 'Proveedor Uno · Proveedor Dos', 'Razón Social'],
      ['Neto Gravado∑', '1.000,4', 'Neto Gravado'],
      ['Total IVA∑', '210,08 · 0,21', 'Total IVA'],
      ['Imp. Total*∑', '1.210,48 · -121,5', 'Imp. Total'],
    ]);
  });

  it('al elegir la segunda hoja vuelve a detectar las columnas y la importa', async () => {
    await abrir();
    const user = userEvent.setup();
    await user.selectOptions(screen.getByDisplayValue('Julio'), 'Agosto');
    expect(asignadas()).toEqual([
      ['Fecha*', '17/8/2026 · 18/8/2026', 'Fecha Emisión'],
      ['Razón Social', 'Proveedor Tres', 'Denominación'],
      ['Imp. Total*∑', '4.500,75 · 10', 'Importe Total'],
    ]);
    await user.click(screen.getByRole('button', { name: 'Importar' }));
    expect(await screen.findByText('2 filas importadas')).toBeInTheDocument();
    await waitFor(() => expect(pedidosA('POST', '/iva/compras/import')).toHaveLength(2));
    expect(pedidosA('POST', '/iva/compras/import')[1].body).toContain('Agosto');
  });
});
