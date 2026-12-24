const request = require("supertest");
const app = require("../src/app");
const prisma = require("../src/lib/prisma");
const { revisarAvisosDeCitas } = require("../src/controllers/cita.controller");

const emailA = `test.cita.a.${Date.now()}@pethub.cl`;
const emailB = `test.cita.b.${Date.now()}@pethub.cl`;
const password = "ClaveSegura123";

let tokenA;
let tokenB;
let usuarioAId;
let mascotaId;
let mascota2Id;
let citaId;

const conToken = (t) => ({ Authorization: `Bearer ${t}` });
const horas = (n) => new Date(Date.now() + n * 60 * 60 * 1000).toISOString();
const dias = (n) => horas(n * 24);

describe("Agenda de horas del tutor - Sprint 6", () => {
  beforeAll(async () => {
    const registroA = await request(app).post("/api/auth/registro").send({ nombre: "Usuaria A", email: emailA, password });
    usuarioAId = registroA.body.id;
    await request(app).post("/api/auth/registro").send({ nombre: "Usuaria B", email: emailB, password });
    tokenA = (await request(app).post("/api/auth/login").send({ email: emailA, password })).body.token;
    tokenB = (await request(app).post("/api/auth/login").send({ email: emailB, password })).body.token;

    mascotaId = (await request(app).post("/api/mascotas").set(conToken(tokenA)).send({ nombre: "Rocky", especie: "Perro" })).body.id;
    mascota2Id = (await request(app).post("/api/mascotas").set(conToken(tokenA)).send({ nombre: "Luna", especie: "Gato" })).body.id;
  });

  afterAll(async () => {
    const usuarios = { email: { in: [emailA, emailB] } };
    await prisma.notificacion.deleteMany({ where: { usuario: usuarios } });
    await prisma.cita.deleteMany({ where: { mascota: { usuario: usuarios } } });
    await prisma.mascota.deleteMany({ where: { usuario: usuarios } });
    await prisma.usuario.deleteMany({ where: usuarios });
    await prisma.$disconnect();
  });

  test("POST /api/citas sin token es rechazado", async () => {
    const res = await request(app).post("/api/citas").send({ mascotaId, titulo: "Control", fechaHora: dias(2) });
    expect(res.status).toBe(401);
  });

  test("POST agenda una cita con los valores por defecto (consulta, 24 horas de aviso)", async () => {
    const res = await request(app)
      .post("/api/citas")
      .set(conToken(tokenA))
      .send({ mascotaId, titulo: "Control anual", fechaHora: dias(10), lugar: "Clínica Valparaíso", veterinario: "Dra. Soto" });

    expect(res.status).toBe(201);
    expect(res.body.tipo).toBe("consulta");
    expect(res.body.estado).toBe("programada");
    expect(res.body.avisoHorasAntes).toBe(24);
    expect(res.body.avisoEnviado).toBe(false);
    citaId = res.body.id;
  });

  test("POST rechaza datos faltantes, tipo inválido, fecha pasada o inválida y aviso fuera de rango", async () => {
    const enviar = (extra) =>
      request(app).post("/api/citas").set(conToken(tokenA)).send({ mascotaId, titulo: "Cita", fechaHora: dias(3), ...extra });

    expect((await enviar({ titulo: undefined })).status).toBe(400);
    expect((await enviar({ titulo: "   " })).status).toBe(400);
    expect((await enviar({ fechaHora: undefined })).status).toBe(400);
    expect((await enviar({ tipo: "paseo" })).status).toBe(400);
    expect((await enviar({ fechaHora: dias(-1) })).status).toBe(400);
    expect((await enviar({ fechaHora: "no-es-fecha" })).status).toBe(400);
    expect((await enviar({ avisoHorasAntes: 0 })).status).toBe(400);
    expect((await enviar({ avisoHorasAntes: 200 })).status).toBe(400);
    expect((await enviar({ avisoHorasAntes: 2.5 })).status).toBe(400);
    expect((await enviar({ notas: "a".repeat(501) })).status).toBe(400);
  });

  test("POST no permite agendar para la mascota de otro usuario (404)", async () => {
    const res = await request(app).post("/api/citas").set(conToken(tokenB)).send({ mascotaId, titulo: "Intruso", fechaHora: dias(3) });
    expect(res.status).toBe(404);
  });

  test("GET lista las citas de menor a mayor fecha y permite filtrar por mascota", async () => {
    await request(app).post("/api/citas").set(conToken(tokenA)).send({ mascotaId: mascota2Id, tipo: "vacuna", titulo: "Vacuna de Luna", fechaHora: dias(3) });

    const todas = await request(app).get("/api/citas").set(conToken(tokenA));
    expect(todas.status).toBe(200);
    expect(todas.body.length).toBe(2);
    expect(todas.body[0].titulo).toBe("Vacuna de Luna"); // la más próxima primero
    expect(todas.body[0].mascota.nombre).toBe("Luna");

    const deRocky = await request(app).get(`/api/citas?mascotaId=${mascotaId}`).set(conToken(tokenA));
    expect(deRocky.body.length).toBe(1);
  });

  test("GET filtra por estado y por rango de fechas, y rechaza filtros inválidos", async () => {
    const programadas = await request(app).get("/api/citas?estado=programada").set(conToken(tokenA));
    expect(programadas.body.length).toBe(2);
    const canceladas = await request(app).get("/api/citas?estado=cancelada").set(conToken(tokenA));
    expect(canceladas.body.length).toBe(0);

    const rango = await request(app)
      .get(`/api/citas?desde=${encodeURIComponent(dias(1))}&hasta=${encodeURIComponent(dias(5))}`)
      .set(conToken(tokenA));
    expect(rango.body.length).toBe(1); // solo la de dentro de 3 días

    expect((await request(app).get("/api/citas?estado=otra").set(conToken(tokenA))).status).toBe(400);
    expect((await request(app).get("/api/citas?desde=xx").set(conToken(tokenA))).status).toBe(400);
    expect((await request(app).get("/api/citas?mascotaId=abc").set(conToken(tokenA))).status).toBe(400);
  });

  test("GET no muestra las citas de otro usuario", async () => {
    const res = await request(app).get("/api/citas").set(conToken(tokenB));
    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  test("GET /:id devuelve el detalle y 404 para otro usuario, 400 para un id inválido", async () => {
    const propia = await request(app).get(`/api/citas/${citaId}`).set(conToken(tokenA));
    expect(propia.status).toBe(200);
    expect(propia.body.titulo).toBe("Control anual");
    expect(propia.body.mascota.nombre).toBe("Rocky");
    expect(propia.body.mascota.usuarioId).toBeUndefined();

    expect((await request(app).get(`/api/citas/${citaId}`).set(conToken(tokenB))).status).toBe(404);
    expect((await request(app).get("/api/citas/abc").set(conToken(tokenA))).status).toBe(400);
  });

  test("PUT reprograma la cita y vuelve a dejar pendiente el aviso previo", async () => {
    await prisma.cita.update({ where: { id: citaId }, data: { avisoEnviado: true } });

    const res = await request(app).put(`/api/citas/${citaId}`).set(conToken(tokenA)).send({ fechaHora: dias(12), lugar: "Otra clínica" });
    expect(res.status).toBe(200);
    expect(res.body.lugar).toBe("Otra clínica");
    expect(res.body.avisoEnviado).toBe(false);
    expect(res.body.titulo).toBe("Control anual"); // lo no enviado no cambia
  });

  test("PUT rechaza reprogramar al pasado, datos inválidos y editar la cita de otro usuario", async () => {
    expect((await request(app).put(`/api/citas/${citaId}`).set(conToken(tokenA)).send({ fechaHora: dias(-2) })).status).toBe(400);
    expect((await request(app).put(`/api/citas/${citaId}`).set(conToken(tokenA)).send({ estado: "perdida" })).status).toBe(400);
    expect((await request(app).put(`/api/citas/${citaId}`).set(conToken(tokenA)).send({ titulo: " " })).status).toBe(400);
    expect((await request(app).put(`/api/citas/${citaId}`).set(conToken(tokenB)).send({ notas: "intruso" })).status).toBe(404);
    expect((await request(app).put("/api/citas/abc").set(conToken(tokenA)).send({})).status).toBe(400);
  });

  test("PUT marca una cita como cancelada sin duplicarla", async () => {
    const antes = await prisma.cita.count({ where: { mascotaId } });
    const res = await request(app).put(`/api/citas/${citaId}`).set(conToken(tokenA)).send({ estado: "cancelada" });
    const despues = await prisma.cita.count({ where: { mascotaId } });
    expect(res.status).toBe(200);
    expect(res.body.estado).toBe("cancelada");
    expect(despues).toBe(antes);
  });

  test("el calendario agrupa las citas del mes por día en hora de Chile", async () => {
    // 2027-03-15 02:30 UTC es el 14 de marzo a las 23:30 en Chile (verano, UTC-3): debe caer el día 14
    const cita = await prisma.cita.create({ data: { mascotaId, titulo: "Noche", fechaHora: new Date("2027-03-15T02:30:00Z") } });
    await prisma.cita.create({ data: { mascotaId, titulo: "Mismo día", fechaHora: new Date("2027-03-14T15:00:00Z") } });
    await prisma.cita.create({ data: { mascotaId: mascota2Id, titulo: "Otro mes", fechaHora: new Date("2027-04-20T15:00:00Z") } });

    const res = await request(app).get("/api/citas/calendario?mes=2027-03").set(conToken(tokenA));
    expect(res.status).toBe(200);
    expect(res.body.mes).toBe("2027-03");
    expect(res.body.zonaHoraria).toBe("America/Santiago");
    expect(res.body.total).toBe(2);
    expect(res.body.dias.length).toBe(1);
    expect(res.body.dias[0].fecha).toBe("2027-03-14");
    expect(res.body.dias[0].citas.map((c) => c.titulo)).toEqual(["Mismo día", "Noche"]);
    expect(cita.id).toBeTruthy();
  });

  test("el calendario de un mes sin citas viene vacío y rechaza un mes inválido", async () => {
    const vacio = await request(app).get("/api/citas/calendario?mes=2030-01").set(conToken(tokenA));
    expect(vacio.status).toBe(200);
    expect(vacio.body.dias).toEqual([]);
    expect(vacio.body.total).toBe(0);

    expect((await request(app).get("/api/citas/calendario").set(conToken(tokenA))).status).toBe(400);
    expect((await request(app).get("/api/citas/calendario?mes=2026-13").set(conToken(tokenA))).status).toBe(400);
    expect((await request(app).get("/api/citas/calendario?mes=diciembre").set(conToken(tokenA))).status).toBe(400);
  });

  test("el calendario solo muestra las citas del propio usuario", async () => {
    const res = await request(app).get("/api/citas/calendario?mes=2027-03").set(conToken(tokenB));
    expect(res.body.total).toBe(0);
  });
});

describe("Agenda de horas - aviso previo", () => {
  const emailC = `test.cita.c.${Date.now()}@pethub.cl`;
  let usuarioCId;
  let mascotaCId;

  beforeAll(async () => {
    const registro = await request(app).post("/api/auth/registro").send({ nombre: "Usuaria C", email: emailC, password });
    usuarioCId = registro.body.id;
    const token = (await request(app).post("/api/auth/login").send({ email: emailC, password })).body.token;
    mascotaCId = (await request(app).post("/api/mascotas").set(conToken(token)).send({ nombre: "Nina", especie: "Perro" })).body.id;
  });

  afterAll(async () => {
    await prisma.notificacion.deleteMany({ where: { usuarioId: usuarioCId } });
    await prisma.cita.deleteMany({ where: { mascotaId: mascotaCId } });
    await prisma.mascota.deleteMany({ where: { id: mascotaCId } });
    await prisma.usuario.deleteMany({ where: { email: emailC } });
  });

  const crear = (datos) => prisma.cita.create({ data: { mascotaId: mascotaCId, titulo: "Control", ...datos } });
  const notificaciones = () => prisma.notificacion.findMany({ where: { usuarioId: usuarioCId, tipo: "recordatorio_cita" } });

  test("crea el aviso cuando la cita entra en su ventana de aviso, una sola vez", async () => {
    const ahora = new Date();
    const cita = await crear({ titulo: "Control de Nina", fechaHora: new Date(ahora.getTime() + 10 * 3600000), avisoHorasAntes: 24 });

    const primera = await revisarAvisosDeCitas(ahora);
    expect(primera).toBeGreaterThanOrEqual(1);
    const avisos = await notificaciones();
    expect(avisos.length).toBe(1);
    expect(avisos[0].mensaje).toMatch(/Nina/);
    expect(avisos[0].mensaje).toMatch(/Control de Nina/);
    expect((await prisma.cita.findUnique({ where: { id: cita.id } })).avisoEnviado).toBe(true);

    await revisarAvisosDeCitas(ahora); // segunda revisión: no duplica
    expect((await notificaciones()).length).toBe(1);
  });

  test("no avisa si todavía falta más que las horas de anticipación", async () => {
    const ahora = new Date();
    const cita = await crear({ titulo: "Lejana", fechaHora: new Date(ahora.getTime() + 100 * 3600000), avisoHorasAntes: 24 });
    await revisarAvisosDeCitas(ahora);
    expect((await prisma.cita.findUnique({ where: { id: cita.id } })).avisoEnviado).toBe(false);
  });

  test("avisa más tarde, cuando la hora de revisión ya entró en la ventana", async () => {
    const ahora = new Date();
    const cita = await crear({ titulo: "Con anticipación", fechaHora: new Date(ahora.getTime() + 50 * 3600000), avisoHorasAntes: 24 });
    const veintiseisHorasDespues = new Date(ahora.getTime() + 26 * 3600000); // faltan 24 h
    await revisarAvisosDeCitas(veintiseisHorasDespues);
    expect((await prisma.cita.findUnique({ where: { id: cita.id } })).avisoEnviado).toBe(true);
  });

  test("respeta las horas de anticipación elegidas por el tutor", async () => {
    const ahora = new Date();
    const cita = await crear({ titulo: "Aviso corto", fechaHora: new Date(ahora.getTime() + 5 * 3600000), avisoHorasAntes: 2 });
    await revisarAvisosDeCitas(ahora); // faltan 5 h y se pidió aviso 2 h antes: aún no
    expect((await prisma.cita.findUnique({ where: { id: cita.id } })).avisoEnviado).toBe(false);
    await revisarAvisosDeCitas(new Date(ahora.getTime() + 3.5 * 3600000)); // faltan 1,5 h: ahora sí
    expect((await prisma.cita.findUnique({ where: { id: cita.id } })).avisoEnviado).toBe(true);
  });

  test("no avisa de citas canceladas, realizadas ni ya pasadas", async () => {
    const ahora = new Date();
    const cancelada = await crear({ titulo: "Cancelada", estado: "cancelada", fechaHora: new Date(ahora.getTime() + 3 * 3600000) });
    const realizada = await crear({ titulo: "Realizada", estado: "realizada", fechaHora: new Date(ahora.getTime() + 3 * 3600000) });
    const pasada = await crear({ titulo: "Pasada", fechaHora: new Date(ahora.getTime() - 3 * 3600000) });

    await revisarAvisosDeCitas(ahora);
    for (const c of [cancelada, realizada, pasada]) {
      expect((await prisma.cita.findUnique({ where: { id: c.id } })).avisoEnviado).toBe(false);
    }
  });

  test("el aviso aparece en las notificaciones del tutor con su tipo", async () => {
    const token = (await request(app).post("/api/auth/login").send({ email: emailC, password })).body.token;
    const filtro = await request(app).get("/api/notificaciones?tipo=cita").set(conToken(token));
    expect(filtro.body.some(aviso => aviso.tipo === "recordatorio_cita")).toBe(true);
    const res = await request(app).get("/api/notificaciones?tipo=recordatorio_cita").set(conToken(token));
    expect(res.status).toBe(200);
    expect(res.body.length).toBeGreaterThanOrEqual(1);
    expect(res.body[0].leida).toBe(false);
  });
});
