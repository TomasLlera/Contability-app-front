import { act, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { plano } from '../ayudas';
import { fallo, pedidosA, ruta, servidor } from '../servidor';
import { abrirCaja, cuadro, gasto, HOY, pendiente } from './caja.ayudas';

// Responde tarde: deja el pedido en curso mientras llega el segundo clic.
const demorado = respuesta => async () => {
  await new Promise(r => setTimeout(r, 50));
  return respuesta;
};
const altas = () => pedidosA('POST', '/caja');
const nuevo = async (user, seccion) => {
  const titulo = screen.getByRole('heading', { name: seccion });
  let bloque = titulo.parentElement;
  while (!within(bloque).queryByRole('button', { name: /Agregar/ })) bloque = bloque.parentElement;
  await user.click(within(bloque).getByRole('button', { name: /Agregar/ }));
  return screen.findByRole('dialog');
};

describe('cargar un movimiento', () => {
  it('un gasto en efectivo viaja con la fecha del día y una clave para no duplicarse', async () => {
    servidor.use(ruta('post', '/caja', { id: 1 }));
    const { user } = await abrirCaja();
    const form = await nuevo(user, 'Gastos y proveedores');
    await user.type(within(form).getByLabelText('Proveedor o concepto'), ' bolsas ');
    await user.type(within(form).getByLabelText('Monto'), '1500.50');
    await user.click(within(form).getByRole('button', { name: 'Guardar' }));
    expect(await screen.findByText('Pago ingresado ✓')).toBeInTheDocument();
    expect(altas()).toHaveLength(1);
    expect(altas()[0].body).toEqual({
      fecha: HOY,
      tipo: 'gasto',
      concepto: 'bolsas',
      monto: 1500.5,
      metodo: 'efectivo',
      es_especial: false,
      idempotency_key: expect.any(String),
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('sin concepto ni monto marca los dos campos y no manda nada', async () => {
    const { user } = await abrirCaja();
    const form = await nuevo(user, 'Gastos y proveedores');
    await user.click(within(form).getByRole('button', { name: 'Guardar' }));
    expect(within(form).getByText('Ingresá el concepto o proveedor')).toBeInTheDocument();
    expect(within(form).getByText('Ingresá un monto mayor a 0')).toBeInTheDocument();
    expect(within(form).getByLabelText('Proveedor o concepto')).toHaveFocus();
    expect(altas()).toHaveLength(0);
  });

  it('si falla el guardado, el reintento usa la misma clave', async () => {
    servidor.use(ruta('post', '/caja', fallo(500, 'x')));
    const { user } = await abrirCaja();
    const form = await nuevo(user, 'Ingresos extra');
    await user.type(within(form).getByLabelText('Descripción'), 'venta de cajas');
    await user.type(within(form).getByLabelText('Monto'), '100');
    await user.click(within(form).getByRole('button', { name: 'Guardar' }));
    expect(await screen.findByText('Error al guardar')).toBeInTheDocument();
    servidor.use(ruta('post', '/caja', { id: 1 }));
    await user.click(within(form).getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(altas()).toHaveLength(2));
    expect(altas()[1].body).toEqual(altas()[0].body);
    expect(altas()[0].body.tipo).toBe('ingreso_extra');
  });

  it('las cajas de empleados se cargan seguidas, cada una con su clave', async () => {
    servidor.use(ruta('post', '/caja', { id: 1 }));
    const { user } = await abrirCaja({ config: { empleados: [{ nombre: 'Empleado A' }, { nombre: 'Empleado B' }] } });
    const form = await nuevo(user, 'Cajas empleados');
    for (const nombre of ['Empleado A', 'Empleado B']) {
      await user.type(within(form).getByLabelText('Empleado'), nombre);
      await user.type(within(form).getByLabelText('Monto'), '200');
      await user.click(within(form).getByRole('button', { name: 'Guardar y seguir' }));
      await waitFor(() => expect(within(form).getByLabelText('Empleado')).toHaveValue(''));
    }
    expect(altas().map(p => p.body.concepto)).toEqual(['Empleado A', 'Empleado B']);
    expect(altas()[0].body.idempotency_key).not.toBe(altas()[1].body.idempotency_key);
  });

  it('un pago vinculado toma el saldo de la boleta elegida', async () => {
    servidor.use(
      ruta('post', '/caja', { id: 1 }),
      ruta('get', '/caja/facturas-pendientes', [{ id: 55, concepto: 'Factura de prueba', monto: 1000, saldo: 700, fecha_vencimiento: '2026-10-20' }])
    );
    const { user } = await abrirCaja();
    const form = await nuevo(user, 'Gastos y proveedores');
    await user.click(within(form).getByRole('button', { name: /Registrar el pago en un subrubro/ }));
    await user.selectOptions(within(form).getByLabelText('Rubro'), 'Proveedores');
    await user.selectOptions(within(form).getByLabelText('Subrubro'), 'Distribuidora Ejemplo');
    await user.selectOptions(await within(form).findByLabelText('Boleta pendiente'), '55');
    expect(within(form).getByLabelText('Monto')).toHaveValue(700);
    await user.click(within(form).getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(altas()).toHaveLength(1));
    expect(altas()[0].body).toMatchObject({ concepto: 'Distribuidora Ejemplo', monto: 700, subrubro_id: 100, movimiento_id: 55 });
  });

  it('al editar conserva la fecha original del movimiento', async () => {
    servidor.use(ruta('put', '/caja/:id', {}));
    const { user } = await abrirCaja({ movs: [gasto({ id: 5, concepto: 'FLETE', monto: 300, fecha: '2026-10-10' })] });
    await screen.findByText('FLETE');
    await user.click(screen.getByRole('button', { name: 'Editar' }));
    const form = await screen.findByRole('dialog');
    await user.clear(within(form).getByLabelText('Monto'));
    await user.type(within(form).getByLabelText('Monto'), '350');
    await user.click(within(form).getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(pedidosA('PUT', '/caja/5')).toHaveLength(1));
    expect(pedidosA('PUT', '/caja/5')[0].body).toMatchObject({ fecha: '2026-10-10', monto: 350, concepto: 'FLETE' });
  });
});

describe('cierre del día', () => {
  it('efectivo: saldo anterior más ingresos menos gastos confirmados', async () => {
    const { cierre } = await abrirCaja({
      anterior: 1000,
      movs: [
        { id: 1, tipo: 'empleado', concepto: 'Empleado A', monto: 500, metodo: 'efectivo' },
        { id: 2, tipo: 'ingreso_extra', concepto: 'VENTA', monto: 200, metodo: 'efectivo' },
        gasto({ id: 3, concepto: 'FLETE', monto: 300 }),
        pendiente({ id: 4, concepto: 'Distribuidora Ejemplo', monto: 250 }),
        { id: 5, tipo: 'ingreso_extra', concepto: 'Deuda', monto: 9999, metodo: 'efectivo', confirmado: false, movimiento_id: 901 },
      ],
    });
    await waitFor(() =>
      expect(cuadro(cierre, 'Efectivo')).toEqual({
        'Disponible': '$ 1.700,00',
        'Gastos': '− $ 300,00',
        'Sin confirmar': '$ 250,00',
        'Resta': '$ 1.400,00',
        'Si confirmás todo': '$ 1.150,00',
      })
    );
  });

  it('un saldo inicial cargado a mano manda sobre el calculado', async () => {
    const { cierre } = await abrirCaja({ anterior: 1000, movs: [{ id: 1, tipo: 'saldo_inicial', monto: 80, metodo: 'efectivo' }] });
    await waitFor(() => expect(cuadro(cierre, 'Efectivo').Disponible).toBe('$ 80,00'));
  });

  it('transferencia: con saldo en cuenta cargado, ese es el disponible', async () => {
    const { cierre } = await abrirCaja({
      cuentaAyer: 4000,
      movs: [
        { id: 1, tipo: 'saldo_cuenta', monto: 5000, metodo: 'transferencia' },
        { id: 2, tipo: 'empleado', concepto: 'Empleado A', monto: 700, metodo: 'transferencia' },
        gasto({ id: 3, concepto: 'LUZ', monto: 1200, metodo: 'transferencia' }),
      ],
    });
    await waitFor(() =>
      expect(cuadro(cierre, 'Transferencia')).toEqual({
        'Ingreso del día': '$ 5.000,00',
        'Gastos': '− $ 1.200,00',
        'Resta': '$ 3.800,00',
      })
    );
  });

  it('transferencia: sin saldo en cuenta, el disponible son los ingresos del día', async () => {
    const { cierre } = await abrirCaja({ movs: [{ id: 2, tipo: 'empleado', concepto: 'Empleado A', monto: 700, metodo: 'transferencia' }] });
    await waitFor(() => expect(cuadro(cierre, 'Transferencia')).toMatchObject({ Disponible: '$ 700,00', Resta: '$ 700,00' }));
  });

  it('guarda el saldo inicial como un movimiento nuevo', async () => {
    servidor.use(ruta('post', '/caja', { id: 1 }));
    const { user } = await abrirCaja();
    await user.click(screen.getByRole('button', { name: 'Ajustar' }));
    await user.type(screen.getByPlaceholderText('Saldo del día anterior'), '1200{Enter}');
    expect(await screen.findByText('Saldo inicial guardado')).toBeInTheDocument();
    expect(altas()[0].body).toEqual({ fecha: HOY, tipo: 'saldo_inicial', concepto: 'Saldo anterior', monto: 1200, metodo: 'efectivo', es_especial: false });
  });

  it('ocultar saldos tapa los importes de arriba', async () => {
    const { user } = await abrirCaja({ anterior: 1000 });
    expect((await screen.findAllByText('$ 1.000,00')).length).toBeGreaterThan(0);
    await user.click(screen.getByRole('button', { name: 'Ocultar saldos' }));
    expect(screen.getAllByText('••••••').length).toBeGreaterThan(0);
  });
});

describe('confirmar pagos', () => {
  const boton = () => screen.findByRole('button', { name: /^Confirmar pago: Distribuidora Ejemplo/ });

  it('registra el pago con fecha de hoy', async () => {
    servidor.use(ruta('post', '/caja/:id/confirmar', {}));
    const { user } = await abrirCaja({ movs: [pendiente({ id: 4, concepto: 'Distribuidora Ejemplo', monto: 250 })] });
    await user.click(await boton());
    expect(await screen.findByText('Pago confirmado')).toBeInTheDocument();
    expect(pedidosA('POST', '/caja/4/confirmar')[0].body).toMatchObject({ fecha: HOY, descuento: 0, monto: null });
  });

  it('dos clics en el mismo instante confirman una sola vez', async () => {
    servidor.use(
      ruta('post', '/caja/:id/confirmar', async () => {
        await new Promise(r => setTimeout(r, 50));
        return {};
      })
    );
    await abrirCaja({ movs: [pendiente({ id: 4, concepto: 'Distribuidora Ejemplo', monto: 250 })] });
    const confirmar = await boton();
    // Dentro del mismo act React todavía no deshabilitó el botón.
    act(() => {
      confirmar.click();
      confirmar.click();
    });
    await screen.findByText('Pago confirmado');
    expect(pedidosA('POST', '/caja/4/confirmar')).toHaveLength(1);
  });

  it('sin método de pago no confirma', async () => {
    const { user } = await abrirCaja({ movs: [pendiente({ id: 4, concepto: 'Distribuidora Ejemplo', monto: 250, metodo: null })] });
    await user.click(await boton());
    expect(await screen.findByText('Definí el método de pago antes de confirmar')).toBeInTheDocument();
    expect(pedidosA('POST', '/caja/4/confirmar')).toHaveLength(0);
  });

  it('con descuento en porcentaje manda el porcentaje', async () => {
    servidor.use(ruta('post', '/caja/:id/confirmar', { descuento: 25, descuento_pct: 10 }));
    const { user } = await abrirCaja({ movs: [pendiente({ id: 4, concepto: 'Distribuidora Ejemplo', monto: 250 })] });
    await user.click(await screen.findByRole('button', { name: 'Aplicar descuento por pago' }));
    await user.click(screen.getByRole('button', { name: '%' }));
    await user.type(screen.getByPlaceholderText('7'), '10');
    expect(screen.getByText('$ 225,00')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Confirmar pago con descuento' }));
    await waitFor(() => expect(pedidosA('POST', '/caja/4/confirmar')[0].body).toMatchObject({ descuento_pct: 10 }));
  });

  it('un pago parcial manda solo el monto pagado', async () => {
    servidor.use(ruta('post', '/caja/:id/confirmar', { parcial: true, monto: 100, pendiente_restante: 150 }));
    const { user } = await abrirCaja({ movs: [pendiente({ id: 4, concepto: 'Distribuidora Ejemplo', monto: 250 })] });
    await user.click(await screen.findByRole('button', { name: 'Pago parcial' }));
    const modal = await screen.findByRole('dialog', { name: 'Pago parcial' });
    await user.type(within(modal).getByLabelText('Monto que pagás ahora'), '100');
    await user.click(within(modal).getByRole('button', { name: /^Pagar \$\s100,00$/ }));
    expect(await screen.findByText(/Pago parcial de \$ 100,00 confirmado — quedan \$ 150,00 pendientes/)).toBeInTheDocument();
    expect(pedidosA('POST', '/caja/4/confirmar')[0].body).toMatchObject({ monto: 100, fecha: HOY });
  });

  it('varios a la vez piden confirmación y saltean los que no tienen método', async () => {
    servidor.use(ruta('post', '/caja/:id/confirmar', {}));
    const { user } = await abrirCaja({
      movs: [
        pendiente({ id: 4, concepto: 'Uno', monto: 250 }),
        pendiente({ id: 5, concepto: 'Dos', monto: 100, metodo: 'transferencia' }),
        pendiente({ id: 6, concepto: 'Tres', monto: 70, metodo: null }),
      ],
    });
    await user.click(await screen.findByRole('button', { name: 'Seleccionar pendientes' }));
    const panel = screen.getByRole('region', { name: 'Selección' });
    expect(panel).toHaveTextContent('$ 350,00');
    await user.click(within(panel).getByRole('button', { name: 'Confirmar' }));
    const aviso = await screen.findByRole('alertdialog');
    expect(aviso).toHaveTextContent('¿Confirmar 2 pagos por $ 350,00?');
    await user.click(within(aviso).getByRole('button', { name: 'Confirmar pagos' }));
    await waitFor(() => expect(pedidosA('POST', '/caja/5/confirmar')).toHaveLength(1));
    expect(pedidosA('POST', '/caja/4/confirmar')).toHaveLength(1);
    expect(pedidosA('POST', '/caja/6/confirmar')).toHaveLength(0);
  });

  it('revertir pide confirmación', async () => {
    servidor.use(ruta('post', '/caja/:id/revertir', {}));
    const { user } = await abrirCaja({ movs: [gasto({ id: 4, concepto: 'FLETE', monto: 250, pago_mov_id: 77 })] });
    await user.click(await screen.findByRole('button', { name: 'Revertir pago' }));
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Revertir' }));
    await waitFor(() => expect(pedidosA('POST', '/caja/4/revertir')).toHaveLength(1));
  });

  it('borrar un pago confirmado lo revierte antes; si no puede revertir, no borra', async () => {
    servidor.use(ruta('post', '/caja/:id/revertir', fallo(400, 'No se puede revertir')));
    const { user } = await abrirCaja({ movs: [gasto({ id: 4, concepto: 'FLETE', monto: 250, pago_mov_id: 77 })] });
    await user.click(await screen.findByRole('button', { name: 'Eliminar' }));
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Eliminar' }));
    expect(await screen.findByText('No se puede revertir')).toBeInTheDocument();
    expect(pedidosA('DELETE', '/caja/4')).toHaveLength(0);
    expect(screen.getByText('FLETE')).toBeInTheDocument();
  });

  it('editar boleta guarda el importe y las percepciones', async () => {
    servidor.use(
      ruta('get', '/caja/:id/boleta', { monto: 250, pagado: 50, documento: 'factura', percepcion_iva: 10, ingresos_brutos: 0 }),
      ruta('put', '/caja/:id/boleta', {})
    );
    const { user } = await abrirCaja({ movs: [pendiente({ id: 4, concepto: 'Distribuidora Ejemplo', monto: 200 })] });
    await user.click(await screen.findByRole('button', { name: 'Editar boleta' }));
    const importe = await screen.findByLabelText(/Importe de la/);
    await user.clear(importe);
    await user.type(importe, '300');
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(pedidosA('PUT', '/caja/4/boleta')[0].body).toEqual({ monto: 300, percepcion_iva: 10, ingresos_brutos: 0 }));
  });
});

describe('borrar un ítem', () => {
  const pedirBorrado = async user => {
    await user.click(await screen.findByRole('button', { name: 'Eliminar' }));
    return within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Eliminar' });
  };
  const PAGO = gasto({ id: 4, concepto: 'FLETE', monto: 250, pago_mov_id: 77 });

  it('si falla, avisa, cierra la ventana y deja el ítem; se puede reintentar', async () => {
    servidor.use(ruta('delete', '/caja/:id', fallo(500, 'No se pudo borrar')));
    const { user } = await abrirCaja({ movs: [gasto({ id: 5, concepto: 'LIMPIEZA', monto: 100 })] });
    await user.click(await pedirBorrado(user));
    expect(await screen.findByText('No se pudo borrar')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    expect(screen.getByText('LIMPIEZA')).toBeInTheDocument();

    servidor.use(ruta('delete', '/caja/:id', { ok: true }));
    await user.click(await pedirBorrado(user));
    expect(await screen.findByText('Eliminado')).toBeInTheDocument();
    expect(screen.queryByText('LIMPIEZA')).not.toBeInTheDocument();
  });

  // Con la recarga bien y con la recarga también caída: el reintento no puede volver a deshacer el pago.
  it.each([
    ['la Caja se recarga', false],
    ['la recarga también falla', true],
  ])('si el pago se deshizo pero no se borró, lo dice y el reintento solo borra (%s)', async (_, recargaFalla) => {
    const { user } = await abrirCaja({ movs: [PAGO] });
    let revertido = false;
    servidor.use(
      ruta('post', '/caja/:id/revertir', () => {
        if (revertido) return fallo(409, 'El movimiento no está confirmado')();
        revertido = true;
        return { ok: true };
      }),
      ruta('delete', '/caja/:id', fallo(500, 'Error interno')),
      ruta('get', '/caja/dia', () =>
        recargaFalla ? fallo(500, 'caída')() : { movs: [{ ...PAGO, confirmado: false, pago_mov_id: null }], saldo_anterior: { saldo: null }, proximos: [] }
      )
    );
    const recargas = pedidosA('GET', '/caja/dia').length;
    await user.click(await pedirBorrado(user));
    expect(await screen.findByText('El pago se deshizo, pero el ítem no se pudo borrar. Probá de nuevo.')).toBeInTheDocument();
    await waitFor(() => expect(pedidosA('GET', '/caja/dia').length).toBeGreaterThan(recargas));
    expect(await screen.findByText('FLETE')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Revertir pago' })).not.toBeInTheDocument();

    servidor.use(ruta('delete', '/caja/:id', { ok: true }));
    await user.click(await pedirBorrado(user));
    expect(await screen.findByText('Eliminado')).toBeInTheDocument();
    expect(pedidosA('POST', '/caja/4/revertir')).toHaveLength(1);
    expect(pedidosA('DELETE', '/caja/4')).toHaveLength(2);
  });

  it('dos clics en el mismo instante borran una sola vez', async () => {
    servidor.use(ruta('delete', '/caja/:id', demorado({ ok: true })));
    const { user } = await abrirCaja({ movs: [gasto({ id: 5, concepto: 'LIMPIEZA', monto: 100 })] });
    const boton = await pedirBorrado(user);
    act(() => {
      boton.click();
      boton.click();
    });
    await screen.findByText('Eliminado');
    expect(pedidosA('DELETE', '/caja/5')).toHaveLength(1);
  });
});

describe('cargar los saldos del día', () => {
  const abrirSaldo = async (user, cual) => {
    await user.click(screen.getByRole('button', { name: cual === 'inicial' ? 'Ajustar' : 'Ingresar' }));
    return screen.getByPlaceholderText(cual === 'inicial' ? 'Saldo del día anterior' : 'Saldo actual en cuenta');
  };

  it.each(['inicial', 'cuenta'])('saldo %s: si falla, avisa y conserva lo escrito para reintentar', async cual => {
    servidor.use(ruta('post', '/caja', fallo(500, 'Sin conexión con la base')));
    const { user } = await abrirCaja();
    const campo = await abrirSaldo(user, cual);
    await user.type(campo, '1200');
    await user.click(screen.getByRole('button', { name: 'OK' }));
    expect(await screen.findByText('Sin conexión con la base')).toBeInTheDocument();
    expect(campo).toHaveValue(1200);

    servidor.use(ruta('post', '/caja', { id: 1 }));
    await user.click(screen.getByRole('button', { name: 'OK' }));
    await waitFor(() => expect(campo).not.toBeInTheDocument());
    expect(altas()).toHaveLength(2);
  });

  it.each(['inicial', 'cuenta'])('saldo %s: vacío o con un texto que no es número no se guarda y lo explica', async cual => {
    const { user } = await abrirCaja();
    const campo = await abrirSaldo(user, cual);
    await user.click(screen.getByRole('button', { name: 'OK' }));
    expect(await screen.findByText('Escribí el saldo en números. No se guardó.')).toBeInTheDocument();
    await user.type(campo, 'abc{Enter}');
    expect(campo).toBeInTheDocument();
    expect(altas()).toHaveLength(0);
  });

  it.each(['inicial', 'cuenta'])('saldo %s: dos clics en el mismo instante guardan una sola vez', async cual => {
    servidor.use(ruta('post', '/caja', demorado({ id: 1 })));
    const { user } = await abrirCaja();
    await user.type(await abrirSaldo(user, cual), '1200');
    const ok = screen.getByRole('button', { name: 'OK' });
    act(() => {
      ok.click();
      ok.click();
    });
    await screen.findByText(/^Saldo .*(guardado|éxito)/);
    expect(altas()).toHaveLength(1);
  });

  const tarjetaInicial = () => screen.getByText('Saldo del día anterior').closest('.rounded-xl');
  const importeInicial = () => plano(tarjetaInicial().querySelector('.text-2xl').textContent);
  // Lo que devuelve la Caja después de guardar el 0.
  const conSaldoEnCero = ruta('get', '/caja/dia', { movs: [gasto({ id: 9, tipo: 'saldo_inicial', monto: 0 })], saldo_anterior: { saldo: 300 }, proximos: [] });

  it('saldo inicial en 0: se da de alta y se muestra como $ 0,00', async () => {
    const { user } = await abrirCaja({ anterior: 300 });
    const campo = await abrirSaldo(user, 'inicial');
    servidor.use(ruta('post', '/caja', { id: 9 }), conSaldoEnCero);
    await user.clear(campo);
    await user.type(campo, '0{Enter}');
    expect(await screen.findByText('Saldo inicial guardado')).toBeInTheDocument();
    expect(altas().map(p => p.body)).toEqual([
      { fecha: HOY, tipo: 'saldo_inicial', concepto: 'Saldo anterior', monto: 0, metodo: 'efectivo', es_especial: false },
    ]);
    await waitFor(() => expect(importeInicial()).toBe('$ 0,00'));
    expect(screen.getByText('Ajustado manualmente')).toBeInTheDocument();
  });

  it('saldo inicial: uno ya cargado se edita a 0, y al volver a editarlo el campo trae el 0', async () => {
    const { user } = await abrirCaja({ movs: [gasto({ id: 9, tipo: 'saldo_inicial', monto: 1200 })] });
    servidor.use(ruta('put', '/caja/:id', { ok: true }), conSaldoEnCero);
    const editar = () => user.click(within(tarjetaInicial()).getByRole('button', { name: 'Editar' }));
    await waitFor(() => expect(importeInicial()).toBe('$ 1.200,00'));
    await editar();
    await user.clear(screen.getByPlaceholderText('Saldo del día anterior'));
    await user.type(screen.getByPlaceholderText('Saldo del día anterior'), '0{Enter}');
    await waitFor(() => expect(importeInicial()).toBe('$ 0,00'));
    expect(pedidosA('PUT', '/caja/9').map(p => p.body)).toEqual([{ monto: 0, concepto: 'Saldo anterior', metodo: 'efectivo' }]);
    expect(altas()).toHaveLength(0);
    await editar();
    expect(screen.getByPlaceholderText('Saldo del día anterior')).toHaveValue(0);
  });

  it.each([
    ['calculado en 0', { anterior: 0 }, '$ 0,00'],
    ['sin datos', {}, '—'],
  ])('saldo inicial %s', async (_, datos, esperado) => {
    await abrirCaja(datos);
    await waitFor(() => expect(importeInicial()).toBe(esperado));
  });
});

describe('moverse entre días', () => {
  it('cambiar de día pide los datos de esa fecha y sincroniza', async () => {
    const { user } = await abrirCaja();
    await user.click(screen.getByRole('button', { name: 'Día anterior' }));
    await waitFor(() => expect(pedidosA('GET', '/caja/dia').at(-1).query).toEqual({ fecha: '2026-10-13' }));
    expect(pedidosA('POST', '/caja/auto-sync').at(-1).query).toEqual({ fecha: '2026-10-13' });
  });

  it('en un día futuro avisa que no se puede confirmar', async () => {
    const { user } = await abrirCaja();
    await user.click(screen.getByRole('button', { name: 'Día siguiente' }));
    expect(await screen.findByText(/Estás viendo un día futuro/)).toBeInTheDocument();
  });

  it('volver a la ventana refresca el día sin repetir la sincronización', async () => {
    await abrirCaja();
    await waitFor(() => expect(pedidosA('GET', '/caja/config')).toHaveLength(1));
    const dias = pedidosA('GET', '/caja/dia').length;
    const syncs = pedidosA('POST', '/caja/auto-sync').length;
    window.dispatchEvent(new Event('focus'));
    await waitFor(() => expect(pedidosA('GET', '/caja/dia')).toHaveLength(dias + 1));
    expect(pedidosA('GET', '/caja/config')).toHaveLength(2);
    expect(pedidosA('POST', '/caja/auto-sync')).toHaveLength(syncs);
  });

  it('con un formulario abierto, volver a la ventana no refresca', async () => {
    const { user } = await abrirCaja();
    await nuevo(user, 'Gastos y proveedores');
    const dias = pedidosA('GET', '/caja/dia').length;
    window.dispatchEvent(new Event('focus'));
    await new Promise(r => setTimeout(r, 50));
    expect(pedidosA('GET', '/caja/dia')).toHaveLength(dias);
  });
});

describe('próximos vencimientos', () => {
  it('los agrupa por fecha, los filtra por método y los paga con fecha de hoy', async () => {
    servidor.use(ruta('post', '/caja/:id/confirmar', {}));
    const { user, cierre } = await abrirCaja({
      proximos: [
        pendiente({ id: 8, concepto: 'Uno', monto: 100, fecha: '2026-10-15' }),
        pendiente({ id: 9, concepto: 'Dos', monto: 40, fecha: '2026-10-16', metodo: 'transferencia' }),
      ],
    });
    await user.click(await within(cierre).findByRole('button', { name: /Próximos/ }));
    const modal = screen.getByRole('dialog', { name: /Próximos vencimientos · \$\s140,00/ });
    expect(within(modal).getAllByText(/^Vence /)).toHaveLength(2);
    await user.click(within(modal).getByRole('tab', { name: /Efectivo/ }));
    expect(within(modal).queryByText('Dos')).not.toBeInTheDocument();
    await user.click(within(modal).getByRole('button', { name: 'Confirmar pago: Uno' }));
    await waitFor(() => expect(pedidosA('POST', '/caja/8/confirmar')[0].body.fecha).toBe(HOY));
  });
});
