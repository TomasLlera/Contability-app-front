// Token con la forma de un JWT. La firma no importa: el frontend solo lee el contenido.
export function tokenDe({ usuario = 'prueba', role = 'admin', userId = 1, dias = 7 } = {}) {
  const exp = Math.floor(Date.now() / 1000) + dias * 24 * 3600;
  return `x.${btoa(JSON.stringify({ usuario, role, userId, exp }))}.x`;
}

export const iniciarSesion = opciones => localStorage.setItem('token', tokenDe(opciones));

// Intl separa el símbolo y el número con un espacio duro.
export const plano = texto => texto.replace(/\s/g, ' ');
