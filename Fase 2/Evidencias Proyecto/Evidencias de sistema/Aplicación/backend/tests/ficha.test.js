const request = require("supertest");
const app = require("../src/app");
const prisma = require("../src/lib/prisma");

const emailA = `test.ficha.a.${Date.now()}@pethub.cl`;
const emailB = `test.ficha.b.${Date.now()}@pethub.cl`;
const password = "ClaveSegura123";

let tokenA;
let tokenB;
let mascotaVaciaId;
let mascotaId;

const conToken = (t) => ({ Authorization: `Bearer ${t}` });
const dias = (n) => new Date(Date.now() + n * 24 * 60 * 60 * 1000).toISOString();

describe("Ficha clínica con pestañas - Sprint 6", () => {
  beforeAll(async () => {
    await request(app).post("/api/auth/registro").send({ nombre: "Usuaria A", email: emailA, password });
    await request(app).post("/api/auth/registro").send({ nombre: "Usuaria B", email: emailB, password });
    tokenA = (await request(app).post("/api/auth/login").send({ email: emailA, password })).body.token;
    tokenB = (await request(app).post("/api/auth/login").send({ email: emailB, password })).body.token;

    mascotaVaciaId = (
      await request(app).post("/api/mascotas").set(conToken(tokenA)).send({ nombre: "Vacía", especie: "Gato" })
    ).body.id;
    mascotaId = (
      await request(app)
        .post("/api/mascotas")
        .set(conToken(tokenA))
        .send({ nombre: "Completa", especie: "Perro", fechaNacimiento: dias(-730) })
    ).body.id;

    // Datos de cada pestaña, creados con los endpoints reales
    await request(app).post("/api/registros-medicos").set(conToken(tokenA)).send({ mascotaId, diagnostico: "Otitis", fecha: dias(-40) });
    await request(app).post("/api/registros-medicos").set(conToken(tokenA)).send({ mascotaId, diagnostico: "Control sano", fecha: dias(-5) });
    await request(app).post("/api/vacunas").set(conToken(tokenA)).send({ mascotaId, nombre: "Antirrábica", fechaAplicacion: dias(-300), fechaProximoRefuerzo: dias(65) });
    await request(app).post("/api/vacunas").set(conToken(tokenA)).send({ mascotaId, nombre: "Óctuple", fechaAplicacion: dias(-400), fechaProximoRefuerzo: dias(-35) });
    await request(app).post("/api/desparasitaciones").set(conToken(tokenA)).send({ mascotaId, tipo: "externa", producto: "Bravecto", fechaAplicacion: dias(-3), aplicada: true });
    await request(app).post("/api/procedimientos").set(conToken(tokenA)).send({ mascotaId, tipo: "cirugia", nombre: "Esterilización", fecha: dias(-10), fechaControl: dias(4), recomendaciones: "Reposo" });
    await request(app).post("/api/citas").set(conToken(tokenA)).send({ mascotaId, tipo: "control", titulo: "Control post operatorio", fechaHora: dias(4) });
  });

  afterAll(async () => {
    const where = { mascota: { usuario: { email: { in: [emailA, emailB] } } } };
    await prisma.cita.deleteMany({ where });
    await prisma.procedimiento.deleteMany({ where });
    await prisma.desparasitacion.deleteMany({ where });
    await prisma.vacuna.deleteMany({ where });
    await prisma.registroMedico.deleteMany({ where });
    await prisma.mascota.deleteMany({ where: { usuario: { email: { in: [emailA, emailB] } } } });
    await prisma.usuario.deleteMany({ where: { email: { in: [emailA, emailB] } } });
    await prisma.$disconnect();
  });

  test("GET /api/fichas/mascota/:id sin token es rechazado", async () => {
    const res = await request(app).get(`/api/fichas/mascota/${mascotaId}`);
    expect(res.status).toBe(401);
  });

  test("la ficha de una mascota sin datos viene vacía pero completa", async () => {
    const res = await request(app).get(`/api/fichas/mascota/${mascotaVaciaId}`).set(conToken(tokenA));
    expect(res.status).toBe(200);
    expect(res.body.resumen.conteos).toEqual({ consultas: 0, vacunas: 0, desparasitaciones: 0, procedimientos: 0 });
    expect(res.body.resumen.ultimaConsulta).toBeNull();
    expect(res.body.resumen.proximaVacuna).toBeNull();
    expect(res.body.resumen.proximoControl).toBeNull();
    expect(res.body.resumen.proximaCita).toBeNull();
    expect(res.body.consultas).toEqual([]);
    expect(res.body.vacunas).toEqual([]);
    expect(res.body.procedimientos).toEqual([]);
    expect(res.body.desparasitacion.historial).toEqual([]);
  });

  test("la ficha completa trae las cinco pestañas", async () => {
    const res = await request(app).get(`/api/fichas/mascota/${mascotaId}`).set(conToken(tokenA));
    expect(res.status).toBe(200);
    expect(Object.keys(res.body).sort()).toEqual(["consultas", "desparasitacion", "procedimientos", "resumen", "vacunas"]);
    expect(res.body.consultas.length).toBe(2);
    expect(res.body.vacunas.length).toBe(2);
    expect(res.body.procedimientos.length).toBe(1);
    expect(res.body.desparasitacion.historial.length).toBe(1);
  });

  test("el resumen calcula conteos, última consulta, próxima vacuna y próximo control", async () => {
    const res = await request(app).get(`/api/fichas/mascota/${mascotaId}`).set(conToken(tokenA));
    const r = res.body.resumen;

    expect(r.conteos).toEqual({ consultas: 2, vacunas: 2, desparasitaciones: 1, procedimientos: 1 });
    expect(r.ultimaConsulta.diagnostico).toBe("Control sano"); // la más reciente
    expect(r.proximaVacuna.nombre).toBe("Antirrábica"); // la de refuerzo futuro, no la vencida
    expect(r.vacunasVencidas).toBe(1); // la Óctuple
    expect(r.proximoControl.nombre).toBe("Esterilización");
    expect(r.proximaCita.titulo).toBe("Control post operatorio"); // la cita agendada más próxima
    expect(r.mascota.nombre).toBe("Completa");
    expect(r.mascota.edadMeses).toBeGreaterThanOrEqual(23);
    expect(r.mascota.esDonante).toBe(false);
    expect(r.desparasitacion.externa.estado).toBe("al_dia");
    expect(r.desparasitacion.interna.estado).toBe("sin_registro");
  });

  test("las consultas vienen de la más reciente a la más antigua e indican sus documentos", async () => {
    const res = await request(app).get(`/api/fichas/mascota/${mascotaId}`).set(conToken(tokenA));
    expect(res.body.consultas[0].diagnostico).toBe("Control sano");
    expect(res.body.consultas[0]._count.documentos).toBe(0);
  });

  test("la pestaña de desparasitación incluye el plan y el historial", async () => {
    const res = await request(app).get(`/api/fichas/mascota/${mascotaId}`).set(conToken(tokenA));
    expect(res.body.desparasitacion.plan.referencial).toBe(true);
    expect(res.body.desparasitacion.plan.externa.ultimoProducto).toBe("Bravecto");
  });

  test("?pestana= devuelve solo la pestaña pedida", async () => {
    const res = await request(app).get(`/api/fichas/mascota/${mascotaId}?pestana=vacunas`).set(conToken(tokenA));
    expect(res.status).toBe(200);
    expect(res.body.pestana).toBe("vacunas");
    expect(res.body.vacunas.length).toBe(2);
    expect(res.body.consultas).toBeUndefined();
  });

  test("una pestaña que no existe es rechazada con 400", async () => {
    const res = await request(app).get(`/api/fichas/mascota/${mascotaId}?pestana=otra`).set(conToken(tokenA));
    expect(res.status).toBe(400);
  });

  test("un id inválido responde 400", async () => {
    const res = await request(app).get("/api/fichas/mascota/abc").set(conToken(tokenA));
    expect(res.status).toBe(400);
  });

  test("otro usuario no puede ver la ficha (404) y una mascota inexistente tampoco", async () => {
    const ajena = await request(app).get(`/api/fichas/mascota/${mascotaId}`).set(conToken(tokenB));
    const noExiste = await request(app).get("/api/fichas/mascota/99999999").set(conToken(tokenA));
    expect(ajena.status).toBe(404);
    expect(noExiste.status).toBe(404);
  });

  test("la ficha de una mascota donante lo indica en el resumen", async () => {
    await prisma.donante.create({ data: { mascotaId, grupoSanguineo: "DEA 1.1+", estado: "activo" } });
    const res = await request(app).get(`/api/fichas/mascota/${mascotaId}?pestana=resumen`).set(conToken(tokenA));
    expect(res.body.resumen.mascota.esDonante).toBe(true);
    await prisma.donante.deleteMany({ where: { mascotaId } });
  });
});
