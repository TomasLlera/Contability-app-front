import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';

// Backend simulado. Ningún test sale a la red y todos los datos son inventados.

let pedidos = [];
export const reiniciarPedidos = () => {
  pedidos = [];
};

// Pedidos recibidos, filtrados por método y ruta: [{ metodo, ruta, query, body }].
export const pedidosA = (metodo, ruta) => pedidos.filter(p => p.metodo === metodo && p.ruta === ruta);

async function registrar(request) {
  const url = new URL(request.url);
  const texto = await request
    .clone()
    .text()
    .catch(() => '');
  let body = texto;
  try {
    body = JSON.parse(texto);
  } catch {
    /* no es JSON */
  }
  pedidos.push({
    metodo: request.method,
    ruta: url.pathname.replace(/^\/api/, ''),
    query: Object.fromEntries(url.searchParams),
    auth: request.headers.get('authorization'),
    body,
  });
}

// ruta('get', '/caja', datos) o ruta('get', '/caja', ({ body, query, params }) => datos).
// Para responder un error: ruta('post', '/caja', fallo(400, 'mensaje')).
export const ruta = (metodo, camino, respuesta) =>
  http[metodo](`*/api${camino}`, async ({ request, params }) => {
    await registrar(request);
    const { body, query } = pedidos[pedidos.length - 1];
    const r = typeof respuesta === 'function' ? await respuesta({ body, query, params }) : respuesta;
    return r instanceof Response ? r : HttpResponse.json(r ?? null);
  });

export const fallo = (status, error) => () => HttpResponse.json({ error }, { status });

const porDefecto = [
  ruta('get', '/locales', []),
  ruta('get', '/rubros', []),
  ruta('get', '/subrubros/:rubroId', []),
  ruta('get', '/campos/:rubroId', []),
  ruta('get', '/bancos', []),
  ruta('get', '/config', {}),
  ruta('get', '/movimientos/vencimientos/proximos', []),
  ruta('get', '/caja', []),
  ruta('get', '/caja/config', { empleados: [], proveedores: [], rubros_sync: [], dias_anticipacion_caja: 3 }),
  ruta('get', '/caja/dia', { movs: [], saldo_cuenta_ayer: null, saldo_anterior: { saldo: null }, proximos: [] }),
  ruta('post', '/caja/auto-sync', { creados: 0, actualizados: 0, eliminados: 0 }),
  ruta('get', '/recordatorios/pendientes', []),
  ruta('get', '/recordatorios/hoy', []),
];

export const servidor = setupServer(...porDefecto);
