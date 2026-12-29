import '@testing-library/jest-dom/vitest';
import { cleanup, configure } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, beforeEach, vi } from 'vitest';
import { toast } from 'react-hot-toast';
import { servidor, reiniciarPedidos } from './servidor';

configure({ asyncUtilTimeout: 5000 });

// 14/10/2026, 12:00 en Argentina.
export const AHORA = new Date('2026-10-14T15:00:00Z');

// jsdom no implementa estas APIs del navegador. matchMedia responde como un escritorio.
window.matchMedia = query => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} });
globalThis.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
};
globalThis.IntersectionObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
};
Element.prototype.scrollTo = () => {};
Element.prototype.scrollIntoView = () => {};

const leerBlob = (blob, como) =>
  new Promise((resolver, rechazar) => {
    const lector = new FileReader();
    lector.onload = () => resolver(lector.result);
    lector.onerror = () => rechazar(lector.error);
    lector[como](blob);
  });
Blob.prototype.text ??= function () {
  return leerBlob(this, 'readAsText');
};
Blob.prototype.stream ??= function () {
  return new ReadableStream({
    start: async control => {
      control.enqueue(new Uint8Array(await leerBlob(this, 'readAsArrayBuffer')));
      control.close();
    },
  });
};

// Muchas pantallas ignoran a propósito los errores de red: un pedido sin simular
// pasaría desapercibido. Se juntan acá y hacen fallar el test.
let sinSimular = [];

beforeAll(() =>
  servidor.listen({
    onUnhandledRequest: ({ method, url }) => {
      sinSimular.push(`${method} ${url}`);
      throw new Error(`Pedido sin simular: ${method} ${url}`);
    },
  })
);

beforeEach(() => {
  sinSimular = [];
  // Solo la fecha: los timers reales hacen falta para esperar a la pantalla.
  vi.useFakeTimers({ toFake: ['Date'], now: AHORA });
  localStorage.clear();
  reiniciarPedidos();
});

afterEach(() => {
  cleanup();
  toast.remove();
  servidor.resetHandlers();
  vi.useRealTimers();
  if (sinSimular.length) throw new Error(`Pedidos sin simular:\n${sinSimular.join('\n')}`);
});

afterAll(() => servidor.close());
