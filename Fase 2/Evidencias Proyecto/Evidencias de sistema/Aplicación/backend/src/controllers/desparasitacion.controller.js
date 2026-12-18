const prisma = require("../lib/prisma");

// Tipos de desparasitación permitidos:
// "interna" = parásitos intestinales; "externa" = pulgas y garrapatas
const TIPOS = ["interna", "externa"];

// Días de una semana, usados para decidir cuándo una dosis está "próxima"
const DIAS_AVISO_PROXIMA = 7;
const MS_DIA = 24 * 60 * 60 * 1000;

// Misma idea que en vacuna.controller.js: confirma que la mascota sea del usuario logueado
async function verificarMascotaDelUsuario(mascotaId, usuarioId) {
  const mascota = await prisma.mascota.findUnique({ where: { id: mascotaId } });
  return mascota && mascota.usuarioId === usuarioId ? mascota : null;
}

// Valida un texto opcional (debe ser texto y no pasar de cierto largo).
// Devuelve el mensaje de error, o null si está bien.
function errorTexto(valor, max, nombre) {
  if (valor == null) return null;
  if (typeof valor !== "string" || valor.length > max) {
    return `${nombre} debe ser texto de hasta ${max} caracteres`;
  }
  return null;
}

// Convierte un texto de fecha en Date; devuelve null si no es una fecha válida
function aFecha(valor) {
  if (typeof valor !== "string" && !(valor instanceof Date)) return null;
  const fecha = new Date(valor);
  return Number.isNaN(fecha.getTime()) ? null : fecha;
}

// Valida el peso (opcional): número mayor que 0 y de hasta 200 kg
function errorPeso(pesoKg) {
  if (pesoKg == null) return null;
  if (typeof pesoKg !== "number" || !Number.isFinite(pesoKg) || pesoKg <= 0 || pesoKg > 200) {
    return "El peso debe ser un número mayor que 0 y de hasta 200 kg";
  }
  return null;
}

// ---------------------------------------------------------------------------
// Plan de desparasitación (lógica pura, sin base de datos, para poder probarla sola)
// ---------------------------------------------------------------------------

// Edad de la mascota en meses completos, o null si no se conoce la fecha de nacimiento
function edadEnMeses(fechaNacimiento, hoy) {
  if (!fechaNacimiento) return null;
  const nacimiento = new Date(fechaNacimiento);
  let meses = (hoy.getFullYear() - nacimiento.getFullYear()) * 12 + (hoy.getMonth() - nacimiento.getMonth());
  if (hoy.getDate() < nacimiento.getDate()) meses -= 1;
  return Math.max(meses, 0);
}

// Frecuencia sugerida (en días) entre dosis, según el tipo y la edad.
// Es una guía general y referencial: el esquema real lo define el veterinario según el producto.
//  - Interna: cada 15 días hasta los 3 meses, mensual hasta los 6 meses y cada 3 meses desde entonces.
//  - Externa: cada 30 días (depende del producto, que puede durar más).
function frecuenciaSugeridaDias(tipo, edadMeses) {
  if (tipo === "externa") return 30;
  if (edadMeses !== null && edadMeses < 3) return 15;
  if (edadMeses !== null && edadMeses < 6) return 30;
  return 90;
}

// Texto de recomendación general para cada tipo (referencial)
function recomendacionGeneral(tipo, edadMeses) {
  if (tipo === "interna") {
    return edadMeses !== null && edadMeses < 6
      ? "Los cachorros y gatitos se desparasitan con más frecuencia: cada 15 días hasta los 3 meses y mensualmente hasta los 6 meses. Luego, cada 3 meses."
      : "En adultos se recomienda desparasitar internamente cada 3 meses, o según lo indique el veterinario.";
  }
  return "La desparasitación externa suele repetirse cada mes, pero la duración depende del producto. Sigue las indicaciones del envase y del veterinario.";
}

// Calcula el estado del plan de UN tipo (interna o externa) a partir de las dosis registradas.
//  - ultimaAplicada: la dosis aplicada más reciente
//  - proximaFecha: la dosis programada más cercana; si no hay, la fecha indicada en la última
//    aplicación; y si tampoco, la última aplicación más la frecuencia sugerida
//  - estado: "sin_registro", "al_dia", "proxima" (faltan 7 días o menos) o "vencida"
function calcularPlanPorTipo(tipo, registros, edadMeses, hoy) {
  const delTipo = registros.filter((r) => r.tipo === tipo);
  const aplicadas = delTipo
    .filter((r) => r.aplicada)
    .sort((a, b) => b.fechaAplicacion - a.fechaAplicacion);
  const programadas = delTipo
    .filter((r) => !r.aplicada)
    .sort((a, b) => a.fechaAplicacion - b.fechaAplicacion);

  const frecuenciaDias = frecuenciaSugeridaDias(tipo, edadMeses);
  const ultima = aplicadas[0] || null;

  let proximaFecha = null;
  let origen = null;
  if (programadas.length > 0) {
    proximaFecha = programadas[0].fechaAplicacion;
    origen = "programada";
  } else if (ultima && ultima.fechaProximaDosis) {
    proximaFecha = ultima.fechaProximaDosis;
    origen = "indicada";
  } else if (ultima) {
    proximaFecha = new Date(ultima.fechaAplicacion.getTime() + frecuenciaDias * MS_DIA);
    origen = "sugerida";
  }

  let estado = "sin_registro";
  let diasParaProxima = null;
  if (proximaFecha) {
    diasParaProxima = Math.ceil((proximaFecha.getTime() - hoy.getTime()) / MS_DIA);
    if (diasParaProxima < 0) estado = "vencida";
    else if (diasParaProxima <= DIAS_AVISO_PROXIMA) estado = "proxima";
    else estado = "al_dia";
  }

  return {
    tipo,
    estado,
    ultimaAplicacion: ultima ? ultima.fechaAplicacion : null,
    ultimoProducto: ultima ? ultima.producto : null,
    proximaFecha,
    origenProxima: origen, // "programada", "indicada" o "sugerida"
    diasParaProxima,
    frecuenciaSugeridaDias: frecuenciaDias,
    dosisAplicadas: aplicadas.length,
    dosisProgramadas: programadas.length,
    recomendacion: recomendacionGeneral(tipo, edadMeses),
  };
}

// Arma el plan completo (interna + externa) de una mascota
function calcularPlan(mascota, registros, hoy = new Date()) {
  const edadMeses = edadEnMeses(mascota.fechaNacimiento, hoy);
  return {
    mascota: { id: mascota.id, nombre: mascota.nombre, especie: mascota.especie, edadMeses },
    interna: calcularPlanPorTipo("interna", registros, edadMeses, hoy),
    externa: calcularPlanPorTipo("externa", registros, edadMeses, hoy),
    referencial: true,
    aviso:
      "Las frecuencias son una guía general. Consulta con tu veterinario el esquema adecuado para tu mascota, según su edad, peso, especie y el producto que uses.",
  };
}

// ---------------------------------------------------------------------------
// Endpoints
// ---------------------------------------------------------------------------

// Registrar una desparasitación (dosis aplicada o programada)
async function crearDesparasitacion(req, res) {
  try {
    const usuarioId = req.usuario.id;
    const { mascotaId, tipo, producto, dosis, pesoKg, fechaAplicacion, fechaProximaDosis, aplicada, notas } = req.body;

    if (!mascotaId || !tipo || !producto || !fechaAplicacion) {
      return res.status(400).json({
        error: "Faltan datos: mascota, tipo, producto y fecha de aplicacion son obligatorios",
      });
    }
    if (!TIPOS.includes(tipo)) {
      return res.status(400).json({ error: 'El tipo debe ser "interna" o "externa"' });
    }
    if (!Number.isInteger(Number(mascotaId))) {
      return res.status(400).json({ error: "Id de mascota inválido" });
    }

    const mascota = await verificarMascotaDelUsuario(Number(mascotaId), usuarioId);
    if (!mascota) {
      return res.status(404).json({ error: "Mascota no encontrada" });
    }

    const errorCampos =
      errorTexto(producto, 100, "El producto") ||
      errorTexto(dosis, 100, "La dosis") ||
      errorTexto(notas, 500, "Las notas") ||
      errorPeso(pesoKg);
    if (errorCampos) {
      return res.status(400).json({ error: errorCampos });
    }
    if (aplicada != null && typeof aplicada !== "boolean") {
      return res.status(400).json({ error: "El campo aplicada debe ser verdadero o falso" });
    }

    const fechaAplicacionDate = aFecha(fechaAplicacion);
    if (!fechaAplicacionDate) {
      return res.status(400).json({ error: "La fecha de aplicación no es válida" });
    }

    let fechaProximaDosisDate = null;
    if (fechaProximaDosis) {
      fechaProximaDosisDate = aFecha(fechaProximaDosis);
      if (!fechaProximaDosisDate) {
        return res.status(400).json({ error: "La fecha de la próxima dosis no es válida" });
      }
      // Igual que en vacunas: la próxima dosis tiene que ser posterior a la aplicación
      if (fechaProximaDosisDate <= fechaAplicacionDate) {
        return res.status(400).json({
          error: "La fecha de la próxima dosis debe ser posterior a la fecha de aplicación",
        });
      }
    }

    const desparasitacion = await prisma.desparasitacion.create({
      data: {
        tipo,
        producto: producto.trim(),
        dosis: dosis?.trim() || null,
        pesoKg: pesoKg ?? null,
        fechaAplicacion: fechaAplicacionDate,
        fechaProximaDosis: fechaProximaDosisDate,
        aplicada: aplicada ?? false,
        notas: notas?.trim() || null,
        mascotaId: Number(mascotaId),
      },
    });

    res.status(201).json(desparasitacion);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Error al registrar la desparasitación" });
  }
}

// Listar todas las desparasitaciones de una mascota (de la más reciente a la más antigua).
// Se puede filtrar con ?tipo=interna o ?tipo=externa
async function listarDesparasitaciones(req, res) {
  try {
    const usuarioId = req.usuario.id;
    const mascotaId = Number(req.params.mascotaId);
    if (!Number.isInteger(mascotaId)) {
      return res.status(400).json({ error: "Id de mascota inválido" });
    }

    const { tipo } = req.query;
    if (tipo !== undefined && !TIPOS.includes(tipo)) {
      return res.status(400).json({ error: 'El tipo debe ser "interna" o "externa"' });
    }

    const mascota = await verificarMascotaDelUsuario(mascotaId, usuarioId);
    if (!mascota) {
      return res.status(404).json({ error: "Mascota no encontrada" });
    }

    const desparasitaciones = await prisma.desparasitacion.findMany({
      where: { mascotaId, ...(tipo ? { tipo } : {}) },
      orderBy: { fechaAplicacion: "desc" },
    });

    res.json(desparasitaciones);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Error al obtener las desparasitaciones" });
  }
}

// Plan de desparasitación de una mascota: estado y próxima fecha de la interna y la externa
async function obtenerPlan(req, res) {
  try {
    const usuarioId = req.usuario.id;
    const mascotaId = Number(req.params.mascotaId);
    if (!Number.isInteger(mascotaId)) {
      return res.status(400).json({ error: "Id de mascota inválido" });
    }

    const mascota = await verificarMascotaDelUsuario(mascotaId, usuarioId);
    if (!mascota) {
      return res.status(404).json({ error: "Mascota no encontrada" });
    }

    const registros = await prisma.desparasitacion.findMany({ where: { mascotaId } });
    res.json(calcularPlan(mascota, registros));
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Error al obtener el plan de desparasitación" });
  }
}

// Editar una desparasitación (por ejemplo, marcarla como aplicada). Usa update(), no create(),
// para no duplicar la dosis.
async function actualizarDesparasitacion(req, res) {
  try {
    const usuarioId = req.usuario.id;
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ error: "Id de desparasitación inválido" });
    }
    const { tipo, producto, dosis, pesoKg, fechaAplicacion, fechaProximaDosis, aplicada, notas } = req.body;

    const existente = await prisma.desparasitacion.findUnique({
      where: { id },
      include: { mascota: true }, // solo para comprobar de quién es
    });
    if (!existente || existente.mascota.usuarioId !== usuarioId) {
      return res.status(404).json({ error: "Desparasitación no encontrada" });
    }

    if (tipo !== undefined && !TIPOS.includes(tipo)) {
      return res.status(400).json({ error: 'El tipo debe ser "interna" o "externa"' });
    }
    if (producto !== undefined && (typeof producto !== "string" || !producto.trim())) {
      return res.status(400).json({ error: "El producto no puede quedar vacío" });
    }
    const errorCampos =
      errorTexto(producto, 100, "El producto") ||
      errorTexto(dosis, 100, "La dosis") ||
      errorTexto(notas, 500, "Las notas") ||
      errorPeso(pesoKg);
    if (errorCampos) {
      return res.status(400).json({ error: errorCampos });
    }
    if (aplicada != null && typeof aplicada !== "boolean") {
      return res.status(400).json({ error: "El campo aplicada debe ser verdadero o falso" });
    }

    let nuevaFechaAplicacion = existente.fechaAplicacion;
    if (fechaAplicacion) {
      nuevaFechaAplicacion = aFecha(fechaAplicacion);
      if (!nuevaFechaAplicacion) {
        return res.status(400).json({ error: "La fecha de aplicación no es válida" });
      }
    }

    // undefined = no cambiar; "" o null = quitar la fecha de próxima dosis
    let nuevaFechaProxima = existente.fechaProximaDosis;
    if (fechaProximaDosis !== undefined) {
      nuevaFechaProxima = fechaProximaDosis ? aFecha(fechaProximaDosis) : null;
      if (fechaProximaDosis && !nuevaFechaProxima) {
        return res.status(400).json({ error: "La fecha de la próxima dosis no es válida" });
      }
    }
    if (nuevaFechaProxima && nuevaFechaProxima <= nuevaFechaAplicacion) {
      return res.status(400).json({
        error: "La fecha de la próxima dosis debe ser posterior a la fecha de aplicación",
      });
    }

    const desparasitacion = await prisma.desparasitacion.update({
      where: { id },
      data: {
        tipo: tipo ?? existente.tipo,
        producto: producto?.trim() ?? existente.producto,
        dosis: dosis === undefined ? existente.dosis : (dosis?.trim() || null),
        pesoKg: pesoKg === undefined ? existente.pesoKg : pesoKg,
        fechaAplicacion: nuevaFechaAplicacion,
        fechaProximaDosis: nuevaFechaProxima,
        aplicada: aplicada ?? existente.aplicada,
        notas: notas === undefined ? existente.notas : (notas?.trim() || null),
      },
    });

    res.json(desparasitacion);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Error al actualizar la desparasitación" });
  }
}

module.exports = {
  crearDesparasitacion,
  listarDesparasitaciones,
  obtenerPlan,
  actualizarDesparasitacion,
  calcularPlan, // se exporta para poder probar la lógica del plan sin base de datos
};
