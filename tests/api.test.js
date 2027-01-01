import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HttpResponse } from 'msw';
import {
  authApi,
  bancosApi,
  cajaApi,
  dashboardApi,
  getErrorMsg,
  localesApi,
  movimientosApi,
  newIdemKey,
  reportesApi,
  rubrosApi,
  subrubrosApi,
  sumatoriasApi,
} from '../src/api';
import { fallo, pedidosA, ruta, servidor } from './servidor';
import { tokenDe } from './ayudas';

const HORA = 60 * 60 * 1000;

// jsdom no navega: avisa por consola cuando el código manda al login.
const avisosDeNavegacion = () => vi.spyOn(console, 'error').mockImplementation(() => {});

// Reemplaza `location` para registrar a dónde manda el código.
const registrarNavegacion = () => {
  const destinos = [];
  const { href, origin, protocol, host, pathname } = window.location;
  vi.stubGlobal('location', {
    origin,
    protocol,
    host,
    pathname,
    get href() {
      return href;
    },
    set href(destino) {
      destinos.push(destino);
    },
  });
  return destinos;
};
afterEach(() => vi.unstubAllGlobals());

describe('sesión', () => {
  it('el login guarda el token y la hora de actividad', async () => {
    servidor.use(ruta('post', '/auth/login', { token: 'nuevo', role: 'admin' }));
    await expect(authApi.login('ana', 'clave-inventada')).resolves.toEqual({ token: 'nuevo', role: 'admin' });
    expect(pedidosA('POST', '/auth/login')[0].body).toEqual({ usuario: 'ana', password: 'clave-inventada' });
    expect(localStorage.getItem('token')).toBe('nuevo');
    expect(Number(localStorage.getItem('lastActivity'))).toBe(Date.now());
  });

  it('un login rechazado no deja token', async () => {
    servidor.use(ruta('post', '/auth/login', fallo(401, 'Credenciales inválidas')));
    await expect(authApi.login('ana', 'mal')).rejects.toMatchObject({ response: { status: 401 } });
    expect(authApi.isLoggedIn()).toBe(false);
  });

  it('lee rol, usuario e id del token', () => {
    localStorage.setItem('token', tokenDe({ usuario: 'ana', role: 'viewer', userId: 9 }));
    expect([authApi.getRole(), authApi.getUsuario(), authApi.getUserId()]).toEqual(['viewer', 'ana', 9]);
  });

  it('sin token no hay rol; con un token ilegible el rol cae en admin', () => {
    expect(authApi.getRole()).toBeNull();
    localStorage.setItem('token', 'ilegible');
    expect([authApi.getRole(), authApi.getUsuario(), authApi.getUserId()]).toEqual(['admin', null, null]);
  });

  it('cierra la sesión recién después de una hora sin actividad', () => {
    localStorage.setItem('token', 't');
    localStorage.setItem('lastActivity', String(Date.now() - HORA));
    expect(authApi.checkInactivity()).toBe(false);
    localStorage.setItem('lastActivity', String(Date.now() - HORA - 1));
    expect(authApi.checkInactivity()).toBe(true);
    expect(authApi.isLoggedIn()).toBe(false);
  });

  it('logout borra el token y la actividad', () => {
    localStorage.setItem('token', 't');
    authApi.updateActivity();
    authApi.logout();
    expect(localStorage).toHaveLength(0);
  });
});

describe('renovación anticipada del token', () => {
  beforeEach(() => servidor.use(ruta('post', '/auth/refresh', { token: 'renovado' })));

  it('con más de tres días de vida no lo renueva', async () => {
    localStorage.setItem('token', tokenDe({ dias: 4 }));
    await authApi.refreshIfNeeded();
    expect(pedidosA('POST', '/auth/refresh')).toHaveLength(0);
  });

  it('con menos de tres días lo cambia por uno nuevo', async () => {
    localStorage.setItem('token', tokenDe({ dias: 2 }));
    await authApi.refreshIfNeeded();
    expect(localStorage.getItem('token')).toBe('renovado');
  });

  it('si falla, conserva la sesión', async () => {
    servidor.use(ruta('post', '/auth/refresh', fallo(500, 'x')));
    const token = tokenDe({ dias: 2 });
    localStorage.setItem('token', token);
    await authApi.refreshIfNeeded();
    expect(localStorage.getItem('token')).toBe(token);
  });
});

describe('interceptores', () => {
  it('manda el token en cada pedido', async () => {
    localStorage.setItem('token', 'abc');
    await localesApi.getAll();
    expect(pedidosA('GET', '/locales')[0].auth).toBe('Bearer abc');
  });

  const pedidos = () =>
    Object.fromEntries(['/locales', '/rubros', '/bancos', '/caja', '/auth/refresh'].map(r => [r, [...pedidosA('GET', r), ...pedidosA('POST', r)].length]));
  const NADA = { '/locales': 0, '/rubros': 0, '/bancos': 0, '/caja': 0, '/auth/refresh': 0 };
  const renovarCon = respuesta =>
    ruta('post', '/auth/refresh', async () => {
      await new Promise(r => setTimeout(r, 50));
      return typeof respuesta === 'function' ? respuesta() : respuesta;
    });
  // Siempre 401. Después de 20 responde bien, para que un ciclo sin fin haga fallar el test y no lo cuelgue.
  const siempre401 = () => {
    let veces = 0;
    return () => (++veces > 20 ? [] : HttpResponse.json({ error: 'sesión' }, { status: 401 }));
  };

  it('con la sesión vencida renueva una vez, repite el pedido una vez y la sesión sigue', async () => {
    const destinos = registrarNavegacion();
    localStorage.setItem('token', 'vencido');
    servidor.use(
      ruta('get', '/locales', () => (localStorage.getItem('token') === 'vencido' ? fallo(401, 'x')() : [{ id: 1 }])),
      renovarCon({ token: 'nuevo' })
    );
    await expect(localesApi.getAll()).resolves.toEqual([{ id: 1 }]);
    expect(pedidos()).toEqual({ ...NADA, '/locales': 2, '/auth/refresh': 1 });
    expect(localStorage.getItem('token')).toBe('nuevo');
    expect(destinos).toEqual([]);
  });

  it('si sigue dando 401, repite una sola vez, cierra la sesión y va al ingreso', async () => {
    const destinos = registrarNavegacion();
    localStorage.setItem('token', 'vencido');
    servidor.use(ruta('get', '/locales', siempre401()), renovarCon({ token: 'nuevo' }));
    await expect(localesApi.getAll()).rejects.toMatchObject({ response: { status: 401 } });
    expect(pedidos()).toEqual({ ...NADA, '/locales': 2, '/auth/refresh': 1 });
    expect(authApi.isLoggedIn()).toBe(false);
    expect(destinos).toEqual(['/']);
  });

  it('varios pedidos juntos con 401 siempre: cada uno se repite una sola vez, también los que esperaban', async () => {
    avisosDeNavegacion();
    localStorage.setItem('token', 'vencido');
    servidor.use(
      ruta('get', '/locales', siempre401()),
      ruta('get', '/rubros', siempre401()),
      ruta('get', '/bancos', siempre401()),
      renovarCon({ token: 'nuevo' })
    );
    const resultados = await Promise.allSettled([localesApi.getAll(), rubrosApi.getAll(), bancosApi.getAll()]);
    expect(resultados.map(r => r.status)).toEqual(['rejected', 'rejected', 'rejected']);
    expect(pedidos()).toEqual({ ...NADA, '/locales': 2, '/rubros': 2, '/bancos': 2, '/auth/refresh': 1 });
    expect(authApi.isLoggedIn()).toBe(false);
  });

  it('un alta con 401 siempre sale dos veces, con la misma clave', async () => {
    avisosDeNavegacion();
    localStorage.setItem('token', 'vencido');
    servidor.use(ruta('post', '/caja', siempre401()), renovarCon({ token: 'nuevo' }));
    await expect(cajaApi.create({ concepto: 'Venta', monto: 10, idempotency_key: 'clave-1' })).rejects.toMatchObject({ response: { status: 401 } });
    expect(pedidosA('POST', '/caja').map(p => p.body.idempotency_key)).toEqual(['clave-1', 'clave-1']);
    expect(pedidos()).toEqual({ ...NADA, '/caja': 2, '/auth/refresh': 1 });
  });

  it('ante varios 401 juntos renueva una sola vez y repite todos los pedidos', async () => {
    localStorage.setItem('token', 'vencido');
    const segunToken = datos => () => {
      const ruta401 = localStorage.getItem('token') === 'vencido';
      return ruta401 ? HttpResponse.json({ error: 'vencido' }, { status: 401 }) : datos;
    };
    servidor.use(
      ruta('get', '/locales', segunToken([{ id: 1 }])),
      ruta('get', '/rubros', segunToken([{ id: 2 }])),
      ruta('post', '/auth/refresh', async () => {
        await new Promise(r => setTimeout(r, 50));
        return { token: 'nuevo' };
      })
    );
    await expect(Promise.all([localesApi.getAll(), rubrosApi.getAll()])).resolves.toEqual([[{ id: 1 }], [{ id: 2 }]]);
    expect(pedidosA('POST', '/auth/refresh')).toHaveLength(1);
    expect(pedidosA('GET', '/locales').at(-1).auth).toBe('Bearer nuevo');
    expect(pedidosA('GET', '/rubros').at(-1).auth).toBe('Bearer nuevo');
  });

  it('si no puede renovar, borra el token y rechaza el pedido', async () => {
    avisosDeNavegacion();
    localStorage.setItem('token', 'vencido');
    servidor.use(ruta('get', '/locales', fallo(401, 'x')), ruta('post', '/auth/refresh', fallo(401, 'x')));
    await expect(localesApi.getAll()).rejects.toMatchObject({ response: { status: 401 } });
    expect(pedidos()).toEqual({ ...NADA, '/locales': 1, '/auth/refresh': 1 });
    expect(localStorage.getItem('token')).toBeNull();
  });

  it('si no puede renovar, rechaza también los pedidos que estaban en la cola', async () => {
    avisosDeNavegacion();
    localStorage.setItem('token', 'vencido');
    servidor.use(
      ruta('get', '/locales', fallo(401, 'x')),
      ruta('get', '/rubros', fallo(401, 'x')),
      ruta('post', '/auth/refresh', async () => {
        await new Promise(r => setTimeout(r, 50));
        return HttpResponse.json({ error: 'x' }, { status: 401 });
      })
    );
    const resultados = await Promise.allSettled([localesApi.getAll(), rubrosApi.getAll()]);
    expect(resultados.map(r => r.status)).toEqual(['rejected', 'rejected']);
    expect(pedidos()).toEqual({ ...NADA, '/locales': 1, '/rubros': 1, '/auth/refresh': 1 });
    expect(localStorage.getItem('token')).toBeNull();
  });

  it('un alta que recibe 401 se repite con los mismos datos y el token nuevo', async () => {
    localStorage.setItem('token', 'vencido');
    servidor.use(
      ruta('post', '/caja', () => (localStorage.getItem('token') === 'vencido' ? HttpResponse.json({ error: 'x' }, { status: 401 }) : { id: 5 })),
      ruta('post', '/auth/refresh', { token: 'nuevo' })
    );
    const alta = { concepto: 'Venta', monto: 1234.56, idempotency_key: 'clave-1' };
    await expect(cajaApi.create(alta)).resolves.toEqual({ id: 5 });
    expect(pedidosA('POST', '/caja').map(p => [p.auth, p.body])).toEqual([
      ['Bearer vencido', alta],
      ['Bearer nuevo', alta],
    ]);
  });

  it('un error que no es 401 llega tal cual y no toca la sesión', async () => {
    localStorage.setItem('token', 'abc');
    servidor.use(ruta('get', '/locales', fallo(500, 'roto')));
    await expect(localesApi.getAll()).rejects.toMatchObject({ response: { status: 500 } });
    expect(localStorage.getItem('token')).toBe('abc');
  });
});

describe('getErrorMsg', () => {
  it.each([
    [{}, 'Sin conexión con el servidor'],
    [{ response: { status: 400, data: 'Texto corto' } }, 'Texto corto'],
    [{ response: { status: 400, data: { error: 'Falta el monto' } } }, 'Falta el monto'],
    [{ response: { status: 400, data: { message: 'Otro' } } }, 'Otro'],
    [{ response: { status: 502, data: null } }, 'Error 502'],
  ])('%j → %s', (err, esperado) => {
    expect(getErrorMsg(err)).toBe(esperado);
  });
});

describe('armado de los pedidos', () => {
  it('cada clave de idempotencia es distinta', () => {
    expect(newIdemKey()).not.toBe(newIdemKey());
  });

  it('confirmar un pago manda fecha, descuento, monto y banco', async () => {
    servidor.use(ruta('post', '/caja/:id/confirmar', {}));
    await cajaApi.confirmar(7, { fecha: '2026-10-14', descuento_pct: 5, banco_id: 2 });
    expect(pedidosA('POST', '/caja/7/confirmar')[0].body).toEqual({
      descuento: 0,
      descuento_pct: 5,
      fecha: '2026-10-14',
      monto: null,
      banco_id: 2,
    });
  });

  it('las listas de filtros viajan separadas por comas y vacías no viajan', async () => {
    servidor.use(ruta('get', '/sumatorias/:id/resumen', {}), ruta('get', '/caja/graficas', {}));
    await sumatoriasApi.getResumen(3, { mes: '2026-10', conceptos: [1, 2] });
    await cajaApi.getGraficas({ desde: 'a', hasta: 'b', vista: 'mes', bancos: [] });
    expect(pedidosA('GET', '/sumatorias/3/resumen')[0].query).toEqual({ mes: '2026-10', conceptos: '1,2' });
    expect(pedidosA('GET', '/caja/graficas')[0].query).toEqual({ desde: 'a', hasta: 'b', vista: 'mes' });
  });

  it('subrubrosApi.update acepta la firma vieja y la nueva', async () => {
    servidor.use(ruta('put', '/subrubros/:id', {}));
    await subrubrosApi.update(1, 'Nombre', 'truck');
    await subrubrosApi.update(1, { cuit: '1' });
    expect(pedidosA('PUT', '/subrubros/1').map(p => p.body)).toEqual([{ nombre: 'Nombre', icon: 'truck' }, { cuit: '1' }]);
  });

  it('usa los valores por defecto documentados', async () => {
    servidor.use(ruta('get', '/dashboard/tendencia/:id', {}));
    await movimientosApi.getVencimientos();
    await dashboardApi.getTendencia(4);
    expect(pedidosA('GET', '/movimientos/vencimientos/proximos')[0].query).toEqual({ dias: '30' });
    expect(pedidosA('GET', '/dashboard/tendencia/4')[0].query).toEqual({ meses: '6' });
  });
});

describe('descarga de archivos', () => {
  const prepararDescarga = () => {
    const nombres = [];
    URL.createObjectURL = vi.fn(() => 'blob:prueba');
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function () {
      nombres.push(this.download);
    });
    return nombres;
  };

  it('nombra el Excel con el mes', async () => {
    const nombres = prepararDescarga();
    servidor.use(ruta('get', '/reportes/caja-mensual', () => new HttpResponse('xlsx', { headers: { 'Content-Type': 'application/vnd.ms-excel' } })));
    await reportesApi.cajaMensual({ mes: '2026-10' });
    expect(nombres).toEqual(['caja_2026-10.xlsx']);
  });

  it('si el servidor devuelve un error en JSON lo informa y no descarga nada', async () => {
    const nombres = prepararDescarga();
    servidor.use(ruta('get', '/reportes/caja-mensual', { error: 'Sin datos en el mes' }));
    await expect(reportesApi.cajaMensual({ mes: '2026-10' })).rejects.toThrow('Sin datos en el mes');
    expect(nombres).toEqual([]);
  });
});
