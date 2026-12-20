const prisma = require("../lib/prisma");
const { calcularPlan } = require("./desparasitacion.controller");

// Pestañas de la ficha clínica. Sin ?pestana= se devuelven todas juntas.
const PESTANAS = ["resumen", "consultas", "vacunas", "desparasitacion", "procedimientos"];

// Edad en meses completos, o null si no se conoce la fecha de nacimiento
function edadEnMeses(fechaNacimiento, hoy) {
  if (!fechaNacimiento) return null;
  const nacimiento = new Date(fechaNacimiento);
  let meses = (hoy.getFullYear() - nacimiento.getFullYear()) * 12 + (hoy.getMonth() - nacimiento.getMonth());
  if (hoy.getDate() < nacimiento.getDate()) meses -= 1;
  return Math.max(meses, 0);
}

// Pestaña "resumen": datos de la mascota y lo más importante de cada sección en una mirada
function armarResumen(mascota, consultas, vacunas, desparasitaciones, procedimientos, proximaCita, hoy) {
  // Vacunas con refuerzo pendiente: no aplicado y con fecha de refuerzo
  const pendientes = vacunas
    .filter((v) => !v.aplicada && v.fechaProximoRefuerzo)
    .sort((a, b) => a.fechaProximoRefuerzo - b.fechaProximoRefuerzo);
  const proximaVacuna = pendientes.find((v) => v.fechaProximoRefuerzo >= hoy) || null;
  const vacunasVencidas = pendientes.filter((v) => v.fechaProximoRefuerzo < hoy).length;

  // Próximo control: el procedimiento con fecha de control futura más cercana
  const proximoControl =
    procedimientos
      .filter((p) => p.fechaControl && p.fechaControl >= hoy)
      .sort((a, b) => a.fechaControl - b.fechaControl)[0] || null;

  // Plan de desparasitación: se reutiliza el mismo cálculo del endpoint /plan
  const plan = calcularPlan(mascota, desparasitaciones, hoy);

  const ultimaConsulta = consultas[0] || null; // las consultas vienen de la más reciente a la más antigua

  return {
    mascota: {
      id: mascota.id,
      nombre: mascota.nombre,
      especie: mascota.especie,
      raza: mascota.raza,
      sexo: mascota.sexo,
      fechaNacimiento: mascota.fechaNacimiento,
      edadMeses: edadEnMeses(mascota.fechaNacimiento, hoy),
      foto: mascota.foto,
      microchip: mascota.microchip,
      fechaMicrochip: mascota.fechaMicrochip,
      esDonante: Boolean(mascota.donante),
    },
    conteos: {
      consultas: consultas.length,
      vacunas: vacunas.length,
      desparasitaciones: desparasitaciones.length,
      procedimientos: procedimientos.length,
    },
    ultimaConsulta: ultimaConsulta
      ? { id: ultimaConsulta.id, fecha: ultimaConsulta.fecha, diagnostico: ultimaConsulta.diagnostico }
      : null,
    proximaVacuna: proximaVacuna
      ? { id: proximaVacuna.id, nombre: proximaVacuna.nombre, fecha: proximaVacuna.fechaProximoRefuerzo }
      : null,
    vacunasVencidas,
    desparasitacion: {
      interna: { estado: plan.interna.estado, proximaFecha: plan.interna.proximaFecha },
      externa: { estado: plan.externa.estado, proximaFecha: plan.externa.proximaFecha },
    },
    proximoControl: proximoControl
      ? { id: proximoControl.id, nombre: proximoControl.nombre, fecha: proximoControl.fechaControl }
      : null,
    // La próxima cita agendada en la agenda del tutor (programada y futura)
    proximaCita: proximaCita
      ? { id: proximaCita.id, titulo: proximaCita.titulo, tipo: proximaCita.tipo, fechaHora: proximaCita.fechaHora }
      : null,
  };
}

// Ficha clínica de una mascota, organizada en pestañas: resumen, consultas, vacunas,
// desparasitación y procedimientos. Sin ?pestana= devuelve todas; con ?pestana=vacunas
// devuelve solo esa (más liviano para una pantalla con pestañas).
async function obtenerFicha(req, res) {
  try {
    const usuarioId = req.usuario.id;
    const mascotaId = Number(req.params.mascotaId);
    if (!Number.isInteger(mascotaId)) {
      return res.status(400).json({ error: "Id de mascota inválido" });
    }

    const { pestana } = req.query;
    if (pestana !== undefined && !PESTANAS.includes(pestana)) {
      return res.status(400).json({ error: `La pestaña debe ser una de: ${PESTANAS.join(", ")}` });
    }

    const mascota = await prisma.mascota.findUnique({ where: { id: mascotaId }, include: { donante: true } });
    // Si no existe o es de otra persona, respondemos lo mismo (no revelamos que existe)
    if (!mascota || mascota.usuarioId !== usuarioId) {
      return res.status(404).json({ error: "Mascota no encontrada" });
    }

    // Cada consulta a la base de datos se hace una sola vez, aunque se pida una pestaña
    const hoy = new Date();
    const [consultas, vacunas, desparasitaciones, procedimientos, proximaCita] = await Promise.all([
      prisma.registroMedico.findMany({
        where: { mascotaId },
        orderBy: { fecha: "desc" },
        include: { _count: { select: { documentos: true } } }, // cuántos documentos adjuntos tiene cada consulta
      }),
      prisma.vacuna.findMany({ where: { mascotaId }, orderBy: { fechaAplicacion: "desc" } }),
      prisma.desparasitacion.findMany({ where: { mascotaId }, orderBy: { fechaAplicacion: "desc" } }),
      prisma.procedimiento.findMany({ where: { mascotaId }, orderBy: { fecha: "desc" } }),
      prisma.cita.findFirst({
        where: { mascotaId, estado: "programada", fechaHora: { gte: hoy } },
        orderBy: { fechaHora: "asc" },
      }),
    ]);

    const ficha = {
      resumen: armarResumen(mascota, consultas, vacunas, desparasitaciones, procedimientos, proximaCita, hoy),
      consultas,
      vacunas,
      desparasitacion: {
        plan: calcularPlan(mascota, desparasitaciones, hoy),
        historial: desparasitaciones,
      },
      procedimientos,
    };

    if (pestana) {
      return res.json({ pestana, [pestana]: ficha[pestana] });
    }
    res.json(ficha);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Error al obtener la ficha clínica" });
  }
}

module.exports = { obtenerFicha };
