const multer = require("multer");
const { randomUUID } = require("crypto");
const fs = require("fs");
const path = require("path");
const prisma = require("../lib/prisma");
const { AVISO_CONTENIDO_EDUCATIVO } = require("../lib/avisos");

// Sección educativa (Sprint 6). No es un foro: los tutores solo leen. Un estudiante escribe, un docente
// revisa, y solo entonces el artículo se publica.
//   borrador -> (autor lo envía) -> en_revision -> (docente aprueba) -> publicado
//                                               -> (docente rechaza) -> rechazado -> (autor corrige y reenvía) -> en_revision
const CATEGORIAS = ["vacunas", "nutricion", "desparasitacion", "higiene", "comportamiento", "primeros_auxilios", "tenencia_responsable", "otro"];
const ESPECIES = ["todas", "perro", "gato", "otra"];

// Largos permitidos de cada campo
const LIMITES = { titulo: [5, 150], resumen: [10, 300], contenido: [50, 10000] };
const MOTIVO = [10, 500];

// Qué se muestra de un artículo en los listados (sin el texto completo, que pesa mucho)
const SELECT_LISTADO = {
  id: true, titulo: true, resumen: true, categoria: true, especie: true, portada: true,
  estado: true, publicadoAt: true, createdAt: true, updatedAt: true,
  autor: { select: { id: true, nombre: true } },
};

// ---------------- Imagen de portada ----------------
const EXTENSION = new Map([["image/jpeg", ".jpg"], ["image/png", ".png"], ["image/webp", ".webp"]]);

// El nombre original nunca determina el tipo servido al navegador.
async function formatoPortada(ruta) {
  const archivo = await fs.promises.open(ruta, "r");
  try {
    const bytes = Buffer.alloc(12);
    const { bytesRead } = await archivo.read(bytes, 0, bytes.length, 0);
    if (bytesRead < bytes.length) return null;
    if (bytes.toString("hex", 0, 8) === "89504e470d0a1a0a") return "image/png";
    if (bytes.toString("hex", 0, 3) === "ffd8ff") return "image/jpeg";
    if (bytes.toString("latin1", 0, 4) === "RIFF" && bytes.toString("latin1", 8, 12) === "WEBP") return "image/webp";
    return null;
  } finally {
    await archivo.close();
  }
}

// La versión leída y el estado deben seguir vigentes al escribir.
function version(articulo) {
  const { id, estado, updatedAt, autorId } = articulo;
  return { id, estado, updatedAt, autorId };
}

function conflicto(res) {
  return res.status(409).json({ error: "El artículo cambió. Recarga la lista antes de continuar." });
}
const TAMANO_MAXIMO = 2 * 1024 * 1024; // 2 MB
const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => {
      fs.mkdirSync("uploads", { recursive: true });
      cb(null, "uploads/");
    },
    filename: (req, file, cb) => cb(null, `portada-${randomUUID()}${EXTENSION.get(file.mimetype)}`),
  }),
  limits: { fileSize: TAMANO_MAXIMO },
  fileFilter: (req, file, cb) => (EXTENSION.has(file.mimetype) ? cb(null, true) : cb(new Error("FORMATO_NO_SOPORTADO"))),
}).single("portada");

// Borra un archivo de portada del disco, sin fallar si ya no existe
function borrarArchivo(nombre) {
  if (!nombre) return;
  fs.unlink(path.resolve("uploads", nombre), () => {});
}

// ---------------- Validaciones ----------------
// Valida un campo de texto con largo mínimo y máximo. Devuelve el error o null.
function errorLargo(valor, [min, max], nombre) {
  if (typeof valor !== "string" || valor.trim().length < min || valor.length > max) {
    return `${nombre} debe tener entre ${min} y ${max} caracteres`;
  }
  return null;
}

function errorDatos({ titulo, resumen, contenido, categoria, especie }, parcial) {
  // En una edición parcial solo se validan los campos que vienen
  const quiere = (v) => !parcial || v !== undefined;
  if (quiere(titulo) && errorLargo(titulo, LIMITES.titulo, "El título")) return errorLargo(titulo, LIMITES.titulo, "El título");
  if (quiere(resumen) && errorLargo(resumen, LIMITES.resumen, "El resumen")) return errorLargo(resumen, LIMITES.resumen, "El resumen");
  if (quiere(contenido) && errorLargo(contenido, LIMITES.contenido, "El contenido")) return errorLargo(contenido, LIMITES.contenido, "El contenido");
  if (quiere(categoria) && !CATEGORIAS.includes(categoria)) return `La categoría debe ser una de: ${CATEGORIAS.join(", ")}`;
  if (especie !== undefined && !ESPECIES.includes(especie)) return `La especie debe ser una de: ${ESPECIES.join(", ")}`;
  return null;
}

function idValido(valor) {
  const id = Number(valor);
  return Number.isInteger(id) && id > 0 ? id : null;
}

// ---------------- Lectura (todos los usuarios con sesión) ----------------

// Listado de artículos PUBLICADOS. Filtros: ?categoria= ?especie= ?q= (busca en título y resumen)
// Paginación: ?pagina=1&limite=10 (máximo 50)
async function listarPublicados(req, res) {
  try {
    const { categoria, especie, q } = req.query;
    const pagina = req.query.pagina === undefined ? 1 : idValido(req.query.pagina);
    const limite = req.query.limite === undefined ? 10 : idValido(req.query.limite);
    if (!pagina || !limite || limite > 50) {
      return res.status(400).json({ error: "pagina debe ser un entero positivo y limite un entero entre 1 y 50" });
    }
    if (categoria !== undefined && !CATEGORIAS.includes(categoria)) {
      return res.status(400).json({ error: `La categoría debe ser una de: ${CATEGORIAS.join(", ")}` });
    }
    if (especie !== undefined && !ESPECIES.includes(especie)) {
      return res.status(400).json({ error: `La especie debe ser una de: ${ESPECIES.join(", ")}` });
    }

    const where = { estado: "publicado" };
    if (categoria) where.categoria = categoria;
    // Un filtro por especie incluye también los artículos pensados para "todas"
    if (especie && especie !== "todas") where.especie = { in: [especie, "todas"] };
    if (typeof q === "string" && q.trim()) {
      where.OR = [
        { titulo: { contains: q.trim(), mode: "insensitive" } },
        { resumen: { contains: q.trim(), mode: "insensitive" } },
      ];
    }

    const [total, articulos] = await Promise.all([
      prisma.articulo.count({ where }),
      prisma.articulo.findMany({
        where,
        select: SELECT_LISTADO,
        orderBy: { publicadoAt: "desc" },
        skip: (pagina - 1) * limite,
        take: limite,
      }),
    ]);

    res.json({ aviso: AVISO_CONTENIDO_EDUCATIVO, total, pagina, limite, articulos });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Error al obtener los artículos" });
  }
}

// Detalle de un artículo. Los publicados los ve cualquiera; los demás solo su autor o un docente.
// Si no corresponde, responde 404 (no se revela que existe).
async function obtenerArticulo(req, res) {
  try {
    const id = idValido(req.params.id);
    if (!id) return res.status(400).json({ error: "Id de artículo inválido" });

    const articulo = await prisma.articulo.findUnique({
      where: { id },
      include: { autor: { select: { id: true, nombre: true } }, revisor: { select: { id: true, nombre: true } } },
    });
    if (!articulo) return res.status(404).json({ error: "Artículo no encontrado" });

    if (articulo.estado !== "publicado") {
      const usuario = await prisma.usuario.findUnique({ where: { id: req.usuario.id }, select: { rol: true } });
      const esAutor = articulo.autorId === req.usuario.id;
      if (!esAutor && usuario?.rol !== "docente") {
        return res.status(404).json({ error: "Artículo no encontrado" });
      }
    }

    const { autorId, revisorId, ...resto } = articulo;
    res.json({ ...resto, aviso: AVISO_CONTENIDO_EDUCATIVO });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Error al obtener el artículo" });
  }
}

// Imagen de portada de un artículo (mismas reglas de visibilidad que el detalle)
async function obtenerPortada(req, res) {
  try {
    const id = idValido(req.params.id);
    if (!id) return res.status(400).json({ error: "Id de artículo inválido" });

    const articulo = await prisma.articulo.findUnique({ where: { id } });
    if (!articulo || !articulo.portada) return res.status(404).json({ error: "Portada no encontrada" });

    if (articulo.estado !== "publicado") {
      const usuario = await prisma.usuario.findUnique({ where: { id: req.usuario.id }, select: { rol: true } });
      if (articulo.autorId !== req.usuario.id && usuario?.rol !== "docente") {
        return res.status(404).json({ error: "Portada no encontrada" });
      }
    }

    const ruta = path.resolve("uploads", articulo.portada);
    if (!fs.existsSync(ruta)) return res.status(404).json({ error: "Portada no encontrada" });
    const formato = await formatoPortada(ruta);
    if (!formato) return res.status(404).json({ error: "Portada no disponible" });
    res.type(formato).set("Content-Security-Policy", "default-src 'none'; sandbox");
    res.sendFile(ruta);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Error al obtener la portada" });
  }
}

// ---------------- Autor (estudiante o docente) ----------------

async function crearArticulo(req, res) {
  try {
    const { titulo, resumen, contenido, categoria, especie } = req.body;
    const error = errorDatos({ titulo, resumen, contenido, categoria, especie }, false);
    if (error) return res.status(400).json({ error });

    const articulo = await prisma.articulo.create({
      data: {
        autorId: req.usuario.id,
        titulo: titulo.trim(),
        resumen: resumen.trim(),
        contenido: contenido.trim(),
        categoria,
        especie: especie ?? "todas",
      },
    });
    res.status(201).json(articulo);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Error al crear el artículo" });
  }
}

// Mis artículos, en cualquier estado
async function listarMios(req, res) {
  try {
    const articulos = await prisma.articulo.findMany({
      where: { autorId: req.usuario.id },
      select: { ...SELECT_LISTADO, motivoRechazo: true },
      orderBy: { updatedAt: "desc" },
    });
    res.json(articulos);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Error al obtener tus artículos" });
  }
}

// Busca un artículo PROPIO que todavía se pueda modificar (borrador o rechazado).
// Devuelve { articulo } o { codigo, error } para responder.
async function articuloEditable(id, usuarioId) {
  const articulo = await prisma.articulo.findUnique({ where: { id } });
  if (!articulo || articulo.autorId !== usuarioId) return { codigo: 404, error: "Artículo no encontrado" };
  if (!["borrador", "rechazado"].includes(articulo.estado)) {
    return { codigo: 409, error: "Solo se puede modificar un artículo en borrador o rechazado" };
  }
  return { articulo };
}

async function actualizarArticulo(req, res) {
  try {
    const id = idValido(req.params.id);
    if (!id) return res.status(400).json({ error: "Id de artículo inválido" });

    const { articulo, codigo, error } = await articuloEditable(id, req.usuario.id);
    if (error) return res.status(codigo).json({ error });

    const { titulo, resumen, contenido, categoria, especie } = req.body;
    const errorCampos = errorDatos({ titulo, resumen, contenido, categoria, especie }, true);
    if (errorCampos) return res.status(400).json({ error: errorCampos });

    const actualizado = await prisma.articulo.update({
      where: version(articulo),
      data: {
        titulo: titulo?.trim() ?? articulo.titulo,
        resumen: resumen?.trim() ?? articulo.resumen,
        contenido: contenido?.trim() ?? articulo.contenido,
        categoria: categoria ?? articulo.categoria,
        especie: especie ?? articulo.especie,
      },
    });
    res.json(actualizado);
  } catch (error) {
    if (error.code === "P2025") return conflicto(res);
    console.error(error);
    res.status(500).json({ error: "Error al actualizar el artículo" });
  }
}

// Subir o reemplazar la imagen de portada (campo "portada" en un formulario multipart)
function subirPortada(req, res) {
  upload(req, res, async (errorSubida) => {
    if (errorSubida) {
      if (errorSubida.code === "LIMIT_FILE_SIZE") return res.status(400).json({ error: "La imagen supera el tamaño máximo de 2 MB" });
      if (errorSubida.message === "FORMATO_NO_SOPORTADO") return res.status(400).json({ error: "La portada debe ser una imagen JPG, PNG o WEBP" });
      console.error(errorSubida);
      return res.status(500).json({ error: "Error al subir la imagen" });
    }

    let guardado = false;
    try {
      const id = idValido(req.params.id);
      if (!id) return res.status(400).json({ error: "Id de artículo inválido" });
      if (!req.file) return res.status(400).json({ error: "No se recibió ninguna imagen" });

      const { articulo, codigo, error } = await articuloEditable(id, req.usuario.id);
      if (error) return res.status(codigo).json({ error });

      if (await formatoPortada(req.file.path) !== req.file.mimetype) {
        return res.status(400).json({ error: "El contenido no coincide con el tipo de imagen" });
      }
      const actualizado = await prisma.articulo.update({ where: version(articulo), data: { portada: req.file.filename } });
      guardado = true;
      borrarArchivo(articulo.portada); // la portada anterior ya no se usa
      res.json(actualizado);
    } catch (error) {
      if (error.code === "P2025") return conflicto(res);
      console.error(error);
      res.status(500).json({ error: "Error al guardar la portada" });
    } finally {
      if (!guardado && req.file) borrarArchivo(req.file.filename); // no dejar archivos huérfanos
    }
  });
}

// El autor envía su artículo a revisión
async function enviarARevision(req, res) {
  try {
    const id = idValido(req.params.id);
    if (!id) return res.status(400).json({ error: "Id de artículo inválido" });

    const { articulo, codigo, error } = await articuloEditable(id, req.usuario.id);
    if (error) return res.status(codigo).json({ error });

    const actualizado = await prisma.articulo.update({
      where: version(articulo),
      data: { estado: "en_revision", motivoRechazo: null },
    });
    res.json(actualizado);
  } catch (error) {
    if (error.code === "P2025") return conflicto(res);
    console.error(error);
    res.status(500).json({ error: "Error al enviar el artículo a revisión" });
  }
}

// ---------------- Docente ----------------

// Artículos esperando revisión, del más antiguo al más reciente
async function listarEnRevision(req, res) {
  try {
    const articulos = await prisma.articulo.findMany({
      where: { estado: "en_revision" },
      select: SELECT_LISTADO,
      orderBy: { updatedAt: "asc" },
    });
    res.json(articulos);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Error al obtener los artículos en revisión" });
  }
}

// Busca un artículo que esté en revisión y que el docente pueda revisar (no el suyo).
async function articuloRevisable(id, docenteId) {
  const articulo = await prisma.articulo.findUnique({ where: { id } });
  if (!articulo) return { codigo: 404, error: "Artículo no encontrado" };
  if (articulo.estado !== "en_revision") return { codigo: 409, error: "El artículo no está en revisión" };
  // Quien escribe no puede aprobar su propio artículo: la revisión la hace otro docente
  if (articulo.autorId === docenteId) return { codigo: 403, error: "No puedes revisar tu propio artículo" };
  return { articulo };
}

async function aprobarArticulo(req, res) {
  try {
    const id = idValido(req.params.id);
    if (!id) return res.status(400).json({ error: "Id de artículo inválido" });

    const { articulo, codigo, error } = await articuloRevisable(id, req.usuario.id);
    if (error) return res.status(codigo).json({ error });

    const [publicado] = await prisma.$transaction([
      prisma.articulo.update({
        where: version(articulo),
        data: { estado: "publicado", revisorId: req.usuario.id, publicadoAt: new Date(), motivoRechazo: null },
      }),
      prisma.notificacion.create({
        data: { usuarioId: articulo.autorId, tipo: "articulo_revisado", mensaje: `Tu artículo "${articulo.titulo}" fue aprobado y ya está publicado.` },
      }),
    ]);
    res.json(publicado);
  } catch (error) {
    if (error.code === "P2025") return conflicto(res);
    console.error(error);
    res.status(500).json({ error: "Error al aprobar el artículo" });
  }
}

async function rechazarArticulo(req, res) {
  try {
    const id = idValido(req.params.id);
    if (!id) return res.status(400).json({ error: "Id de artículo inválido" });

    const motivo = req.body.motivo;
    if (errorLargo(motivo, MOTIVO, "El motivo")) {
      return res.status(400).json({ error: errorLargo(motivo, MOTIVO, "El motivo") });
    }

    const { articulo, codigo, error } = await articuloRevisable(id, req.usuario.id);
    if (error) return res.status(codigo).json({ error });

    const [rechazado] = await prisma.$transaction([
      prisma.articulo.update({
        where: version(articulo),
        data: { estado: "rechazado", revisorId: req.usuario.id, motivoRechazo: motivo.trim() },
      }),
      prisma.notificacion.create({
        data: { usuarioId: articulo.autorId, tipo: "articulo_revisado", mensaje: `Tu artículo "${articulo.titulo}" necesita cambios: ${motivo.trim()}` },
      }),
    ]);
    res.json(rechazado);
  } catch (error) {
    if (error.code === "P2025") return conflicto(res);
    console.error(error);
    res.status(500).json({ error: "Error al rechazar el artículo" });
  }
}

module.exports = {
  listarPublicados, obtenerArticulo, obtenerPortada,
  crearArticulo, listarMios, actualizarArticulo, subirPortada, enviarARevision,
  listarEnRevision, aprobarArticulo, rechazarArticulo,
};
