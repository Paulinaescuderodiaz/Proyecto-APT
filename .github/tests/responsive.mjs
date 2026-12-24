// Requiere los servicios de prueba locales, igual que sprint6.mjs.
import { chromium } from 'playwright';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
const out = process.env.DEMO_OUTPUT || '/tmp/pethub-responsive';
await mkdir(out, { recursive: true });
const usuario = {
  nombre: 'Alex',
  email: randomUUID() + '@example.com',
  password: randomUUID() + 'Aa1!',
};
async function post(path, body, token) {
  const res = await fetch('http://localhost:3000/api/' + path, {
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
await post('auth/registro', usuario);
const { token } = await post('auth/login', usuario);
const pet = await post('mascotas', { nombre: 'Luna', especie: 'Gato' }, token);
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
});
const p = await browser.newPage();
p.setDefaultTimeout(10000);
const fallos = [];
const auditoria = [];
const axe = process.env.AUDIT_AXE ? createRequire(import.meta.url).resolve('axe-core/axe.min.js') : null;
p.on('pageerror', (e) => fallos.push(e.message));
const go = (r) => p.goto('http://localhost:4200/' + r, { waitUntil: 'domcontentloaded' });
async function comprobar(r, privada = false) {
  await go(r);
  await p.locator('main:visible').first().waitFor();
  await p.locator('main h1:visible,main h2:visible').first().waitFor();
  if (r.includes('mascotaId')) await p.locator('app-resumen .stats').waitFor();
  if (axe) await p.addScriptTag({ path: axe });
  for (const [width, height] of [
    [1920, 1080],
    [1440, 960],
    [1024, 768],
    [768, 1024],
    [390, 844],
  ]) {
    await p.setViewportSize({ width, height });
    await p.evaluate(async () => {
      await document.fonts.ready;
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    });
    if (r === 'bienvenida') {
      const direccion = await p.locator('main').evaluate((el) => getComputedStyle(el).flexDirection);
      assert.equal(direccion, width >= 740 ? 'row' : 'column');
    }
    const medidas = await p
      .locator('main:visible')
      .first()
      .evaluate((el) => ({ visible: el.clientWidth, ancho: el.scrollWidth }));
    if (medidas.ancho > medidas.visible + 2 || medidas.visible < 280) fallos.push({ r, width, medidas });
    if (privada) {
      await p.locator(width < 1024 ? 'nav.compacta' : 'aside.sidebar').waitFor();
      if (width < 1024) assert.equal(await p.inputValue('nav.compacta select'), '/' + r.split('?')[0]);
    }
    if (axe) {
      const resultado = await p.evaluate(async () => {
        const { violations } = await window.axe.run(document, {
          runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
        });
        return violations.map((v) => ({
          id: v.id,
          impacto: v.impact,
          nodos: v.nodes.map((n) => n.target),
        }));
      });
      auditoria.push({
        vista: r.split('?')[0] + (r.includes('?') ? '-detalle' : ''),
        width,
        ...medidas,
        resultado,
      });
    }
    await p.screenshot({ path: out + '/' + r.replace(/\?.*/, '-detalle') + '-' + width + '.png' });
  }
  console.log(r, 'OK');
}
try {
  for (const r of ['bienvenida', 'registro', 'login']) await comprobar(r);
  await p.fill('#correo', usuario.email);
  await p.fill('#clave', usuario.password);
  await p.getByRole('button', { name: 'Iniciar sesión', exact: true }).click();
  await p.waitForURL('**/home');
  for (const r of [
    'home',
    'mascotas',
    'mascotas?mascotaId=' + pet.id,
    'perfil',
    'agenda',
    'clinicas',
    'educacion',
    'buscar-donantes',
    'solicitudes-sangre',
    'notificaciones',
    'conversaciones',
  ])
    await comprobar(r, true);
  await p.selectOption('nav.compacta select', '/agenda');
  await p.waitForURL('**/agenda');
  assert.deepEqual(fallos, []);
  if (axe)
    assert.deepEqual(
      auditoria.filter((item) => item.resultado.length),
      [],
    );
} finally {
  if (axe) await writeFile(out + '/axe.json', JSON.stringify(auditoria, null, 2));
  await browser.close();
}
