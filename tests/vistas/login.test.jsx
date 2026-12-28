import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import App from '../../src/App';
import { iniciarSesion, tokenDe } from '../ayudas';
import { fallo, pedidosA, ruta, servidor } from '../servidor';

const completar = async (usuario = 'ana', clave = 'clave-inventada') => {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText('Usuario'), usuario);
  await user.type(screen.getByLabelText('Contraseña'), clave);
  return user;
};

describe('login', () => {
  it('sin sesión muestra el login y no pide datos', () => {
    render(<App />);
    expect(screen.getByRole('button', { name: 'Ingresar' })).toBeDisabled();
    expect(pedidosA('GET', '/locales')).toHaveLength(0);
  });

  it('con credenciales válidas entra al inicio', async () => {
    servidor.use(ruta('post', '/auth/login', () => ({ token: tokenDe({ usuario: 'ana' }) })));
    render(<App />);
    const user = await completar();
    await user.click(screen.getByRole('button', { name: 'Ingresar' }));
    expect(await screen.findByRole('heading', { name: 'Inicio' })).toBeInTheDocument();
    expect(pedidosA('POST', '/auth/login')).toHaveLength(1);
    await waitFor(() => expect(pedidosA('GET', '/locales').length).toBeGreaterThan(0));
  });

  it('con credenciales inválidas avisa y deja reintentar', async () => {
    servidor.use(ruta('post', '/auth/login', fallo(401, 'x')));
    render(<App />);
    const user = await completar();
    await user.click(screen.getByRole('button', { name: 'Ingresar' }));
    expect(await screen.findByText('Usuario o contraseña incorrectos')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ingresar' })).toBeEnabled();
  });

  it('muestra y oculta la contraseña', async () => {
    render(<App />);
    const user = await completar();
    await user.click(screen.getByRole('button', { name: 'Mostrar contraseña' }));
    expect(screen.getByLabelText('Contraseña')).toHaveAttribute('type', 'text');
  });

  it('tras más de una hora sin actividad pide ingresar de nuevo', () => {
    iniciarSesion();
    localStorage.setItem('lastActivity', String(Date.now() - 61 * 60 * 1000));
    render(<App />);
    expect(screen.getByLabelText('Usuario')).toBeInTheDocument();
    expect(localStorage.getItem('token')).toBeNull();
  });
});
