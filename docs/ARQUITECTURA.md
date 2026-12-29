# Arquitectura del frontend de Kontia

Aplicación web de una sola página en React 19 y Vite. Habla únicamente con el [backend de Kontia](https://github.com/TomasLlera/Contability-app-back) por HTTP; no guarda datos del negocio en el navegador. Cada comercio tiene su propia instancia: el mismo código, compilado con la dirección de su backend.

## Capas

```mermaid
flowchart TD
    M[main.jsx] --> A[App.jsx<br/>sesión, navegación, locales y rubros]
    A --> V[views/*.jsx<br/>13 pantallas]
    V --> P[views/caja, iva, subrubro, configuracion<br/>piezas de cada pantalla]
    A --> C[components/<br/>modales, formularios y paneles compartidos]
    V --> C
    P --> C
    V --> H[hooks/<br/>bancos, media queries, foco, recordatorios]
    C --> H
    V --> U[utils/<br/>fecha, formato, excel, sumatoria, confirmar]
    C --> U
    A --> API[api.js<br/>token, renovación, un objeto por recurso]
    V --> API
    P --> API
    C --> API
    H --> API
    API -->|HTTP + JWT| B[(Backend)]
```

| Capa | Archivos | Qué hace |
|---|---|---|
| Entrada | `main.jsx`, `App.jsx` | Sesión, menú, tema, buscador y carga rápida. Decide qué vista se muestra y le pasa los datos comunes por props. |
| Vistas | `views/*.jsx` | Una por sección. Piden sus datos, guardan su estado y arman la pantalla. |
| Piezas de una vista | `views/<vista>/` | Formularios, filas, modales y ayudas que usa una sola pantalla. Si algo lo usan dos, va a `components/`. |
| Componentes compartidos | `components/` | Lo que se repite: `Modal`, `RowActions`, `TableScroll`, `MovimientoForm`, `CargaRapidaModal`. |
| Hooks | `hooks/` | Estado compartido o del navegador: bancos, tamaños de pantalla, foco de los diálogos, recordatorios. |
| Utilidades | `utils/` | Funciones sin React: fechas en hora argentina, montos, lectura de Excel, períodos. |
| Acceso a datos | `api.js` | El único archivo que conoce las rutas del backend. |

## Patrones

| Patrón | Dónde | Para qué |
|---|---|---|
| **Fachada / Gateway** | `api.js`: un objeto por recurso (`cajaApi`, `ivaApi`, …) | Las pantallas llaman funciones con nombre; las rutas y los parámetros están en un solo lugar. |
| **Interceptor** | Axios en `api.js` | Suma el token a cada pedido. Ante un 401 lo renueva una sola vez, pone en cola los demás pedidos y los repite. |
| **Clave de idempotencia** | `newIdemKey()` y los formularios de alta | Una clave por formulario abierto: si el alta se repite, el backend devuelve la que ya existe. |
| **Estado compartido con suscripción (Observer)** | `hooks/useBancos.js` con `useSyncExternalStore` | Los bancos se piden una vez y todas las pantallas se enteran cuando cambian. |
| **Promesa como diálogo** | `utils/confirmar.js` + `ConfirmHost` | `await confirmar({...})` reemplaza al `confirm` del navegador sin cambiar la forma del código. |
| **Mostrar lo último y refrescar** | `cacheDia` en `CajaView.jsx` | Volver a un día ya visto lo muestra al instante mientras llega el dato nuevo. |
| **Estado derivado** | `claveCargada` en `SubrubroView.jsx`, listas de la Caja | Lo que se puede calcular al dibujar no se guarda, y así no se desincroniza. |

## Recorrido de una operación: confirmar un pago en la Caja

1. `CajaView` pide `GET /caja/dia` y dibuja cada gasto con `caja/MovRow`. En paralelo lanza `POST /caja/auto-sync`, que trae los vencimientos; si algo cambió, vuelve a pedir el día.
2. Mientras esa sincronización corre, los pendientes automáticos no se pueden confirmar: podrían tener un saldo viejo.
3. Al tocar **Pagar**, `handleConfirmarGasto` revisa que no haya otra confirmación en curso para ese ítem (un `ref`, que bloquea también dos toques en el mismo instante) y que tenga método de pago.
4. Compara el día que se está mirando con el de hoy, en hora argentina. Un día futuro se rechaza; uno pasado abre un aviso con la fecha antes de seguir.
5. Si es por transferencia y el banco quedaría en negativo, avisa pero no bloquea.
6. `cajaApi.confirmar` hace `POST /caja/:id/confirmar`. El backend registra el pago en la cuenta del proveedor y, si hubo descuento, la nota de crédito, todo junto. El frontend nunca hace esos pasos por separado.
7. La pantalla vuelve a pedir el día y muestra el resultado. Si el backend rechazó algo, se muestra su mensaje.

## Decisiones

| Decisión | Por qué |
|---|---|
| **Sin librería de rutas.** La vista activa es un estado de `App.jsx`. | Es una herramienta interna con pocas secciones. El costo: no hay direcciones para compartir ni botón "atrás" del navegador. |
| **Sin Redux ni similar.** Estado en `App.jsx` y en cada vista. | Casi todo el estado pertenece a una sola pantalla. Lo único compartido de verdad (bancos) tiene su propio hook. |
| **Las reglas del negocio están en el backend.** | Saldos, imputaciones y permisos tienen que valer para cualquier cliente. Acá se validan formularios y se calculan los totales a la vista. |
| **"Hoy" es siempre hora argentina** (`hoyAR`). | Con la hora UTC, después de las 21 la Caja se abría en el día siguiente. |
| **Cargas con cadenas de promesas dentro de los efectos.** | El estado se toca solo en las respuestas, no mientras el efecto corre, y se evitan dibujos de más. |
| **Las dependencias que faltan en un efecto están comentadas.** | Esas funciones se recrean en cada dibujo: agregarlas pediría datos sin parar. Cada excepción dice por qué. |
| **Tailwind busca clases solo en `src/` e `index.html`.** | Si mira todo el repositorio, una palabra de un test o de un documento agrega CSS que nadie usa. |
| **Tests con el backend simulado.** Un pedido sin simular hace fallar el test. | Garantiza que la suite nunca toque un servidor real. |

El token vive en `localStorage` y dura 7 días: se renueva si le quedan menos de 3, y la sesión se cierra tras una hora sin actividad. `localStorage` también guarda preferencias de pantalla (tema, lado y ancho del menú, secciones abiertas de la Caja).

## Por qué `xlsx` está en `vendor/`

`xlsx` (SheetJS) lee el Excel del usuario en los dos importadores. Su autor dejó de publicar en npm: ahí la última versión es la 0.18.5, que tiene dos fallas de seguridad conocidas, corregidas en la 0.19.3 y la 0.20.2. Las versiones nuevas están solo en el sitio oficial, `https://cdn.sheetjs.com`.

Por eso el paquete oficial está guardado en `vendor/xlsx-0.20.3.tgz` y `package.json` apunta a ese archivo. Así, instalar no depende de que ese sitio funcione, y `package-lock.json` guarda la huella del archivo: si cambia, `npm ci` falla.

**No instalar `xlsx` desde npm** (`npm install xlsx` volvería a la 0.18.5) ni copias publicadas por terceros.

Las actualizaciones no aparecen solas: hay que mirar cada tanto los [avisos de seguridad](https://cdn.sheetjs.com/advisories/) y las versiones en el sitio oficial. Para actualizar, reemplazando `X.Y.Z`:

1. `curl -o vendor/xlsx-X.Y.Z.tgz https://cdn.sheetjs.com/xlsx-X.Y.Z/xlsx-X.Y.Z.tgz`
2. `npm install ./vendor/xlsx-X.Y.Z.tgz`
3. Borrar el `.tgz` anterior y revisar que en `package-lock.json` solo cambie `xlsx`.
4. `npm test`. `tests/vistas/importar-excel.test.jsx` lee archivos guardados en `tests/archivos/`: si cambia una fecha o un monto, no seguir hasta entender por qué.

## Deuda técnica

| Tema | Detalle |
|---|---|
| **Componentes muy grandes** | `CajaView.jsx` tiene 1.735 líneas y complejidad 157; `App.jsx`, 969 líneas. Ya se separaron sus piezas, pero el componente principal sigue junto: dividirlo implica rediseñar cómo comparte el estado, no solo mover código. |
| **Complejidad alta** | 22 funciones pasan el tope de 25. Las más altas después de la Caja: `MovimientoForm` (117), `MovRow` (112), `EntryForm` (83) y `SumatoriaMovForm` (75). |
| **Cobertura despareja** | 39,3 % de las líneas. Sin tests de pantalla: gráficas, stock, sumatorias, ventas, tarjetas y recordatorios. |
| **Sin TypeScript** | Las formas de los datos del backend están solo en comentarios. |
| **Un solo archivo de JavaScript** | La app se descarga entera al entrar (1.674 kB, 460 kB comprimida). Cargar por separado las gráficas y el lector de Excel la haría más liviana. |
| **Código repetido** | 54 fragmentos duplicados, 2,51 % de las líneas (jscpd). |
| **Imports sin uso con mayúscula** | ESLint no los detecta, porque sin un complemento no reconoce los componentes usados en JSX. |

## Cómo se midió

Tests y cobertura: `npm run coverage`. Complejidad: `npm run lint`. Duplicación: `npx jscpd src`. Tamaño: `npm run build`. Líneas: `wc -l`.
