const request = require("supertest");
const fs = require("fs");
const path = require("path");
const app = require("../src/app");
const prisma = require("../src/lib/prisma");

// Sección educativa, roles y catálogo de clínicas - Sprint 6
const sufijo = Date.now();
const correo = (nombre) => `test.edu.${nombre}.${sufijo}@pethub.cl`;
const password = "ClaveSegura123";
const nombres = ["tutor", "estudiante", "estudiante2", "docente", "docente2"];

const token = {};
const usuarioId = {};
const conToken = (t) => ({ Authorization: `Bearer ${t}` });

// Una imagen PNG mínima válida de 1x1 píxel
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");

const articuloBase = {
  titulo: "Cómo cuidar a un cachorro",
  resumen: "Guía breve con los cuidados esenciales del primer año de vida.",
  contenido: "Un cachorro necesita vacunas al día, una alimentación adecuada a su edad, desparasitación periódica y mucho cariño. ".repeat(2),
  categoria: "vacunas",
  especie: "perro",
};

// Crea un artículo y lo lleva hasta el estado indicado
async function articulo(autor, datos = {}) {
  const res = await request(app).post("/api/articulos").set(conToken(token[autor])).send({ ...articuloBase, ...datos });
  return res.body;
}

describe("Roles y catálogo de clínicas - Sprint 6", () => {
  const clinicasCreadas = [];

  beforeAll(async () => {
    for (const nombre of nombres) {
      const registro = await request(app).post("/api/auth/registro").send({ nombre: `Test ${nombre}`, email: correo(nombre), password });
      usuarioId[nombre] = registro.body.id;
    }
    await prisma.usuario.update({ where: { id: usuarioId.estudiante }, data: { rol: "estudiante" } });
    await prisma.usuario.update({ where: { id: usuarioId.estudiante2 }, data: { rol: "estudiante" } });
    await prisma.usuario.update({ where: { id: usuarioId.docente }, data: { rol: "docente" } });
    await prisma.usuario.update({ where: { id: usuarioId.docente2 }, data: { rol: "docente" } });
    for (const nombre of nombres) {
      token[nombre] = (await request(app).post("/api/auth/login").send({ email: correo(nombre), password })).body.token;
    }
  });

  afterAll(async () => {
    const ids = Object.values(usuarioId);
    const portadas = await prisma.articulo.findMany({ where: { autorId: { in: ids }, portada: { not: null } }, select: { portada: true } });
    portadas.forEach((a) => fs.unlink(path.resolve("uploads", a.portada), () => {}));
    await prisma.notificacion.deleteMany({ where: { usuarioId: { in: ids } } });
    await prisma.articulo.deleteMany({ where: { autorId: { in: ids } } });
    await prisma.cita.deleteMany({ where: { mascota: { usuarioId: { in: ids } } } });
    await prisma.mascota.deleteMany({ where: { usuarioId: { in: ids } } });
    await prisma.clinica.deleteMany({ where: { id: { in: clinicasCreadas } } });
    await prisma.usuario.deleteMany({ where: { id: { in: ids } } });
    await prisma.$disconnect();
  });

  // ---------------- Roles ----------------

  test("un usuario nuevo es tutor y el rol aparece en el login y el perfil", async () => {
    const login = await request(app).post("/api/auth/login").send({ email: correo("tutor"), password });
    expect(login.body.usuario.rol).toBe("tutor");
    const perfil = await request(app).get("/api/auth/perfil").set(conToken(token.tutor));
    expect(perfil.body.rol).toBe("tutor");
    const docente = await request(app).get("/api/auth/perfil").set(conToken(token.docente));
    expect(docente.body.rol).toBe("docente");
  });

  test("el registro no permite elegirse un rol a sí mismo", async () => {
    const email = correo("intruso");
    const res = await request(app).post("/api/auth/registro").send({ nombre: "Intruso", email, password, rol: "docente" });
    const creado = await prisma.usuario.findUnique({ where: { email } });
    expect(res.status).toBe(201);
    expect(creado.rol).toBe("tutor");
    await prisma.usuario.delete({ where: { email } });
  });

  test("solo un docente puede buscar usuarios y cambiar roles", async () => {
    expect((await request(app).get("/api/usuarios?q=Test").set(conToken(token.tutor))).status).toBe(403);
    expect((await request(app).get("/api/usuarios?q=Test").set(conToken(token.estudiante))).status).toBe(403);
    expect((await request(app).put(`/api/usuarios/${usuarioId.tutor}/rol`).set(conToken(token.estudiante)).send({ rol: "docente" })).status).toBe(403);
    expect((await request(app).get("/api/usuarios?q=Test")).status).toBe(401);
  });

  test("el docente busca usuarios sin ver contraseñas y exige al menos 3 caracteres", async () => {
    const res = await request(app).get(`/api/usuarios?q=${encodeURIComponent(correo("estudiante2"))}`).set(conToken(token.docente));
    expect(res.status).toBe(200);
    expect(res.body.length).toBe(1);
    expect(res.body[0].rol).toBe("estudiante");
    expect(res.body[0].password).toBeUndefined();
    expect((await request(app).get("/api/usuarios?q=ab").set(conToken(token.docente))).status).toBe(400);
  });

  test("el docente cambia el rol de otro usuario y el cambio vale al instante", async () => {
    // El tutor aún no puede escribir
    expect((await request(app).post("/api/articulos").set(conToken(token.tutor)).send(articuloBase)).status).toBe(403);
    const res = await request(app).put(`/api/usuarios/${usuarioId.tutor}/rol`).set(conToken(token.docente)).send({ rol: "estudiante" });
    expect(res.status).toBe(200);
    expect(res.body.rol).toBe("estudiante");
    // Con el mismo token de antes ya puede escribir
    expect((await request(app).post("/api/articulos").set(conToken(token.tutor)).send(articuloBase)).status).toBe(201);
    // Se vuelve a dejar como tutor para el resto de las pruebas
    await request(app).put(`/api/usuarios/${usuarioId.tutor}/rol`).set(conToken(token.docente)).send({ rol: "tutor" });
    expect((await request(app).post("/api/articulos").set(conToken(token.tutor)).send(articuloBase)).status).toBe(403);
  });

  test("cambiar rol rechaza roles inválidos, ids inválidos, usuarios inexistentes y quitarse el propio rol de docente", async () => {
    const cambiar = (id, body, t = token.docente) => request(app).put(`/api/usuarios/${id}/rol`).set(conToken(t)).send(body);
    expect((await cambiar(usuarioId.tutor, { rol: "administrador" })).status).toBe(400);
    expect((await cambiar("abc", { rol: "tutor" })).status).toBe(400);
    expect((await cambiar(99999999, { rol: "tutor" })).status).toBe(404);
    expect((await cambiar(usuarioId.docente, { rol: "tutor" })).status).toBe(400);
  });

  // ---------------- Clínicas ----------------

  test("el catálogo de clínicas: el tutor lee pero no escribe", async () => {
    expect((await request(app).get("/api/clinicas").set(conToken(token.tutor))).status).toBe(200);
    expect((await request(app).post("/api/clinicas").set(conToken(token.tutor)).send({ nombre: "X" })).status).toBe(403);
    expect((await request(app).post("/api/clinicas").set(conToken(token.estudiante)).send({ nombre: "X" })).status).toBe(403);
    expect((await request(app).get("/api/clinicas")).status).toBe(401);
  });

  test("el docente agrega una clínica al catálogo y se valida su información", async () => {
    const res = await request(app)
      .post("/api/clinicas")
      .set(conToken(token.docente))
      .send({ nombre: `Clínica Test ${sufijo}`, direccion: "Av. Principal 123", comuna: "Valparaíso", telefono: "+56 32 123 4567" });
    expect(res.status).toBe(201);
    expect(res.body.activa).toBe(true);
    clinicasCreadas.push(res.body.id);

    const enviar = (extra) => request(app).post("/api/clinicas").set(conToken(token.docente)).send({ nombre: "Otra", ...extra });
    expect((await enviar({ nombre: undefined })).status).toBe(400);
    expect((await enviar({ nombre: "   " })).status).toBe(400);
    expect((await enviar({ comuna: "a".repeat(61) })).status).toBe(400);
    expect((await enviar({ telefono: 12345 })).status).toBe(400);
  });

  test("se puede filtrar el catálogo por comuna y por nombre", async () => {
    const otra = await request(app).post("/api/clinicas").set(conToken(token.docente)).send({ nombre: `Vet Sur ${sufijo}`, comuna: "Viña del Mar" });
    clinicasCreadas.push(otra.body.id);

    const porComuna = await request(app).get("/api/clinicas?comuna=valparaíso").set(conToken(token.tutor));
    expect(porComuna.body.some((c) => c.id === clinicasCreadas[0])).toBe(true);
    expect(porComuna.body.some((c) => c.id === otra.body.id)).toBe(false);

    const porNombre = await request(app).get(`/api/clinicas?q=vet sur ${sufijo}`).set(conToken(token.tutor));
    expect(porNombre.body.map((c) => c.id)).toEqual([otra.body.id]);
  });

  test("el docente edita una clínica y al darla de baja deja de aparecer", async () => {
    const id = clinicasCreadas[1];
    const editada = await request(app).put(`/api/clinicas/${id}`).set(conToken(token.docente)).send({ telefono: "123456", comuna: "" });
    expect(editada.status).toBe(200);
    expect(editada.body.telefono).toBe("123456");
    expect(editada.body.comuna).toBeNull();

    expect((await request(app).put(`/api/clinicas/${id}`).set(conToken(token.tutor)).send({ nombre: "Hack" })).status).toBe(403);
    expect((await request(app).put(`/api/clinicas/${id}`).set(conToken(token.docente)).send({ nombre: " " })).status).toBe(400);
    expect((await request(app).put(`/api/clinicas/${id}`).set(conToken(token.docente)).send({ activa: "no" })).status).toBe(400);

    await request(app).put(`/api/clinicas/${id}`).set(conToken(token.docente)).send({ activa: false });
    expect((await request(app).get(`/api/clinicas/${id}`).set(conToken(token.tutor))).status).toBe(404);
    const lista = await request(app).get("/api/clinicas").set(conToken(token.tutor));
    expect(lista.body.some((c) => c.id === id)).toBe(false);
    expect((await request(app).get("/api/clinicas/abc").set(conToken(token.tutor))).status).toBe(400);
  });

  // ---------------- Citas con clínica ----------------

  test("una cita puede apuntar a una clínica del catálogo, que es opcional", async () => {
    const mascota = await request(app).post("/api/mascotas").set(conToken(token.tutor)).send({ nombre: "Rocky", especie: "Perro" });
    const mascotaId = mascota.body.id;
    const manana = new Date(Date.now() + 2 * 24 * 3600 * 1000).toISOString();
    const crear = (extra) => request(app).post("/api/citas").set(conToken(token.tutor)).send({ mascotaId, titulo: "Control", fechaHora: manana, ...extra });

    const conClinica = await crear({ clinicaId: clinicasCreadas[0] });
    expect(conClinica.status).toBe(201);
    expect(conClinica.body.clinicaId).toBe(clinicasCreadas[0]);

    const detalle = await request(app).get(`/api/citas/${conClinica.body.id}`).set(conToken(token.tutor));
    expect(detalle.body.clinica.nombre).toBe(`Clínica Test ${sufijo}`);
    const lista = await request(app).get("/api/citas").set(conToken(token.tutor));
    expect(lista.body[0].clinica.id).toBe(clinicasCreadas[0]);

    expect((await crear({ clinicaId: 99999999 })).status).toBe(400); // no existe
    expect((await crear({ clinicaId: clinicasCreadas[1] })).status).toBe(400); // está dada de baja
    expect((await crear({ clinicaId: "abc" })).status).toBe(400);
    expect((await crear({})).status).toBe(201); // sin clínica sigue funcionando

    const quitada = await request(app).put(`/api/citas/${conClinica.body.id}`).set(conToken(token.tutor)).send({ clinicaId: null });
    expect(quitada.body.clinicaId).toBeNull();
    const cambiada = await request(app).put(`/api/citas/${conClinica.body.id}`).set(conToken(token.tutor)).send({ clinicaId: clinicasCreadas[0] });
    expect(cambiada.body.clinicaId).toBe(clinicasCreadas[0]);
    expect((await request(app).put(`/api/citas/${conClinica.body.id}`).set(conToken(token.tutor)).send({ clinicaId: 99999999 })).status).toBe(400);
  });
});

describe("Sección educativa - artículos revisados por docentes - Sprint 6", () => {
  beforeAll(async () => {
    for (const nombre of nombres) {
      const registro = await request(app).post("/api/auth/registro").send({ nombre: `Edu ${nombre}`, email: correo(`b${nombre}`), password });
      usuarioId[`b${nombre}`] = registro.body.id;
    }
    await prisma.usuario.update({ where: { id: usuarioId.bestudiante }, data: { rol: "estudiante" } });
    await prisma.usuario.update({ where: { id: usuarioId.bestudiante2 }, data: { rol: "estudiante" } });
    await prisma.usuario.update({ where: { id: usuarioId.bdocente }, data: { rol: "docente" } });
    await prisma.usuario.update({ where: { id: usuarioId.bdocente2 }, data: { rol: "docente" } });
    for (const nombre of nombres) {
      token[`b${nombre}`] = (await request(app).post("/api/auth/login").send({ email: correo(`b${nombre}`), password })).body.token;
    }
  });

  afterAll(async () => {
    const ids = nombres.map((n) => usuarioId[`b${n}`]);
    const portadas = await prisma.articulo.findMany({ where: { autorId: { in: ids }, portada: { not: null } }, select: { portada: true } });
    portadas.forEach((a) => fs.unlink(path.resolve("uploads", a.portada), () => {}));
    await prisma.notificacion.deleteMany({ where: { usuarioId: { in: ids } } });
    await prisma.articulo.deleteMany({ where: { OR: [{ autorId: { in: ids } }, { revisorId: { in: ids } }] } });
    await prisma.usuario.deleteMany({ where: { id: { in: ids } } });
  });

  const A = (autor, datos) => articulo(`b${autor}`, datos);
  const t = (nombre) => conToken(token[`b${nombre}`]);

  test("solo estudiantes y docentes pueden escribir; el tutor solo lee", async () => {
    expect((await request(app).post("/api/articulos").set(t("tutor")).send(articuloBase)).status).toBe(403);
    expect((await request(app).get("/api/articulos/mios").set(t("tutor"))).status).toBe(403);
    expect((await request(app).post("/api/articulos").send(articuloBase)).status).toBe(401);
    expect((await request(app).get("/api/articulos").set(t("tutor"))).status).toBe(200);
  });

  test("un estudiante crea un artículo y queda en borrador", async () => {
    const res = await request(app).post("/api/articulos").set(t("estudiante")).send(articuloBase);
    expect(res.status).toBe(201);
    expect(res.body.estado).toBe("borrador");
    expect(res.body.autorId).toBe(usuarioId.bestudiante);
    expect(res.body.publicadoAt).toBeNull();
  });

  test("se rechazan artículos con datos inválidos", async () => {
    const enviar = (extra) => request(app).post("/api/articulos").set(t("estudiante")).send({ ...articuloBase, ...extra });
    expect((await enviar({ titulo: "abc" })).status).toBe(400);
    expect((await enviar({ titulo: undefined })).status).toBe(400);
    expect((await enviar({ resumen: "breve" })).status).toBe(400);
    expect((await enviar({ contenido: "muy corto" })).status).toBe(400);
    expect((await enviar({ contenido: "a".repeat(10001) })).status).toBe(400);
    expect((await enviar({ categoria: "astrologia" })).status).toBe(400);
    expect((await enviar({ especie: "dragon" })).status).toBe(400);
    expect((await enviar({ titulo: 12345 })).status).toBe(400);
  });

  test("un borrador solo lo ven su autor y los docentes, y no aparece en el listado público", async () => {
    const borrador = await A("estudiante", { titulo: "Borrador privado de prueba" });
    expect((await request(app).get(`/api/articulos/${borrador.id}`).set(t("tutor"))).status).toBe(404);
    expect((await request(app).get(`/api/articulos/${borrador.id}`).set(t("estudiante2"))).status).toBe(404);
    expect((await request(app).get(`/api/articulos/${borrador.id}`).set(t("estudiante"))).status).toBe(200);
    expect((await request(app).get(`/api/articulos/${borrador.id}`).set(t("docente"))).status).toBe(200);

    const publico = await request(app).get("/api/articulos?q=Borrador privado de prueba").set(t("tutor"));
    expect(publico.body.total).toBe(0);
  });

  test("el autor edita su borrador sin duplicarlo", async () => {
    const borrador = await A("estudiante");
    const antes = await prisma.articulo.count({ where: { autorId: usuarioId.bestudiante } });
    const res = await request(app).put(`/api/articulos/${borrador.id}`).set(t("estudiante")).send({ titulo: "Título corregido", especie: "gato" });
    const despues = await prisma.articulo.count({ where: { autorId: usuarioId.bestudiante } });
    expect(res.status).toBe(200);
    expect(res.body.titulo).toBe("Título corregido");
    expect(res.body.especie).toBe("gato");
    expect(res.body.resumen).toBe(articuloBase.resumen); // lo que no se manda no cambia
    expect(despues).toBe(antes);

    expect((await request(app).put(`/api/articulos/${borrador.id}`).set(t("estudiante")).send({ titulo: "x" })).status).toBe(400);
    expect((await request(app).put(`/api/articulos/${borrador.id}`).set(t("estudiante2")).send({ titulo: "Ajeno editado" })).status).toBe(404);
    expect((await request(app).put(`/api/articulos/${borrador.id}`).set(t("tutor")).send({ titulo: "Tutor edita" })).status).toBe(403);
    expect((await request(app).put("/api/articulos/abc").set(t("estudiante")).send({})).status).toBe(400);
  });

  test("flujo completo: enviar a revisión, aprobar y publicar, con aviso al autor", async () => {
    const borrador = await A("estudiante", { titulo: "Flujo completo de prueba", categoria: "nutricion", especie: "todas" });

    const enviado = await request(app).post(`/api/articulos/${borrador.id}/enviar`).set(t("estudiante"));
    expect(enviado.status).toBe(200);
    expect(enviado.body.estado).toBe("en_revision");

    // En revisión ya no se puede editar y aparece en la bandeja del docente
    expect((await request(app).put(`/api/articulos/${borrador.id}`).set(t("estudiante")).send({ titulo: "Cambio tardío" })).status).toBe(409);
    expect((await request(app).post(`/api/articulos/${borrador.id}/enviar`).set(t("estudiante"))).status).toBe(409);
    const bandeja = await request(app).get("/api/articulos/revision").set(t("docente"));
    expect(bandeja.body.some((a) => a.id === borrador.id)).toBe(true);
    expect((await request(app).get("/api/articulos/revision").set(t("estudiante"))).status).toBe(403);

    // Solo un docente aprueba
    expect((await request(app).post(`/api/articulos/${borrador.id}/aprobar`).set(t("estudiante2"))).status).toBe(403);
    expect((await request(app).post(`/api/articulos/${borrador.id}/aprobar`).set(t("tutor"))).status).toBe(403);
    const aprobado = await request(app).post(`/api/articulos/${borrador.id}/aprobar`).set(t("docente"));
    expect(aprobado.status).toBe(200);
    expect(aprobado.body.estado).toBe("publicado");
    expect(aprobado.body.revisorId).toBe(usuarioId.bdocente);
    expect(aprobado.body.publicadoAt).toBeTruthy();

    // El tutor ya lo puede leer, con el aviso educativo
    const detalle = await request(app).get(`/api/articulos/${borrador.id}`).set(t("tutor"));
    expect(detalle.status).toBe(200);
    expect(detalle.body.contenido).toBe(articuloBase.contenido.trim());
    expect(detalle.body.aviso).toMatch(/no reemplaza la consulta con un veterinario/i);
    expect(detalle.body.autor.nombre).toBe("Edu estudiante");
    expect(detalle.body.autorId).toBeUndefined();

    // El autor recibe una notificación
    const avisos = await request(app).get("/api/notificaciones?tipo=articulo_revisado").set(t("estudiante"));
    expect(avisos.body.some((n) => /aprobado/.test(n.mensaje))).toBe(true);

    // Ya publicado no se puede aprobar de nuevo ni volver a modificar
    expect((await request(app).post(`/api/articulos/${borrador.id}/aprobar`).set(t("docente2"))).status).toBe(409);
    expect((await request(app).put(`/api/articulos/${borrador.id}`).set(t("estudiante")).send({ titulo: "Cambio posterior" })).status).toBe(409);
  });

  test("un docente no puede aprobar ni rechazar su propio artículo", async () => {
    const propio = await A("docente", { titulo: "Artículo escrito por un docente" });
    await request(app).post(`/api/articulos/${propio.id}/enviar`).set(t("docente"));
    expect((await request(app).post(`/api/articulos/${propio.id}/aprobar`).set(t("docente"))).status).toBe(403);
    expect((await request(app).post(`/api/articulos/${propio.id}/rechazar`).set(t("docente")).send({ motivo: "Motivo suficientemente largo" })).status).toBe(403);
    // Otro docente sí puede
    expect((await request(app).post(`/api/articulos/${propio.id}/aprobar`).set(t("docente2"))).status).toBe(200);
  });

  test("rechazar exige un motivo, el autor lo ve, corrige y vuelve a enviar", async () => {
    const borrador = await A("estudiante2", { titulo: "Artículo que será rechazado" });
    await request(app).post(`/api/articulos/${borrador.id}/enviar`).set(t("estudiante2"));

    expect((await request(app).post(`/api/articulos/${borrador.id}/rechazar`).set(t("docente")).send({})).status).toBe(400);
    expect((await request(app).post(`/api/articulos/${borrador.id}/rechazar`).set(t("docente")).send({ motivo: "corto" })).status).toBe(400);

    const rechazado = await request(app).post(`/api/articulos/${borrador.id}/rechazar`).set(t("docente")).send({ motivo: "Falta citar la fuente de la dosis indicada." });
    expect(rechazado.status).toBe(200);
    expect(rechazado.body.estado).toBe("rechazado");

    const mios = await request(app).get("/api/articulos/mios").set(t("estudiante2"));
    const propio = mios.body.find((a) => a.id === borrador.id);
    expect(propio.motivoRechazo).toMatch(/fuente/);
    const avisos = await request(app).get("/api/notificaciones?tipo=articulo_revisado").set(t("estudiante2"));
    expect(avisos.body.some((n) => /necesita cambios/.test(n.mensaje))).toBe(true);

    // Corrige y reenvía: el motivo anterior se borra
    const corregido = await request(app).put(`/api/articulos/${borrador.id}`).set(t("estudiante2")).send({ contenido: `${articuloBase.contenido} Fuente: Colegio Médico Veterinario.` });
    expect(corregido.status).toBe(200);
    const reenviado = await request(app).post(`/api/articulos/${borrador.id}/enviar`).set(t("estudiante2"));
    expect(reenviado.body.estado).toBe("en_revision");
    expect(reenviado.body.motivoRechazo).toBeNull();
  });

  test("solo se puede revisar un artículo que esté en revisión", async () => {
    const borrador = await A("estudiante");
    expect((await request(app).post(`/api/articulos/${borrador.id}/aprobar`).set(t("docente"))).status).toBe(409);
    expect((await request(app).post(`/api/articulos/${borrador.id}/rechazar`).set(t("docente")).send({ motivo: "Motivo suficientemente largo" })).status).toBe(409);
    expect((await request(app).post("/api/articulos/99999999/aprobar").set(t("docente"))).status).toBe(404);
    expect((await request(app).post("/api/articulos/abc/aprobar").set(t("docente"))).status).toBe(400);
  });

  test("el listado público filtra por categoría, especie y texto, y se pagina", async () => {
    const publicar = async (datos) => {
      const a = await A("estudiante", datos);
      await request(app).post(`/api/articulos/${a.id}/enviar`).set(t("estudiante"));
      await request(app).post(`/api/articulos/${a.id}/aprobar`).set(t("docente"));
      return a;
    };
    const marca = `zzfiltro${sufijo}`;
    await publicar({ titulo: `Higiene del perro ${marca}`, categoria: "higiene", especie: "perro" });
    await publicar({ titulo: `Higiene del gato ${marca}`, categoria: "higiene", especie: "gato" });
    await publicar({ titulo: `Primeros auxilios ${marca}`, categoria: "primeros_auxilios", especie: "todas" });

    const todos = await request(app).get(`/api/articulos?q=${marca}`).set(t("tutor"));
    expect(todos.body.total).toBe(3);
    expect(todos.body.aviso).toMatch(/estudiantes/);
    expect(todos.body.articulos[0].contenido).toBeUndefined(); // el listado no trae el texto completo

    const higiene = await request(app).get(`/api/articulos?q=${marca}&categoria=higiene`).set(t("tutor"));
    expect(higiene.body.total).toBe(2);

    const soloPerro = await request(app).get(`/api/articulos?q=${marca}&especie=perro`).set(t("tutor"));
    expect(soloPerro.body.articulos.map((a) => a.especie).sort()).toEqual(["perro", "todas"]); // incluye los de "todas"

    const pagina1 = await request(app).get(`/api/articulos?q=${marca}&limite=2&pagina=1`).set(t("tutor"));
    const pagina2 = await request(app).get(`/api/articulos?q=${marca}&limite=2&pagina=2`).set(t("tutor"));
    expect(pagina1.body.articulos.length).toBe(2);
    expect(pagina2.body.articulos.length).toBe(1);
    expect(pagina1.body.total).toBe(3);

    expect((await request(app).get("/api/articulos?categoria=otra").set(t("tutor"))).status).toBe(400);
    expect((await request(app).get("/api/articulos?especie=dragon").set(t("tutor"))).status).toBe(400);
    expect((await request(app).get("/api/articulos?limite=100").set(t("tutor"))).status).toBe(400);
    expect((await request(app).get("/api/articulos?pagina=0").set(t("tutor"))).status).toBe(400);
  });

  test("las búsquedas no se rompen con texto malicioso", async () => {
    const res = await request(app).get(`/api/articulos?q=${encodeURIComponent("' OR '1'='1")}`).set(t("tutor"));
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(0);
  });

  test("la imagen de portada: formatos, tamaño, estado y visibilidad", async () => {
    const borrador = await A("estudiante", { titulo: "Artículo con portada" });
    const subir = (id, buffer, nombre, tipo, usuario = "estudiante") =>
      request(app).post(`/api/articulos/${id}/portada`).set(t(usuario)).attach("portada", buffer, { filename: nombre, contentType: tipo });

    const ok = await subir(borrador.id, PNG, "portada.png", "image/png");
    expect(ok.status).toBe(200);
    expect(ok.body.portada).toMatch(/^portada-.*\.png$/);
    const primera = ok.body.portada;
    expect(fs.existsSync(path.resolve("uploads", primera))).toBe(true);

    // Al reemplazarla, la anterior se borra del disco
    const otra = await subir(borrador.id, PNG, "otra.png", "image/png");
    expect(otra.status).toBe(200);
    await new Promise((r) => setTimeout(r, 100));
    expect(fs.existsSync(path.resolve("uploads", primera))).toBe(false);

    expect((await subir(borrador.id, Buffer.from("hola"), "nota.txt", "text/plain")).status).toBe(400);
    expect((await subir(borrador.id, Buffer.alloc(2 * 1024 * 1024 + 10), "grande.png", "image/png")).status).toBe(400);
    expect((await subir(borrador.id, PNG, "ajena.png", "image/png", "estudiante2")).status).toBe(404);
    expect((await subir(borrador.id, PNG, "tutor.png", "image/png", "tutor")).status).toBe(403);
    expect((await request(app).post(`/api/articulos/${borrador.id}/portada`).set(t("estudiante"))).status).toBe(400); // sin archivo
    expect((await subir("abc", PNG, "x.png", "image/png")).status).toBe(400);

    // Visibilidad: borrador solo autor y docente; publicado, todos
    expect((await request(app).get(`/api/articulos/${borrador.id}/portada`).set(t("estudiante"))).status).toBe(200);
    expect((await request(app).get(`/api/articulos/${borrador.id}/portada`).set(t("tutor"))).status).toBe(404);
    await request(app).post(`/api/articulos/${borrador.id}/enviar`).set(t("estudiante"));
    expect((await subir(borrador.id, PNG, "tarde.png", "image/png")).status).toBe(409); // en revisión: ya no se cambia
    await request(app).post(`/api/articulos/${borrador.id}/aprobar`).set(t("docente"));
    const publica = await request(app).get(`/api/articulos/${borrador.id}/portada`).set(t("tutor"));
    expect(publica.status).toBe(200);
    expect(publica.headers["content-type"]).toMatch(/image\/png/);
    expect((await request(app).get("/api/articulos/99999999/portada").set(t("tutor"))).status).toBe(404);
  });

  test("dos decisiones simultáneas producen una única resolución y aviso", async () => {
    const a = await A("estudiante2", {titulo:"Revisión simultánea " + sufijo});
    await request(app).post('/api/articulos/' + a.id + '/enviar').set(t('estudiante2')).expect(200);
    const decisiones = await Promise.all(['docente','docente2'].map(rol =>
      request(app).post('/api/articulos/' + a.id + '/aprobar').set(t(rol))));
    expect(decisiones.map(r=>r.status).sort()).toEqual([200,409]);
    const avisos = await prisma.notificacion.count({where:{usuarioId:usuarioId.bestudiante2,mensaje:{contains:a.titulo}}});
    expect(avisos).toBe(1);
  });

  test("la portada exige contenido de imagen y la extensión deriva del formato", async () => {
    const a = await A("estudiante");
    const enviar = (buffer) => request(app).post('/api/articulos/' + a.id + '/portada')
      .set(t('estudiante')).attach('portada',buffer,{filename:'ejemplo.dat',contentType:'image/png'});
    expect((await enviar(Buffer.from('dato de prueba'))).status).toBe(400);
    expect((await enviar(PNG)).body.portada).toMatch(/\.png$/);
    const r=await request(app).get('/api/articulos/'+a.id+'/portada').set(t('estudiante'));
    expect(r.headers['content-type']).toMatch(/^image\/png/);
    expect(r.headers['x-content-type-options']).toBe('nosniff');
  });

});
