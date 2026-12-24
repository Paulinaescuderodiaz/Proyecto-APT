// Solo para la API local de pruebas. Cada ejecución crea dos cuentas ficticias.
import { chromium } from 'playwright';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
const db = new URL(process.env.DATABASE_URL);
assert.equal(db.hostname, 'localhost');
assert.match(db.pathname, /^\/[a-z0-9_]+_test$/);
const base = 'http://localhost:4200/';
const api = 'http://localhost:3000/api/';
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
});
const grupo = 'QA-' + randomUUID().slice(0, 8);
const errores = [];
const click = (p, name) => p.getByRole('button', { name, exact: true }).click();
const ir = (p, ruta) => p.goto(base + ruta);
async function cuenta(nombre) {
  const password = randomUUID() + 'Aa1!';
  const email = randomUUID() + '@example.com';
  const alta = await fetch(api + 'auth/registro', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ nombre, email, password }),
  });
  assert.equal(alta.status, 201);
  const p = await (await browser.newContext({ viewport: { width: 1440, height: 960 } })).newPage();
  p.on('pageerror', (e) => errores.push(e.message));
  p.setDefaultTimeout(9000);
  await ir(p, 'login');
  await p.fill('#correo', email);
  await p.fill('#clave', password);
  await click(p, 'Iniciar sesión');
  await p.waitForURL('**/home');
  return p;
}
try {
  const a = await cuenta('Tutor donante');
  const b = await cuenta('Tutor solicitante');
  await ir(a, 'mascotas');
  await click(a, 'Agregar mascota');
  await a.fill('#nombre', 'Nube');
  await a.selectOption('#especie', 'Gato');
  await click(a, 'Agregar a la lista');
  await click(a, 'Ver ficha de Nube');
  await click(a, 'Donación');
  await a.check('[name=conoceGrupo]');
  await a.fill('#grupo-donante', grupo);
  await a.check('[name=acepta]');
  await click(a, 'Inscribir como donante');
  await a.getByText('Inscripción registrada').waitFor();
  await ir(b, 'mascotas');
  await b.getByText('Tu familia peluda va aquí').waitFor();
  assert.equal(await b.getByText('Nube').count(), 0);
  await ir(b, 'solicitudes-sangre');
  await b.selectOption('#especie-solicitud', 'Gato');
  await b.fill('#grupo-solicitud', grupo);
  await b.selectOption('#urgencia-solicitud', 'alta');
  await click(b, 'Publicar solicitud');
  await b.getByText('Solicitud publicada correctamente.').waitFor();
  await ir(a, 'notificaciones');
  await a.locator('.mensaje').filter({ hasText: grupo }).waitFor();
  await click(a, 'Marcar como leída');
  await a.getByText('Leída', { exact: true }).waitFor();
  await a.reload();
  await a.getByText('Leída', { exact: true }).waitFor();
  console.log('Titularidad, donación y persistencia del aviso OK');
  await ir(b, 'buscar-donantes');
  await b.selectOption('#especie-busqueda', 'Gato');
  await b.fill('#grupo-busqueda', grupo);
  await click(b, 'Buscar donantes');
  await click(b, 'Contactar al tutor');
  await b.fill('#mensaje', 'Consulta de demostración');
  await click(b, 'Enviar mensaje');
  await b.getByText('Consulta de demostración', { exact: true }).waitFor();
  await ir(a, 'conversaciones');
  await a.getByRole('link', { name: 'Tutor solicitante' }).click();
  await a.locator('ol').getByText('Consulta de demostración', { exact: true }).waitFor();
  await ir(b, 'solicitudes-sangre');
  await click(b, 'Marcar como resuelta');
  await b.getByText('Solicitud marcada como resuelta.').waitFor();
  await b.reload();
  await b.locator('.solicitud.resuelta').filter({ hasText: grupo }).waitFor();
  console.log('Búsqueda, mensajería entre dos cuentas y cierre OK');
  const otra = await a.context().newPage();
  await ir(otra, 'mascotas');
  await otra.getByText('Nube', { exact: true }).waitFor();
  await a.locator('aside.sidebar .cerrar-sesion').click();
  await Promise.all([a.waitForURL('**/login'), otra.waitForURL('**/login')]);
  assert.equal(await otra.getByText('Nube', { exact: true }).count(), 0);
  await ir(b, 'mascotas');
  await b.route(api + 'clinicas*', (r) => r.fulfill({ status: 401, json: { error: 'Sesión vencida' } }));
  await ir(b, 'clinicas');
  await b.waitForURL('**/login');
  assert.equal(await b.evaluate(() => localStorage.getItem('pethub_token') === null), true);
  assert.deepEqual(errores, []);
  console.log('Cierre en dos pestañas y expiración de sesión OK');
} finally {
  await browser.close();
}
