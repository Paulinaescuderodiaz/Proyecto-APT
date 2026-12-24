const { aFecha } = require("../lib/fecha");
const prisma = require("../lib/prisma");
const { AVISO_VALIDACION_VETERINARIA } = require("../lib/avisos");

// S6: normaliza y valida el número de microchip.
// Acepta espacios y guiones (ej: "985 112 345 678 901") y los quita. Debe tener 15 dígitos (norma ISO 11784/11785).
// Devuelve { valor } con el número limpio, o { error } con el mensaje.
function normalizarMicrochip(texto) {
  if (typeof texto !== "string") return { error: "El microchip debe ser texto" };
  const limpio = texto.replace(/[\s-]/g, "");
  if (!/^\d{15}$/.test(limpio)) {
    return { error: "El microchip debe tener 15 dígitos" };
  }
  return { valor: limpio };
}

// S6: valida la fecha de implantación del microchip (válida y no futura). Devuelve el error o null.
function errorFechaMicrochip(fecha) {
  const f = aFecha(fecha);
  if (!f) return "La fecha del microchip no es válida";
  if (f > new Date()) return "La fecha del microchip no puede ser futura";
  return null;
}

// S6: responde 409 si el número de microchip ya pertenece a OTRA mascota
async function microchipEnUso(microchip, mascotaId) {
  const otra = await prisma.mascota.findUnique({ where: { microchip } });
  return Boolean(otra && otra.id !== mascotaId);
}

function errorDatos({ nombre, especie, raza, foto, fechaNacimiento, sexo, microchip, fechaMicrochip }) {
  for (const campo of [nombre, especie]) {
    if (campo !== undefined && (typeof campo !== "string" || !campo.trim())) return "Nombre y especie deben ser textos no vacíos";
  }
  if ([raza, foto, microchip, fechaMicrochip, fechaNacimiento, sexo].some(v => v != null && typeof v !== "string")) {
    return "Los datos opcionales deben ser texto";
  }
  if (fechaNacimiento) {
    const fecha = aFecha(fechaNacimiento);
    if (!fecha) return "La fecha de nacimiento no es válida";
    if (fecha > new Date()) return "La fecha de nacimiento no puede ser futura";
  }
  if (sexo && !["macho", "hembra"].includes(sexo.toLowerCase())) return "El sexo debe ser macho o hembra";
  return null;
}

async function crearMascota(req, res) {
  try {
    const { nombre, especie, raza, fechaNacimiento, sexo, foto, microchip, fechaMicrochip } = req.body;
    const usuarioId = req.usuario.id;

    if (!nombre || !especie) {
      return res.status(400).json({ error: "Faltan datos: nombre y especie son obligatorios" });
    }

    const invalido = errorDatos(req.body);
    if (invalido) return res.status(400).json({ error: invalido });

    // S6: microchip y su fecha (ambos opcionales)
    let microchipLimpio = null;
    if (microchip) {
      const resultado = normalizarMicrochip(microchip);
      if (resultado.error) return res.status(400).json({ error: resultado.error });
      microchipLimpio = resultado.valor;
      if (await microchipEnUso(microchipLimpio, null)) {
        return res.status(409).json({ error: "Ese número de microchip ya está registrado" });
      }
    }
    if (fechaMicrochip) {
      if (!microchipLimpio) {
        return res.status(400).json({ error: "Indica el número del microchip para registrar su fecha" });
      }
      const errorFecha = errorFechaMicrochip(fechaMicrochip);
      if (errorFecha) return res.status(400).json({ error: errorFecha });
    }

    const mascota = await prisma.mascota.create({
      data: {
        nombre,
        especie,
        raza: raza || null,
        fechaNacimiento: fechaNacimiento ? new Date(fechaNacimiento) : null,
        sexo: sexo?.toLowerCase() || null,
        foto: foto || null,
        microchip: microchipLimpio,
        fechaMicrochip: fechaMicrochip ? new Date(fechaMicrochip) : null,
        usuarioId,
      },
    });

    res.status(201).json(mascota);
  } catch (error) {
    if (error.code === "P2002") return res.status(409).json({ error: "Ese número de microchip ya está registrado" });
    console.error(error);
    res.status(500).json({ error: "Error al registrar la mascota" });
  }
}

async function listarMascotas(req, res) {
  try {
    const usuarioId = req.usuario.id;

    const mascotas = await prisma.mascota.findMany({
      where: { usuarioId },
      orderBy: { createdAt: "asc" },
      include: { donante: true }, // trae el registro de donante (o null si no es donante)
    });

    // S4-HU13 (escenario 3): si la mascota es donante, su ficha muestra el aviso de validación veterinaria
    const resultado = mascotas.map((m) =>
      m.donante ? { ...m, aviso: AVISO_VALIDACION_VETERINARIA } : m
    );

    res.json(resultado);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Error al obtener las mascotas" });
  }
}

async function actualizarMascota(req, res) {
  try {
    const usuarioId = req.usuario.id;
    const mascotaId = Number(req.params.id);
    const { nombre, especie, raza, foto, fechaNacimiento, sexo, microchip, fechaMicrochip } = req.body;

    const existente = await prisma.mascota.findUnique({ where: { id: mascotaId } });
    if (!existente || existente.usuarioId !== usuarioId) {
      return res.status(404).json({ error: "Mascota no encontrada" });
    }

    const invalido = errorDatos(req.body);
    if (invalido) return res.status(400).json({ error: invalido });

    // S6: microchip. undefined = no cambiar; "" o null = quitar el microchip (y su fecha)
    let nuevoMicrochip = existente.microchip;
    let nuevaFechaMicrochip = existente.fechaMicrochip;
    if (microchip !== undefined) {
      if (microchip) {
        const resultado = normalizarMicrochip(microchip);
        if (resultado.error) return res.status(400).json({ error: resultado.error });
        if (await microchipEnUso(resultado.valor, mascotaId)) {
          return res.status(409).json({ error: "Ese número de microchip ya está registrado" });
        }
        nuevoMicrochip = resultado.valor;
      } else {
        nuevoMicrochip = null;
        nuevaFechaMicrochip = null;
      }
    }
    if (fechaMicrochip !== undefined && nuevoMicrochip) {
      if (fechaMicrochip) {
        const errorFecha = errorFechaMicrochip(fechaMicrochip);
        if (errorFecha) return res.status(400).json({ error: errorFecha });
        nuevaFechaMicrochip = new Date(fechaMicrochip);
      } else {
        nuevaFechaMicrochip = null;
      }
    } else if (fechaMicrochip && !nuevoMicrochip) {
      return res.status(400).json({ error: "Indica el número del microchip para registrar su fecha" });
    }

    const mascota = await prisma.mascota.update({
      where: { id: mascotaId },
      data: {
        nombre: nombre ?? existente.nombre,
        especie: especie ?? existente.especie,
        raza: raza ?? existente.raza,
        foto: foto ?? existente.foto,
        // undefined = no cambiar; "" o null = borrar el dato
        fechaNacimiento: fechaNacimiento === undefined ? existente.fechaNacimiento : (fechaNacimiento ? new Date(fechaNacimiento) : null),
        sexo: sexo === undefined ? existente.sexo : (sexo ? String(sexo).toLowerCase() : null),
        microchip: nuevoMicrochip,
        fechaMicrochip: nuevaFechaMicrochip,
      },
    });

    res.json(mascota);
  } catch (error) {
    if (error.code === "P2002") return res.status(409).json({ error: "Ese número de microchip ya está registrado" });
    console.error(error);
    res.status(500).json({ error: "Error al actualizar la mascota" });
  }
}

module.exports = { crearMascota, listarMascotas, actualizarMascota };
