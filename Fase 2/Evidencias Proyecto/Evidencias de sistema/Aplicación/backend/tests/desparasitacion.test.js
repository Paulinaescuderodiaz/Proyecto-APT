const request = require("supertest");
const app = require("../src/app");
const prisma = require("../src/lib/prisma");
const { calcularPlan } = require("../src/controllers/desparasitacion.controller");

// Dos usuarios distintos para probar que cada uno solo ve y edita SUS desparasitaciones
const emailA = `test.desparasitacion.a.${Date.now()}@pethub.cl`;
const emailB = `test.desparasitacion.b.${Date.now()}@pethub.cl`;
const password = "ClaveSegura123";

let tokenA;
let tokenB;
let mascotaId;
let desparasitacionId;

// Devuelve una fecha desplazada "dias" días respecto de hoy (negativo = pasado)
const hace = (dias) => new Date(Date.now() + dias * 24 * 60 * 60 * 1000).toISOString();

describe("Desparasitación - Sprint 6 (plan interna y externa)", () => {
  beforeAll(async () => {
    await request(app).post("/api/auth/registro").send({ nombre: "Usuaria A", email: emailA, password });
    await request(app).post("/api/auth/registro").send({ nombre: "Usuaria B", email: emailB, password });
    tokenA = (await request(app).post("/api/auth/login").send({ email: emailA, password })).body.token;
    tokenB = (await request(app).post("/api/auth/login").send({ email: emailB, password })).body.token;

    // Mascota adulta (nació hace unos 2 años) del usuario A
    const mascota = await request(app)
      .post("/api/mascotas")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ nombre: "Rocky", especie: "Perro", fechaNacimiento: hace(-730) });
    mascotaId = mascota.body.id;
  });

  afterAll(async () => {
    await prisma.desparasitacion.deleteMany({ where: { mascota: { usuario: { email: { in: [emailA, emailB] } } } } });
    await prisma.mascota.deleteMany({ where: { usuario: { email: { in: [emailA, emailB] } } } });
    await prisma.usuario.deleteMany({ where: { email: { in: [emailA, emailB] } } });
    await prisma.$disconnect();
  });

  test("POST /api/desparasitaciones sin token es rechazado", async () => {
    const res = await request(app).post("/api/desparasitaciones").send({ mascotaId, tipo: "interna" });
    expect(res.status).toBe(401);
  });

  test("el plan de una mascota sin registros indica 'sin_registro' en ambos tipos", async () => {
    const res = await request(app)
      .get(`/api/desparasitaciones/mascota/${mascotaId}/plan`)
      .set("Authorization", `Bearer ${tokenA}`);

    expect(res.status).toBe(200);
    expect(res.body.interna.estado).toBe("sin_registro");
    expect(res.body.externa.estado).toBe("sin_registro");
    expect(res.body.interna.proximaFecha).toBeNull();
    expect(res.body.referencial).toBe(true);
  });

  test("POST /api/desparasitaciones registra una desparasitación interna con próxima dosis", async () => {
    const res = await request(app)
      .post("/api/desparasitaciones")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({
        mascotaId,
        tipo: "interna",
        producto: "Drontal Plus",
        dosis: "1 comprimido",
        pesoKg: 18.5,
        fechaAplicacion: hace(-100),
        fechaProximaDosis: hace(-10),
        aplicada: true,
      });

    expect(res.status).toBe(201);
    expect(res.body.tipo).toBe("interna");
    expect(res.body.aplicada).toBe(true);
    expect(res.body.pesoKg).toBe(18.5);
    desparasitacionId = res.body.id;
  });

  test("POST rechaza un tipo que no sea interna o externa", async () => {
    const res = await request(app)
      .post("/api/desparasitaciones")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ mascotaId, tipo: "mixta", producto: "X", fechaAplicacion: hace(-1) });
    expect(res.status).toBe(400);
  });

  test("POST rechaza si faltan datos obligatorios (producto)", async () => {
    const res = await request(app)
      .post("/api/desparasitaciones")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ mascotaId, tipo: "interna", fechaAplicacion: hace(-1) });
    expect(res.status).toBe(400);
  });

  test("POST rechaza una próxima dosis anterior a la fecha de aplicación", async () => {
    const res = await request(app)
      .post("/api/desparasitaciones")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ mascotaId, tipo: "externa", producto: "Bravecto", fechaAplicacion: hace(-5), fechaProximaDosis: hace(-10) });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/posterior/);
  });

  test("POST rechaza fechas inválidas, peso fuera de rango y textos demasiado largos", async () => {
    const base = { mascotaId, tipo: "externa", producto: "Bravecto", fechaAplicacion: hace(-5) };
    const enviar = (extra) =>
      request(app).post("/api/desparasitaciones").set("Authorization", `Bearer ${tokenA}`).send({ ...base, ...extra });

    expect((await enviar({ fechaAplicacion: "no-es-fecha" })).status).toBe(400);
    expect((await enviar({ pesoKg: -3 })).status).toBe(400);
    expect((await enviar({ pesoKg: "pesado" })).status).toBe(400);
    expect((await enviar({ notas: "a".repeat(501) })).status).toBe(400);
    expect((await enviar({ aplicada: "si" })).status).toBe(400);
  });

  test("POST no permite registrar en la mascota de otro usuario (404)", async () => {
    const res = await request(app)
      .post("/api/desparasitaciones")
      .set("Authorization", `Bearer ${tokenB}`)
      .send({ mascotaId, tipo: "interna", producto: "Drontal", fechaAplicacion: hace(-1) });
    expect(res.status).toBe(404);
  });

  test("el plan marca la interna como 'vencida' cuando la próxima dosis ya pasó", async () => {
    const res = await request(app)
      .get(`/api/desparasitaciones/mascota/${mascotaId}/plan`)
      .set("Authorization", `Bearer ${tokenA}`);

    expect(res.status).toBe(200);
    expect(res.body.interna.estado).toBe("vencida");
    expect(res.body.interna.origenProxima).toBe("indicada");
    expect(res.body.interna.ultimoProducto).toBe("Drontal Plus");
    expect(res.body.interna.dosisAplicadas).toBe(1);
    expect(res.body.externa.estado).toBe("sin_registro");
  });

  test("al programar una dosis futura el plan pasa a 'al_dia' con origen 'programada'", async () => {
    await request(app)
      .post("/api/desparasitaciones")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ mascotaId, tipo: "interna", producto: "Drontal Plus", fechaAplicacion: hace(30), aplicada: false });

    const res = await request(app)
      .get(`/api/desparasitaciones/mascota/${mascotaId}/plan`)
      .set("Authorization", `Bearer ${tokenA}`);

    expect(res.body.interna.estado).toBe("al_dia");
    expect(res.body.interna.origenProxima).toBe("programada");
    expect(res.body.interna.dosisProgramadas).toBe(1);
  });

  test("GET lista las desparasitaciones y permite filtrar por tipo", async () => {
    await request(app)
      .post("/api/desparasitaciones")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ mascotaId, tipo: "externa", producto: "Bravecto", fechaAplicacion: hace(-3), aplicada: true });

    const todas = await request(app)
      .get(`/api/desparasitaciones/mascota/${mascotaId}`)
      .set("Authorization", `Bearer ${tokenA}`);
    expect(todas.status).toBe(200);
    expect(todas.body.length).toBe(3);

    const externas = await request(app)
      .get(`/api/desparasitaciones/mascota/${mascotaId}?tipo=externa`)
      .set("Authorization", `Bearer ${tokenA}`);
    expect(externas.body.length).toBe(1);
    expect(externas.body[0].producto).toBe("Bravecto");

    const invalido = await request(app)
      .get(`/api/desparasitaciones/mascota/${mascotaId}?tipo=otra`)
      .set("Authorization", `Bearer ${tokenA}`);
    expect(invalido.status).toBe(400);
  });

  test("GET no deja ver las desparasitaciones ni el plan de otro usuario (404)", async () => {
    const lista = await request(app)
      .get(`/api/desparasitaciones/mascota/${mascotaId}`)
      .set("Authorization", `Bearer ${tokenB}`);
    const plan = await request(app)
      .get(`/api/desparasitaciones/mascota/${mascotaId}/plan`)
      .set("Authorization", `Bearer ${tokenB}`);
    expect(lista.status).toBe(404);
    expect(plan.status).toBe(404);
  });

  test("PUT marca una dosis como aplicada sin duplicarla", async () => {
    const antes = await prisma.desparasitacion.count({ where: { mascotaId } });
    const res = await request(app)
      .put(`/api/desparasitaciones/${desparasitacionId}`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ notas: "Sin reacciones", fechaProximaDosis: null });
    const despues = await prisma.desparasitacion.count({ where: { mascotaId } });

    expect(res.status).toBe(200);
    expect(res.body.notas).toBe("Sin reacciones");
    expect(res.body.fechaProximaDosis).toBeNull();
    expect(despues).toBe(antes);
  });

  test("PUT rechaza editar la desparasitación de otro usuario (404) y datos inválidos (400)", async () => {
    const ajena = await request(app)
      .put(`/api/desparasitaciones/${desparasitacionId}`)
      .set("Authorization", `Bearer ${tokenB}`)
      .send({ notas: "intruso" });
    expect(ajena.status).toBe(404);

    const tipoMalo = await request(app)
      .put(`/api/desparasitaciones/${desparasitacionId}`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ tipo: "otra" });
    expect(tipoMalo.status).toBe(400);

    const idMalo = await request(app)
      .put("/api/desparasitaciones/abc")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({});
    expect(idMalo.status).toBe(400);
  });
});

// Lógica del plan probada sola, sin base de datos ni servidor
describe("Desparasitación - cálculo del plan según la edad", () => {
  const hoy = new Date("2026-12-18T12:00:00Z");
  const dia = (n) => new Date(hoy.getTime() + n * 24 * 60 * 60 * 1000);
  const registro = (tipo, aplicadaHace) => ({
    tipo,
    producto: "Producto",
    aplicada: true,
    fechaAplicacion: dia(-aplicadaHace),
    fechaProximaDosis: null,
  });

  test("un cachorro de 2 meses usa frecuencia interna de 15 días y queda vencido a los 20 días", () => {
    const plan = calcularPlan({ id: 1, nombre: "Cachorro", especie: "Perro", fechaNacimiento: dia(-60) }, [registro("interna", 20)], hoy);
    expect(plan.mascota.edadMeses).toBe(1);
    expect(plan.interna.frecuenciaSugeridaDias).toBe(15);
    expect(plan.interna.estado).toBe("vencida");
    expect(plan.interna.origenProxima).toBe("sugerida");
  });

  test("a los 4 meses la frecuencia interna es mensual y a los 8 meses es cada 90 días", () => {
    const cuatro = calcularPlan({ id: 1, nombre: "A", especie: "Gato", fechaNacimiento: dia(-125) }, [], hoy);
    const ocho = calcularPlan({ id: 1, nombre: "B", especie: "Gato", fechaNacimiento: dia(-245) }, [], hoy);
    expect(cuatro.interna.frecuenciaSugeridaDias).toBe(30);
    expect(ocho.interna.frecuenciaSugeridaDias).toBe(90);
  });

  test("sin fecha de nacimiento se asume adulto y la edad queda en null", () => {
    const plan = calcularPlan({ id: 1, nombre: "C", especie: "Perro", fechaNacimiento: null }, [], hoy);
    expect(plan.mascota.edadMeses).toBeNull();
    expect(plan.interna.frecuenciaSugeridaDias).toBe(90);
  });

  test("la externa es siempre cada 30 días y 'proxima' cuando faltan 7 días o menos", () => {
    const plan = calcularPlan({ id: 1, nombre: "D", especie: "Perro", fechaNacimiento: dia(-800) }, [registro("externa", 25)], hoy);
    expect(plan.externa.frecuenciaSugeridaDias).toBe(30);
    expect(plan.externa.diasParaProxima).toBe(5);
    expect(plan.externa.estado).toBe("proxima");
  });

  test("una dosis reciente deja el plan 'al_dia'", () => {
    const plan = calcularPlan({ id: 1, nombre: "E", especie: "Perro", fechaNacimiento: dia(-800) }, [registro("externa", 2), registro("interna", 2)], hoy);
    expect(plan.externa.estado).toBe("al_dia");
    expect(plan.interna.estado).toBe("al_dia");
  });
});
