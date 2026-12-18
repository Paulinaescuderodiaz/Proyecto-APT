const prisma = require("../lib/prisma");

// Tipos permitidos: "procedimiento" (ej: limpieza dental) o "cirugia" (ej: esterilización)
const TIPOS = ["procedimiento", "cirugia"];

// Confirma que la mascota sea del usuario logueado (igual que en vacunas y registros médicos)
async function verificarMascotaDelUsuario(mascotaId, usuarioId) {
  const mascota = await prisma.mascota.findUnique({ where: { id: mascotaId } });
  return mascota && mascota.usuarioId === usuarioId ? mascota : null;
}

// Valida un texto opcional (texto y con largo máximo). Devuelve el error o null.
function errorTexto(valor, max, nombre) {
  if (valor == null) return null;
  if (typeof valor !== "string" || valor.length > max) {
    return `${nombre} debe ser texto de hasta ${max} caracteres`;
  }
  return null;
}

// Convierte un texto de fecha en Date; devuelve null si no es válida
function aFecha(valor) {
  if (typeof valor !== "string" && !(valor instanceof Date)) return null;
  const fecha = new Date(valor);
  return Number.isNaN(fecha.getTime()) ? null : fecha;
}

// Valida los campos de texto opcionales del detalle del procedimiento
function errorDetalle({ nombre, veterinario, clinica, detalle, anestesia, recomendaciones }) {
  return (
    errorTexto(nombre, 150, "El nombre") ||
    errorTexto(veterinario, 100, "El veterinario") ||
    errorTexto(clinica, 100, "La clínica") ||
    errorTexto(detalle, 2000, "El detalle") ||
    errorTexto(anestesia, 100, "La anestesia") ||
    errorTexto(recomendaciones, 1000, "Las recomendaciones")
  );
}

// Registrar un procedimiento o cirugía con su detalle y recomendaciones
async function crearProcedimiento(req, res) {
  try {
    const usuarioId = req.usuario.id;
    const { mascotaId, tipo, nombre, fecha, veterinario, clinica, detalle, anestesia, recomendaciones, fechaControl } = req.body;

    if (!mascotaId || !tipo || !nombre || !fecha) {
      return res.status(400).json({
        error: "Faltan datos: mascota, tipo, nombre y fecha son obligatorios",
      });
    }
    if (!TIPOS.includes(tipo)) {
      return res.status(400).json({ error: 'El tipo debe ser "procedimiento" o "cirugia"' });
    }
    if (!Number.isInteger(Number(mascotaId))) {
      return res.status(400).json({ error: "Id de mascota inválido" });
    }

    const mascota = await verificarMascotaDelUsuario(Number(mascotaId), usuarioId);
    if (!mascota) {
      return res.status(404).json({ error: "Mascota no encontrada" });
    }

    const errorTextos = errorDetalle({ nombre, veterinario, clinica, detalle, anestesia, recomendaciones });
    if (errorTextos) {
      return res.status(400).json({ error: errorTextos });
    }

    const fechaDate = aFecha(fecha);
    if (!fechaDate) {
      return res.status(400).json({ error: "La fecha no es válida" });
    }

    let fechaControlDate = null;
    if (fechaControl) {
      fechaControlDate = aFecha(fechaControl);
      if (!fechaControlDate) {
        return res.status(400).json({ error: "La fecha de control no es válida" });
      }
      // El control es posterior al procedimiento
      if (fechaControlDate <= fechaDate) {
        return res.status(400).json({ error: "La fecha de control debe ser posterior a la fecha del procedimiento" });
      }
    }

    const procedimiento = await prisma.procedimiento.create({
      data: {
        tipo,
        nombre: nombre.trim(),
        fecha: fechaDate,
        veterinario: veterinario?.trim() || null,
        clinica: clinica?.trim() || null,
        detalle: detalle?.trim() || null,
        anestesia: anestesia?.trim() || null,
        recomendaciones: recomendaciones?.trim() || null,
        fechaControl: fechaControlDate,
        mascotaId: Number(mascotaId),
      },
    });

    res.status(201).json(procedimiento);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Error al registrar el procedimiento" });
  }
}

// Listar los procedimientos de una mascota, del más reciente al más antiguo.
// Se puede filtrar con ?tipo=cirugia o ?tipo=procedimiento
async function listarProcedimientos(req, res) {
  try {
    const usuarioId = req.usuario.id;
    const mascotaId = Number(req.params.mascotaId);
    if (!Number.isInteger(mascotaId)) {
      return res.status(400).json({ error: "Id de mascota inválido" });
    }

    const { tipo } = req.query;
    if (tipo !== undefined && !TIPOS.includes(tipo)) {
      return res.status(400).json({ error: 'El tipo debe ser "procedimiento" o "cirugia"' });
    }

    const mascota = await verificarMascotaDelUsuario(mascotaId, usuarioId);
    if (!mascota) {
      return res.status(404).json({ error: "Mascota no encontrada" });
    }

    const procedimientos = await prisma.procedimiento.findMany({
      where: { mascotaId, ...(tipo ? { tipo } : {}) },
      orderBy: { fecha: "desc" },
    });

    res.json(procedimientos);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Error al obtener los procedimientos" });
  }
}

// Detalle de UN procedimiento. Si no existe o es de otra persona, 404 (no se revela que existe)
async function obtenerProcedimiento(req, res) {
  try {
    const usuarioId = req.usuario.id;
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ error: "Id de procedimiento inválido" });
    }

    const procedimiento = await prisma.procedimiento.findUnique({
      where: { id },
      include: { mascota: true }, // solo para comprobar de quién es
    });
    if (!procedimiento || procedimiento.mascota.usuarioId !== usuarioId) {
      return res.status(404).json({ error: "Procedimiento no encontrado" });
    }

    const { mascota, ...detalle } = procedimiento; // la mascota era solo para validar
    res.json(detalle);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Error al obtener el procedimiento" });
  }
}

// Editar un procedimiento (por ejemplo, agregar recomendaciones o fecha de control)
async function actualizarProcedimiento(req, res) {
  try {
    const usuarioId = req.usuario.id;
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ error: "Id de procedimiento inválido" });
    }
    const { tipo, nombre, fecha, veterinario, clinica, detalle, anestesia, recomendaciones, fechaControl } = req.body;

    const existente = await prisma.procedimiento.findUnique({
      where: { id },
      include: { mascota: true },
    });
    if (!existente || existente.mascota.usuarioId !== usuarioId) {
      return res.status(404).json({ error: "Procedimiento no encontrado" });
    }

    if (tipo !== undefined && !TIPOS.includes(tipo)) {
      return res.status(400).json({ error: 'El tipo debe ser "procedimiento" o "cirugia"' });
    }
    if (nombre !== undefined && (typeof nombre !== "string" || !nombre.trim())) {
      return res.status(400).json({ error: "El nombre no puede quedar vacío" });
    }
    const errorTextos = errorDetalle({ nombre, veterinario, clinica, detalle, anestesia, recomendaciones });
    if (errorTextos) {
      return res.status(400).json({ error: errorTextos });
    }

    let nuevaFecha = existente.fecha;
    if (fecha) {
      nuevaFecha = aFecha(fecha);
      if (!nuevaFecha) {
        return res.status(400).json({ error: "La fecha no es válida" });
      }
    }

    // undefined = no cambiar; "" o null = quitar la fecha de control
    let nuevaFechaControl = existente.fechaControl;
    if (fechaControl !== undefined) {
      nuevaFechaControl = fechaControl ? aFecha(fechaControl) : null;
      if (fechaControl && !nuevaFechaControl) {
        return res.status(400).json({ error: "La fecha de control no es válida" });
      }
    }
    if (nuevaFechaControl && nuevaFechaControl <= nuevaFecha) {
      return res.status(400).json({ error: "La fecha de control debe ser posterior a la fecha del procedimiento" });
    }

    // Para los textos opcionales: undefined = no cambiar; "" o null = borrar
    const texto = (nuevo, actual) => (nuevo === undefined ? actual : (nuevo?.trim() || null));

    const procedimiento = await prisma.procedimiento.update({
      where: { id },
      data: {
        tipo: tipo ?? existente.tipo,
        nombre: nombre?.trim() ?? existente.nombre,
        fecha: nuevaFecha,
        veterinario: texto(veterinario, existente.veterinario),
        clinica: texto(clinica, existente.clinica),
        detalle: texto(detalle, existente.detalle),
        anestesia: texto(anestesia, existente.anestesia),
        recomendaciones: texto(recomendaciones, existente.recomendaciones),
        fechaControl: nuevaFechaControl,
      },
    });

    res.json(procedimiento);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Error al actualizar el procedimiento" });
  }
}

module.exports = { crearProcedimiento, listarProcedimientos, obtenerProcedimiento, actualizarProcedimiento };
