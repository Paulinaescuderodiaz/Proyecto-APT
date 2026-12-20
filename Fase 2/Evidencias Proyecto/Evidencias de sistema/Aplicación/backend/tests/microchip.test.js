const request = require("supertest");
const app = require("../src/app");
const prisma = require("../src/lib/prisma");

// Dos usuarios para probar que el número de microchip es único en TODO el sistema
const emailA = `test.microchip.a.${Date.now()}@pethub.cl`;
const emailB = `test.microchip.b.${Date.now()}@pethub.cl`;
const password = "ClaveSegura123";

// Números de 15 dígitos únicos por ejecución, para no chocar con datos reales
const base = String(Date.now()).padStart(13, "0").slice(-13);
const chipA = `98${base}`;
const chipB = `97${base}`;

let tokenA;
let tokenB;
let mascotaId;

const conToken = (t) => ({ Authorization: `Bearer ${t}` });

describe("Microchip de la mascota - Sprint 6", () => {
  beforeAll(async () => {
    await request(app).post("/api/auth/registro").send({ nombre: "Usuaria A", email: emailA, password });
    await request(app).post("/api/auth/registro").send({ nombre: "Usuaria B", email: emailB, password });
    tokenA = (await request(app).post("/api/auth/login").send({ email: emailA, password })).body.token;
    tokenB = (await request(app).post("/api/auth/login").send({ email: emailB, password })).body.token;
  });

  afterAll(async () => {
    await prisma.mascota.deleteMany({ where: { usuario: { email: { in: [emailA, emailB] } } } });
    await prisma.usuario.deleteMany({ where: { email: { in: [emailA, emailB] } } });
    await prisma.$disconnect();
  });

  test("una mascota se puede crear sin microchip (es opcional)", async () => {
    const res = await request(app).post("/api/mascotas").set(conToken(tokenA)).send({ nombre: "Sin chip", especie: "Perro" });
    expect(res.status).toBe(201);
    expect(res.body.microchip).toBeNull();
  });

  test("POST registra una mascota con microchip y fecha de implantación", async () => {
    const res = await request(app)
      .post("/api/mascotas")
      .set(conToken(tokenA))
      .send({ nombre: "Toby", especie: "Perro", microchip: chipA, fechaMicrochip: "2025-03-10" });

    expect(res.status).toBe(201);
    expect(res.body.microchip).toBe(chipA);
    expect(res.body.fechaMicrochip).toBeTruthy();
    mascotaId = res.body.id;
  });

  test("el número se guarda sin espacios ni guiones", async () => {
    const conEspacios = `${chipB.slice(0, 3)} ${chipB.slice(3, 6)}-${chipB.slice(6)}`;
    const res = await request(app)
      .post("/api/mascotas")
      .set(conToken(tokenB))
      .send({ nombre: "Mili", especie: "Gato", microchip: conEspacios });
    expect(res.status).toBe(201);
    expect(res.body.microchip).toBe(chipB);
  });

  test("POST rechaza un microchip que no tenga 15 dígitos o tenga letras", async () => {
    const enviar = (microchip) =>
      request(app).post("/api/mascotas").set(conToken(tokenA)).send({ nombre: "X", especie: "Perro", microchip });

    expect((await enviar("12345")).status).toBe(400);
    expect((await enviar("98512345678901A")).status).toBe(400);
    expect((await enviar("9851234567890123")).status).toBe(400); // 16 dígitos
    expect((await enviar(985112345678901)).status).toBe(400); // número en vez de texto
  });

  test("POST rechaza un microchip repetido con 409, incluso de otro usuario", async () => {
    const res = await request(app)
      .post("/api/mascotas")
      .set(conToken(tokenB))
      .send({ nombre: "Copia", especie: "Perro", microchip: chipA });
    expect(res.status).toBe(409);
  });

  test("POST rechaza una fecha de microchip sin número, inválida o futura", async () => {
    const enviar = (extra) =>
      request(app).post("/api/mascotas").set(conToken(tokenA)).send({ nombre: "Y", especie: "Perro", ...extra });
    const manana = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString();

    expect((await enviar({ fechaMicrochip: "2025-03-10" })).status).toBe(400); // sin número
    expect((await enviar({ microchip: `96${base}`, fechaMicrochip: "no-es-fecha" })).status).toBe(400);
    expect((await enviar({ microchip: `96${base}`, fechaMicrochip: manana })).status).toBe(400);
  });

  test("PUT cambia el microchip y rechaza uno que ya es de otra mascota", async () => {
    const nuevo = `95${base}`;
    const cambiado = await request(app).put(`/api/mascotas/${mascotaId}`).set(conToken(tokenA)).send({ microchip: nuevo });
    expect(cambiado.status).toBe(200);
    expect(cambiado.body.microchip).toBe(nuevo);
    expect(cambiado.body.fechaMicrochip).toBeTruthy(); // la fecha anterior se conserva

    const repetido = await request(app).put(`/api/mascotas/${mascotaId}`).set(conToken(tokenA)).send({ microchip: chipB });
    expect(repetido.status).toBe(409);
  });

  test("PUT con el mismo número de la propia mascota no da conflicto", async () => {
    const res = await request(app).put(`/api/mascotas/${mascotaId}`).set(conToken(tokenA)).send({ microchip: `95${base}`, nombre: "Toby" });
    expect(res.status).toBe(200);
  });

  test("PUT sin el campo microchip no lo modifica", async () => {
    const res = await request(app).put(`/api/mascotas/${mascotaId}`).set(conToken(tokenA)).send({ raza: "Labrador" });
    expect(res.status).toBe(200);
    expect(res.body.microchip).toBe(`95${base}`);
  });

  test("PUT con microchip vacío lo quita junto con su fecha", async () => {
    const res = await request(app).put(`/api/mascotas/${mascotaId}`).set(conToken(tokenA)).send({ microchip: "" });
    expect(res.status).toBe(200);
    expect(res.body.microchip).toBeNull();
    expect(res.body.fechaMicrochip).toBeNull();
  });

  test("un microchip liberado puede registrarse en otra mascota", async () => {
    const res = await request(app)
      .post("/api/mascotas")
      .set(conToken(tokenB))
      .send({ nombre: "Reusa", especie: "Perro", microchip: `95${base}` });
    expect(res.status).toBe(201);
  });

  test("la lista de mascotas incluye el microchip", async () => {
    const res = await request(app).get("/api/mascotas").set(conToken(tokenB));
    expect(res.status).toBe(200);
    expect(res.body.some((m) => m.microchip === chipB)).toBe(true);
  });
});
