// Ejecutar desde backend con la API local conectada a la misma base de pruebas.
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
const out = process.env.DEMO_OUTPUT || '/tmp/pethub-sprint6';
await mkdir(out, { recursive: true });
const db = new URL(process.env.DATABASE_URL);
assert.equal(db.hostname, 'localhost');
assert.match(db.pathname, /^\/[a-z0-9_]+_test$/);
const web = 'http://localhost:4200/';
const api = 'http://localhost:3000/api/';
const password = randomUUID() + 'Az1!';
async function post(path, body, token) {
  const res = await fetch(api + path, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
    },
    body: JSON.stringify(body),
  });
  assert.ok(res.ok, path + ' ' + res.status);
  return res.json();
}
async function account(nombre) {
  const email = randomUUID() + '@example.com';
  await post('auth/registro', { nombre, email, password });
  return email;
}
const docente = await account('Docente Demo'),
  alumno = await account('Estudiante Demo');
execFileSync(process.execPath, ['scripts/asignar-rol.js', docente, 'docente']);
const { token } = await post('auth/login', { email: alumno, password });
await post('mascotas', { nombre: 'Luna', especie: 'Gato' }, token);
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
});
const p = await browser.newPage({ viewport: { width: 1440, height: 960 } });
p.setDefaultTimeout(8000);
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
p.on('dialog', (d) => d.accept());
const go = (path) => p.goto(web + path);
const click = (name) => p.getByRole('button', { name, exact: true }).click();
const fill = (name, v) => p.locator('.ph [name="' + name + '"]:visible').fill(v);
const see = (text) => p.getByText(text, { exact: true }).first().waitFor();
async function login(email) {
  await go('login');
  await p.evaluate(() => localStorage.clear());
  await go('login');
  await p.fill('#correo', email);
  await p.fill('#clave', password);
  await click('Iniciar sesión');
  await p.waitForURL('**/home');
}
try {
  await login(alumno);
  await go('educacion');
  await p.getByRole('button', { name: 'Buscar', exact: true }).waitFor();
  await p.locator('[role=status]').waitFor({ state: 'hidden' });
  assert.equal(await p.getByRole('button', { name: 'Nuevo artículo' }).count(), 0);
  await go('mascotas');
  await click('Ver ficha de Luna');
  const chip = '00' + Date.now();
  await click('Editar datos');
  await p.fill('#microchip', chip);
  await p.fill('#fecha-microchip', '2025-02-01');
  await click('Guardar cambios');
  await click('Ver ficha de Luna');
  await see(chip);
  await click('Resumen');
  await see('0 consultas');
  await click('Desparasitación');
  for (const tipo of ['interna', 'externa']) {
    await click('Registrar dosis');
    await p.selectOption('app-dosis select[name=tipo]', tipo);
    await fill('producto', 'Producto ' + tipo);
    await fill('fecha', '2026-01-10');
    await click('Guardar dosis');
    await see('Producto ' + tipo);
  }
  await p.getByRole('button', { name: 'Editar dosis' }).first().click();
  await fill('peso', '4.2');
  await click('Guardar dosis');
  await p.getByText('4.2 kg').waitFor();
  await click('Procedimientos');
  for (const tipo of ['procedimiento', 'cirugia']) {
    await click('Registrar procedimiento o cirugía');
    await p.selectOption('app-procedimientos select[name=tipo]', tipo);
    await fill('nombre', 'Caso ' + tipo);
    await fill('fecha', '2026-02-10');
    await click('Guardar procedimiento');
    await see('Caso ' + tipo);
  }
  await click('Resumen');
  await see('2 procedimientos');
  await click('Procedimientos');
  await p.getByRole('button', { name: 'Editar procedimiento' }).first().click();
  await fill('control', '2026-02-20');
  await click('Guardar procedimiento');
  await see('Control · 2026-02-20');
  await click('Resumen');
  await see('2 desparasitaciones');
  await p.screenshot({ path: out + '/ficha.png' });
  console.log('Ficha y tratamientos OK');
  await login(docente);
  await go('perfil');
  await fill('q', alumno);
  await click('Buscar usuario');
  await p.selectOption('app-roles select', 'estudiante');
  await click('Actualizar rol');
  await see('Rol actualizado.');
  console.log('Roles OK');

  await go('clinicas');
  await click('Nueva clínica');
  const nombre = 'Clínica ' + randomUUID().slice(0, 8);
  await fill('nombre', nombre);
  await fill('comuna', 'Santiago');
  await click('Guardar clínica');
  await see(nombre);
  await fill('buscar', nombre);
  await click('Buscar');
  await see(nombre);
  await p
    .locator('article')
    .filter({ hasText: nombre })
    .getByRole('button', { name: 'Editar clínica' })
    .click();
  await fill('direccion', 'Avenida de prueba 45');
  await click('Guardar clínica');
  await p.locator('article').filter({ hasText: nombre }).getByText('Avenida de prueba 45').waitFor();
  console.log('Catálogo OK');
  await login(alumno);
  await go('agenda');
  await click('Nueva cita');
  await fill('titulo', 'Control anual');
  const fecha = new Date(Date.now() + 86400000 * 2).toISOString().slice(0, 10);
  await fill('fechaHora', fecha + 'T10:00');
  await p.selectOption('select[name=clinica]', { label: nombre + ' · Santiago' });
  await click('Guardar cita');
  await see('Luna · Control anual');
  await p.screenshot({ path: out + '/agenda.png' });
  await click('Editar cita');
  await p.selectOption('select[name=estado]', 'cancelada');
  await click('Guardar cita');
  await see(fecha + ' · 10:00 · cancelada');
  await click('Mes siguiente');
  await click('Mes anterior');
  await see('Luna · Control anual');
  console.log('Agenda OK');

  await go('educacion');
  await click('Nuevo artículo');
  assert.equal(await p.getByRole('button', { name: 'Revisión docente' }).count(), 0);
  const title = 'Guía de prueba ' + randomUUID().slice(0, 8);
  await fill('titulo', title);
  await fill('resumen', 'Resumen de demostración');
  await fill(
    'contenido',
    'Texto de prueba para comprobar la edición, el envío y la revisión académica.',
  );
  await p
    .locator('input[type=file]')
    .setInputFiles({ name: 'prueba.png', mimeType: 'image/png', buffer: await p.screenshot() });
  await click('Guardar borrador');
  await see(title);
  async function leer() {
    await p
      .locator('article')
      .filter({ hasText: title })
      .getByRole('button', { name: 'Leer artículo' })
      .click();
    await p.locator('img.cover').waitFor();
  }
  await leer();
  await p.screenshot({ path: out + '/autor.png' });
  await click('Enviar a revisión');
  await see('Enviado a revisión.');
  await login(docente);
  await go('educacion');
  await click('Revisión docente');
  await leer();
  await fill('motivo', 'Agrega referencias verificables.');
  await click('Solicitar cambios');
  await see('Correcciones enviadas.');
  await login(alumno);
  await go('educacion');
  await click('Mis artículos');
  await leer();
  await click('Editar artículo');
  await fill('resumen', 'Resumen de demostración corregido');
  await click('Guardar borrador');
  await see('Artículo guardado.');
  await leer();
  await click('Enviar a revisión');
  await see('Enviado a revisión.');
  await login(docente);
  await go('educacion');
  await click('Revisión docente');
  await leer();
  await p.screenshot({ path: out + '/revision.png' });
  await click('Aprobar y publicar');
  await see('Artículo publicado.');
  await click('Biblioteca');
  await fill('buscar', title);
  await click('Buscar');
  await leer();
  await see('Resumen de demostración corregido');
  console.log('Biblioteca, portada, edición y revisión OK');
  assert.deepEqual(errors, []);
} catch (e) {
  console.log((await p.locator('body').innerText()).slice(-600));
  throw e;
} finally {
  await browser.close();
}
