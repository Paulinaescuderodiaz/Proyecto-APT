const prisma = require("../lib/prisma");

// Valores permitidos
const TIPOS = ["consulta", "vacuna", "desparasitacion", "procedimiento", "control", "otro"];
const ESTADOS = ["programada", "realizada", "cancelada"];

// Aviso previo: por defecto 24 horas antes; el tutor puede elegir entre 1 hora y 7 días
const AVISO_POR_DEFECTO_HORAS = 24;
const AVISO_MAXIMO_HORAS = 168;

// Zona horaria de Chile: el calendario y los mensajes se arman con la hora local, no con UTC
// (ya tuvimos un error de zona horaria en los recordatorios de vacunas)
const ZONA_HORARIA = "America/Santiago";
const MS_HORA = 60 * 60 * 1000;
const MS_DIA = 24 * MS_HORA;

// Confirma que la mascota sea del usuario logueado (igual que en el resto de la API)
async function verificarMascotaDelUsuario(mascotaId, usuarioId) {
  const mascota = await prisma.mascota.findUnique({ where: { id: mascotaId } });
  return mascota && mascota.usuarioId === usuarioId ? mascota : null;
}

// Valida un texto opcional (debe ser texto y no pasar de cierto largo). Devuelve el error o null.
function errorTexto(valor, max, nombre) {
  if (valor == null) return null;
  if (typeof valor !== "string" || valor.length > max) {
    return `${nombre} debe ser texto de hasta ${max} caracteres`;
  }
  return null;
}

// Convierte un texto en Date; devuelve null si no es una fecha válida
function aFecha(valor) {
  if (typeof valor !== "string" && !(valor instanceof Date)) return null;
  const fecha = new Date(valor);
  return Number.isNaN(fecha.getTime()) ? null : fecha;
}

// Valida las horas de anticipación del aviso: entero entre 1 y 168
function errorAviso(horas) {
  if (horas == null) return null;
  if (!Number.isInteger(horas) || horas < 1 || horas > AVISO_MAXIMO_HORAS) {
    return `El aviso previo debe ser un número entero de horas entre 1 y ${AVISO_MAXIMO_HORAS}`;
  }
  return null;
}

// S6: comprueba que la clínica elegida exista y esté activa en el catálogo. Devuelve el error o null.
async function errorClinica(clinicaId) {
  if (!Number.isInteger(clinicaId)) return "Id de clínica inválido";
  const clinica = await prisma.clinica.findUnique({ where: { id: clinicaId } });
  if (!clinica || !clinica.activa) return "Clínica no encontrada";
  return null;
}

// Día "AAAA-MM-DD" de una fecha, según la hora de Chile (para agrupar el calendario)
function diaEnChile(fecha) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: ZONA_HORARIA,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(fecha);
}

// Texto legible de una fecha y hora en Chile, ej: "jueves, 24 de diciembre de 2026, 12:30 p. m."
function fechaLegible(fecha) {
  return fecha.toLocaleString("es-CL", { timeZone: ZONA_HORARIA, dateStyle: "full", timeStyle: "short" });
}

// Registrar una cita en la agenda
async function crearCita(req, res) {
  try {
    const usuarioId = req.usuario.id;
    const { mascotaId, tipo, titulo, fechaHora, lugar, veterinario, notas, avisoHorasAntes, clinicaId } = req.body;

    if (!mascotaId || !titulo || !fechaHora) {
      return res.status(400).json({ error: "Faltan datos: mascota, título y fecha y hora son obligatorios" });
    }
    if (tipo !== undefined && !TIPOS.includes(tipo)) {
      return res.status(400).json({ error: `El tipo debe ser uno de: ${TIPOS.join(", ")}` });
    }
    if (!Number.isInteger(Number(mascotaId))) {
      return res.status(400).json({ error: "Id de mascota inválido" });
    }

    const mascota = await verificarMascotaDelUsuario(Number(mascotaId), usuarioId);
    if (!mascota) {
      return res.status(404).json({ error: "Mascota no encontrada" });
    }

    const errorCampos =
      errorTexto(titulo, 100, "El título") ||
      errorTexto(lugar, 150, "El lugar") ||
      errorTexto(veterinario, 100, "El veterinario") ||
      errorTexto(notas, 500, "Las notas") ||
      errorAviso(avisoHorasAntes);
    if (errorCampos) {
      return res.status(400).json({ error: errorCampos });
    }
    if (typeof titulo !== "string" || !titulo.trim()) {
      return res.status(400).json({ error: "El título no puede estar vacío" });
    }

    // S6: la clínica del catálogo es opcional; la cita sigue siendo una agenda personal
    if (clinicaId != null) {
      const errClinica = await errorClinica(clinicaId);
      if (errClinica) return res.status(400).json({ error: errClinica });
    }

    const fecha = aFecha(fechaHora);
    if (!fecha) {
      return res.status(400).json({ error: "La fecha y hora no son válidas" });
    }
    // Una cita nueva se agenda a futuro
    if (fecha <= new Date()) {
      return res.status(400).json({ error: "La cita debe ser en una fecha y hora futuras" });
    }

    const cita = await prisma.cita.create({
      data: {
        mascotaId: Number(mascotaId),
        tipo: tipo ?? "consulta",
        titulo: titulo.trim(),
        fechaHora: fecha,
        clinicaId: clinicaId ?? null,
        lugar: lugar?.trim() || null,
        veterinario: veterinario?.trim() || null,
        notas: notas?.trim() || null,
        avisoHorasAntes: avisoHorasAntes ?? AVISO_POR_DEFECTO_HORAS,
      },
    });

    res.status(201).json(cita);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Error al registrar la cita" });
  }
}

// Arma el filtro de citas del usuario a partir de los parámetros de la URL.
// Devuelve { error } si algún parámetro es inválido, o { where }.
function armarFiltro(usuarioId, query) {
  const where = { mascota: { usuarioId } }; // solo las citas de SUS mascotas
  const { mascotaId, estado, desde, hasta } = query;

  if (mascotaId !== undefined) {
    if (!Number.isInteger(Number(mascotaId))) return { error: "Id de mascota inválido" };
    where.mascotaId = Number(mascotaId);
  }
  if (estado !== undefined) {
    if (!ESTADOS.includes(estado)) return { error: `El estado debe ser uno de: ${ESTADOS.join(", ")}` };
    where.estado = estado;
  }
  if (desde !== undefined || hasta !== undefined) {
    where.fechaHora = {};
    if (desde !== undefined) {
      const f = aFecha(desde);
      if (!f) return { error: "La fecha 'desde' no es válida" };
      where.fechaHora.gte = f;
    }
    if (hasta !== undefined) {
      const f = aFecha(hasta);
      if (!f) return { error: "La fecha 'hasta' no es válida" };
      where.fechaHora.lte = f;
    }
  }
  return { where };
}

// Listar las citas del usuario (de la más próxima a la más lejana).
// Filtros opcionales: ?mascotaId=, ?estado=, ?desde=, ?hasta=
async function listarCitas(req, res) {
  try {
    const filtro = armarFiltro(req.usuario.id, req.query);
    if (filtro.error) return res.status(400).json({ error: filtro.error });

    const citas = await prisma.cita.findMany({
      where: filtro.where,
      orderBy: { fechaHora: "asc" },
      include: { mascota: { select: { id: true, nombre: true } }, clinica: { select: { id: true, nombre: true, comuna: true } } },
    });

    res.json(citas);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Error al obtener las citas" });
  }
}

// Vista de calendario: las citas de un mes agrupadas por día (hora de Chile).
// Uso: GET /api/citas/calendario?mes=2026-12  (opcional: &mascotaId=)
async function obtenerCalendario(req, res) {
  try {
    const { mes } = req.query;
    const coincide = typeof mes === "string" ? /^(\d{4})-(0[1-9]|1[0-2])$/.exec(mes) : null;
    if (!coincide) {
      return res.status(400).json({ error: "Indica el mes con el formato AAAA-MM, por ejemplo 2026-12" });
    }
    const anio = Number(coincide[1]);
    const numeroMes = Number(coincide[2]);

    // Consultamos un día de margen a cada lado y después nos quedamos solo con los días del mes
    // según la hora de Chile, así una cita a las 23:00 de Chile no se pierde por la diferencia con UTC
    const inicio = new Date(Date.UTC(anio, numeroMes - 1, 1) - MS_DIA);
    const fin = new Date(Date.UTC(anio, numeroMes, 1) + MS_DIA);

    const filtro = armarFiltro(req.usuario.id, { mascotaId: req.query.mascotaId });
    if (filtro.error) return res.status(400).json({ error: filtro.error });
    filtro.where.fechaHora = { gte: inicio, lte: fin };

    const citas = await prisma.cita.findMany({
      where: filtro.where,
      orderBy: { fechaHora: "asc" },
      include: { mascota: { select: { id: true, nombre: true } }, clinica: { select: { id: true, nombre: true, comuna: true } } },
    });

    const porDia = new Map();
    for (const cita of citas) {
      const dia = diaEnChile(cita.fechaHora);
      if (!dia.startsWith(mes)) continue; // cae fuera del mes en hora de Chile
      if (!porDia.has(dia)) porDia.set(dia, []);
      porDia.get(dia).push(cita);
    }

    const dias = [...porDia.keys()].sort().map((fecha) => ({ fecha, citas: porDia.get(fecha) }));
    res.json({ mes, zonaHoraria: ZONA_HORARIA, total: dias.reduce((n, d) => n + d.citas.length, 0), dias });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Error al obtener el calendario" });
  }
}

// Detalle de UNA cita. Si no existe o es de otra persona, 404 (no se revela que existe)
async function obtenerCita(req, res) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ error: "Id de cita inválido" });
    }

    const cita = await prisma.cita.findUnique({
      where: { id },
      include: { mascota: { select: { id: true, nombre: true, usuarioId: true } }, clinica: { select: { id: true, nombre: true, direccion: true, comuna: true, telefono: true } } },
    });
    if (!cita || cita.mascota.usuarioId !== req.usuario.id) {
      return res.status(404).json({ error: "Cita no encontrada" });
    }

    const { usuarioId, ...mascota } = cita.mascota; // no devolvemos el dueño
    res.json({ ...cita, mascota });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Error al obtener la cita" });
  }
}

// Editar una cita: cambiar datos, reprogramarla o marcarla como realizada o cancelada.
// Si cambia la fecha o el aviso, el aviso previo se vuelve a programar.
async function actualizarCita(req, res) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ error: "Id de cita inválido" });
    }
    const { tipo, titulo, fechaHora, lugar, veterinario, notas, estado, avisoHorasAntes, clinicaId } = req.body;

    const existente = await prisma.cita.findUnique({ where: { id }, include: { mascota: true } });
    if (!existente || existente.mascota.usuarioId !== req.usuario.id) {
      return res.status(404).json({ error: "Cita no encontrada" });
    }

    if (tipo !== undefined && !TIPOS.includes(tipo)) {
      return res.status(400).json({ error: `El tipo debe ser uno de: ${TIPOS.join(", ")}` });
    }
    if (estado !== undefined && !ESTADOS.includes(estado)) {
      return res.status(400).json({ error: `El estado debe ser uno de: ${ESTADOS.join(", ")}` });
    }
    if (titulo !== undefined && (typeof titulo !== "string" || !titulo.trim())) {
      return res.status(400).json({ error: "El título no puede quedar vacío" });
    }
    const errorCampos =
      errorTexto(titulo, 100, "El título") ||
      errorTexto(lugar, 150, "El lugar") ||
      errorTexto(veterinario, 100, "El veterinario") ||
      errorTexto(notas, 500, "Las notas") ||
      errorAviso(avisoHorasAntes);
    if (errorCampos) {
      return res.status(400).json({ error: errorCampos });
    }

    // undefined = no cambiar; null = quitar la clínica; número = cambiarla
    if (clinicaId != null) {
      const errClinica = await errorClinica(clinicaId);
      if (errClinica) return res.status(400).json({ error: errClinica });
    }

    let nuevaFecha = existente.fechaHora;
    if (fechaHora !== undefined) {
      nuevaFecha = aFecha(fechaHora);
      if (!nuevaFecha) {
        return res.status(400).json({ error: "La fecha y hora no son válidas" });
      }
      // Reprogramar solo tiene sentido hacia el futuro
      if (nuevaFecha.getTime() !== existente.fechaHora.getTime() && nuevaFecha <= new Date()) {
        return res.status(400).json({ error: "La cita debe ser en una fecha y hora futuras" });
      }
    }

    const cambioFecha = nuevaFecha.getTime() !== existente.fechaHora.getTime();
    const cambioAviso = avisoHorasAntes != null && avisoHorasAntes !== existente.avisoHorasAntes;
    const volverAProgramar = estado === "programada" && existente.estado !== "programada";

    // Texto opcional: undefined = no cambiar; "" o null = borrar
    const texto = (nuevo, actual) => (nuevo === undefined ? actual : (nuevo?.trim() || null));

    const cita = await prisma.cita.update({
      where: { id },
      data: {
        tipo: tipo ?? existente.tipo,
        titulo: titulo?.trim() ?? existente.titulo,
        fechaHora: nuevaFecha,
        clinicaId: clinicaId === undefined ? existente.clinicaId : clinicaId,
        lugar: texto(lugar, existente.lugar),
        veterinario: texto(veterinario, existente.veterinario),
        notas: texto(notas, existente.notas),
        estado: estado ?? existente.estado,
        avisoHorasAntes: avisoHorasAntes ?? existente.avisoHorasAntes,
        // Si se reprograma, cambia el aviso o se reactiva la cita, el aviso previo vuelve a quedar pendiente
        avisoEnviado: cambioFecha || cambioAviso || volverAProgramar ? false : existente.avisoEnviado,
      },
    });

    res.json(cita);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Error al actualizar la cita" });
  }
}

// ---------------------------------------------------------------------------
// Aviso previo
// ---------------------------------------------------------------------------

// Revisa las citas programadas y crea el aviso (una notificación dentro de la app) a quienes
// ya entraron en su ventana de aviso: faltan "avisoHorasAntes" horas o menos y la cita aún no pasó.
// La llama el cron cada hora (ver index.js). "ahora" se puede pasar para probarla.
// Devuelve cuántos avisos creó.
async function revisarAvisosDeCitas(ahora = new Date()) {
  // Candidatas: programadas, sin aviso y que todavía no han pasado. La ventana exacta de cada una
  // depende de su propio avisoHorasAntes, así que se filtra después.
  const candidatas = await prisma.cita.findMany({
    where: {
      estado: "programada",
      avisoEnviado: false,
      fechaHora: { gt: ahora, lte: new Date(ahora.getTime() + AVISO_MAXIMO_HORAS * MS_HORA) },
    },
    include: { mascota: { select: { nombre: true, usuarioId: true } } },
  });

  let creados = 0;
  for (const cita of candidatas) {
    const inicioVentana = new Date(cita.fechaHora.getTime() - cita.avisoHorasAntes * MS_HORA);
    if (inicioVentana > ahora) continue; // todavía falta para avisar

    await prisma.$transaction(async (tx) => {
      // "Reservamos" el aviso con una condición: si otra ejecución ya lo tomó, count queda en 0
      // y no se duplica la notificación
      const reservado = await tx.cita.updateMany({
        where: { id: cita.id, avisoEnviado: false },
        data: { avisoEnviado: true },
      });
      if (reservado.count === 0) return;

      await tx.notificacion.create({
        data: {
          usuarioId: cita.mascota.usuarioId,
          tipo: "recordatorio_cita",
          mensaje: `Recordatorio: ${cita.mascota.nombre} tiene "${cita.titulo}" el ${fechaLegible(cita.fechaHora)}.`,
        },
      });
      creados += 1;
    });
  }

  return creados;
}

module.exports = {
  crearCita,
  listarCitas,
  obtenerCalendario,
  obtenerCita,
  actualizarCita,
  revisarAvisosDeCitas,
};
