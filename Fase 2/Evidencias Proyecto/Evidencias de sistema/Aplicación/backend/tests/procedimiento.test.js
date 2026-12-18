const request = require("supertest");
const app = require("../src/app");
const prisma = require("../src/lib/prisma");

// Dos usuarios distintos para probar que cada uno solo ve y edita SUS procedimientos
const emailA = `test.procedimiento.a.${Date.now()}@pethub.cl`;
const emailB = `test.procedimiento.b.${Date.now()}@pethub.cl`;
const password = "ClaveSegura123";

let tokenA;
let tokenB;
let mascotaId;
let cirugiaId;

describe("Procedimientos y cirugías - Sprint 6", () => {
  beforeAll(async () => {
    await request(app).post("/api/auth/registro").send({ nombre: "Usuaria A", email: emailA, password });
    await request(app).post("/api/auth/registro").send({ nombre: "Usuaria B", email: emailB, password });
    tokenA = (await request(app).post("/api/auth/login").send({ email: emailA, password })).body.token;
    tokenB = (await request(app).post("/api/auth/login").send({ email: emailB, password })).body.token;

    const mascota = await request(app)
      .post("/api/mascotas")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ nombre: "Luna", especie: "Gato" });
    mascotaId = mascota.body.id;
  });

  afterAll(async () => {
    await prisma.procedimiento.deleteMany({ where: { mascota: { usuario: { email: { in: [emailA, emailB] } } } } });
    await prisma.mascota.deleteMany({ where: { usuario: { email: { in: [emailA, emailB] } } } });
    await prisma.usuario.deleteMany({ where: { email: { in: [emailA, emailB] } } });
    await prisma.$disconnect();
  });

  test("POST /api/procedimientos sin token es rechazado", async () => {
    const res = await request(app).post("/api/procedimientos").send({ mascotaId, tipo: "cirugia" });
    expect(res.status).toBe(401);
  });

  test("POST registra una cirugía con detalle, recomendaciones y fecha de control", async () => {
    const res = await request(app)
      .post("/api/procedimientos")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({
        mascotaId,
        tipo: "cirugia",
        nombre: "Esterilización",
        fecha: "2026-11-20",
        veterinario: "Dra. Soto",
        clinica: "Clínica Veterinaria Valparaíso",
        detalle: "Ovariohisterectomía sin complicaciones.",
        anestesia: "General inhalatoria",
        recomendaciones: "Reposo 10 días, collar isabelino y retirar puntos a los 10 días.",
        fechaControl: "2026-11-30",
      });

    expect(res.status).toBe(201);
    expect(res.body.tipo).toBe("cirugia");
    expect(res.body.recomendaciones).toMatch(/collar isabelino/);
    expect(res.body.fechaControl).toBeTruthy();
    cirugiaId = res.body.id;
  });

  test("POST registra un procedimiento solo con los datos obligatorios", async () => {
    const res = await request(app)
      .post("/api/procedimientos")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ mascotaId, tipo: "procedimiento", nombre: "Limpieza dental", fecha: "2026-12-01" });

    expect(res.status).toBe(201);
    expect(res.body.detalle).toBeNull();
    expect(res.body.recomendaciones).toBeNull();
  });

  test("POST rechaza datos faltantes, tipo inválido y fechas inconsistentes", async () => {
    const enviar = (extra) =>
      request(app)
        .post("/api/procedimientos")
        .set("Authorization", `Bearer ${tokenA}`)
        .send({ mascotaId, tipo: "cirugia", nombre: "Cirugía", fecha: "2026-11-20", ...extra });

    expect((await enviar({ nombre: undefined })).status).toBe(400);
    expect((await enviar({ tipo: "otro" })).status).toBe(400);
    expect((await enviar({ fecha: "no-es-fecha" })).status).toBe(400);
    expect((await enviar({ fechaControl: "2026-11-01" })).status).toBe(400); // control antes de la cirugía
    expect((await enviar({ recomendaciones: "a".repeat(1001) })).status).toBe(400);
    expect((await enviar({ detalle: 123 })).status).toBe(400);
  });

  test("POST no permite registrar en la mascota de otro usuario (404)", async () => {
    const res = await request(app)
      .post("/api/procedimientos")
      .set("Authorization", `Bearer ${tokenB}`)
      .send({ mascotaId, tipo: "cirugia", nombre: "Intruso", fecha: "2026-11-20" });
    expect(res.status).toBe(404);
  });

  test("GET lista los procedimientos del más reciente al más antiguo y filtra por tipo", async () => {
    const todos = await request(app)
      .get(`/api/procedimientos/mascota/${mascotaId}`)
      .set("Authorization", `Bearer ${tokenA}`);
    expect(todos.status).toBe(200);
    expect(todos.body.length).toBe(2);
    expect(todos.body[0].nombre).toBe("Limpieza dental"); // diciembre antes que noviembre

    const cirugias = await request(app)
      .get(`/api/procedimientos/mascota/${mascotaId}?tipo=cirugia`)
      .set("Authorization", `Bearer ${tokenA}`);
    expect(cirugias.body.length).toBe(1);

    const invalido = await request(app)
      .get(`/api/procedimientos/mascota/${mascotaId}?tipo=otro`)
      .set("Authorization", `Bearer ${tokenA}`);
    expect(invalido.status).toBe(400);
  });

  test("GET /:id devuelve el detalle con las recomendaciones, y 404 para otro usuario", async () => {
    const propio = await request(app)
      .get(`/api/procedimientos/${cirugiaId}`)
      .set("Authorization", `Bearer ${tokenA}`);
    expect(propio.status).toBe(200);
    expect(propio.body.nombre).toBe("Esterilización");
    expect(propio.body.anestesia).toBe("General inhalatoria");
    expect(propio.body.mascota).toBeUndefined(); // no se devuelve la mascota completa

    const ajeno = await request(app)
      .get(`/api/procedimientos/${cirugiaId}`)
      .set("Authorization", `Bearer ${tokenB}`);
    expect(ajeno.status).toBe(404);

    const idMalo = await request(app).get("/api/procedimientos/abc").set("Authorization", `Bearer ${tokenA}`);
    expect(idMalo.status).toBe(400);
  });

  test("GET de la lista de otro usuario es rechazado (404)", async () => {
    const res = await request(app)
      .get(`/api/procedimientos/mascota/${mascotaId}`)
      .set("Authorization", `Bearer ${tokenB}`);
    expect(res.status).toBe(404);
  });

  test("PUT agrega recomendaciones sin duplicar el registro y puede borrar la fecha de control", async () => {
    const antes = await prisma.procedimiento.count({ where: { mascotaId } });
    const res = await request(app)
      .put(`/api/procedimientos/${cirugiaId}`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ recomendaciones: "Dieta blanda por 3 días.", fechaControl: null });
    const despues = await prisma.procedimiento.count({ where: { mascotaId } });

    expect(res.status).toBe(200);
    expect(res.body.recomendaciones).toBe("Dieta blanda por 3 días.");
    expect(res.body.fechaControl).toBeNull();
    expect(res.body.detalle).toMatch(/Ovariohisterectomía/); // lo que no se mandó no cambia
    expect(despues).toBe(antes);
  });

  test("PUT rechaza editar el procedimiento de otro usuario (404) y datos inválidos (400)", async () => {
    const ajeno = await request(app)
      .put(`/api/procedimientos/${cirugiaId}`)
      .set("Authorization", `Bearer ${tokenB}`)
      .send({ detalle: "intruso" });
    expect(ajeno.status).toBe(404);

    const nombreVacio = await request(app)
      .put(`/api/procedimientos/${cirugiaId}`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ nombre: "  " });
    expect(nombreVacio.status).toBe(400);

    const controlAntes = await request(app)
      .put(`/api/procedimientos/${cirugiaId}`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ fechaControl: "2020-01-01" });
    expect(controlAntes.status).toBe(400);
  });
});
