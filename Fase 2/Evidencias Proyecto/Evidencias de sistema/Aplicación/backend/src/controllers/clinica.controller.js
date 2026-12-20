const prisma = require("../lib/prisma");

// Valida un texto (opcional salvo que "obligatorio" sea true). Devuelve el error o null.
function errorTexto(valor, max, nombre, obligatorio = false) {
  // Un texto en blanco (solo espacios) cuenta como vacío
  if (valor == null || (typeof valor === "string" && valor.trim() === "")) {
    return obligatorio ? `${nombre} es obligatorio` : null;
  }
  if (typeof valor !== "string" || valor.length > max) {
    return `${nombre} debe ser texto de hasta ${max} caracteres`;
  }
  return null;
}

// Listar las clínicas activas del catálogo (cualquier usuario con sesión).
// Filtros opcionales: ?comuna=Valparaíso  ?q=texto (busca en el nombre)
async function listarClinicas(req, res) {
  try {
    const { comuna, q } = req.query;
    const where = { activa: true };
    if (typeof comuna === "string" && comuna.trim()) {
      where.comuna = { equals: comuna.trim(), mode: "insensitive" };
    }
    if (typeof q === "string" && q.trim()) {
      where.nombre = { contains: q.trim(), mode: "insensitive" };
    }
    const clinicas = await prisma.clinica.findMany({ where, orderBy: { nombre: "asc" } });
    res.json(clinicas);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Error al obtener las clínicas" });
  }
}

async function obtenerClinica(req, res) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ error: "Id de clínica inválido" });
    }
    const clinica = await prisma.clinica.findUnique({ where: { id } });
    if (!clinica || !clinica.activa) {
      return res.status(404).json({ error: "Clínica no encontrada" });
    }
    res.json(clinica);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Error al obtener la clínica" });
  }
}

// Agregar una clínica al catálogo (solo docentes)
async function crearClinica(req, res) {
  try {
    const { nombre, direccion, comuna, telefono } = req.body;
    const error =
      errorTexto(nombre, 100, "El nombre", true) ||
      errorTexto(direccion, 200, "La dirección") ||
      errorTexto(comuna, 60, "La comuna") ||
      errorTexto(telefono, 30, "El teléfono");
    if (error) return res.status(400).json({ error });

    const clinica = await prisma.clinica.create({
      data: {
        nombre: nombre.trim(),
        direccion: direccion?.trim() || null,
        comuna: comuna?.trim() || null,
        telefono: telefono?.trim() || null,
      },
    });
    res.status(201).json(clinica);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Error al crear la clínica" });
  }
}

// Editar una clínica o darla de baja con activa: false (solo docentes)
async function actualizarClinica(req, res) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ error: "Id de clínica inválido" });
    }
    const { nombre, direccion, comuna, telefono, activa } = req.body;
    const existente = await prisma.clinica.findUnique({ where: { id } });
    if (!existente) {
      return res.status(404).json({ error: "Clínica no encontrada" });
    }
    if (nombre !== undefined && (typeof nombre !== "string" || !nombre.trim())) {
      return res.status(400).json({ error: "El nombre no puede quedar vacío" });
    }
    const error =
      errorTexto(nombre, 100, "El nombre") ||
      errorTexto(direccion, 200, "La dirección") ||
      errorTexto(comuna, 60, "La comuna") ||
      errorTexto(telefono, 30, "El teléfono");
    if (error) return res.status(400).json({ error });
    if (activa !== undefined && typeof activa !== "boolean") {
      return res.status(400).json({ error: "El campo activa debe ser verdadero o falso" });
    }
    // Texto opcional: undefined = no cambiar; "" o null = borrar
    const texto = (nuevo, actual) => (nuevo === undefined ? actual : (nuevo?.trim() || null));

    const clinica = await prisma.clinica.update({
      where: { id },
      data: {
        nombre: nombre?.trim() ?? existente.nombre,
        direccion: texto(direccion, existente.direccion),
        comuna: texto(comuna, existente.comuna),
        telefono: texto(telefono, existente.telefono),
        activa: activa ?? existente.activa,
      },
    });
    res.json(clinica);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Error al actualizar la clínica" });
  }
}

module.exports = { listarClinicas, obtenerClinica, crearClinica, actualizarClinica };
