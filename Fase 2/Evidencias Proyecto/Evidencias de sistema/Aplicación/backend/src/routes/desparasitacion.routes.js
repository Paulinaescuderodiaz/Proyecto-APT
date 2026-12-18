const express = require("express");
const router = express.Router();
const {
  crearDesparasitacion,
  listarDesparasitaciones,
  obtenerPlan,
  actualizarDesparasitacion,
} = require("../controllers/desparasitacion.controller");
const verificarToken = require("../middleware/auth.middleware");

// POST /api/desparasitaciones -> registrar una desparasitación (recibe mascotaId en el body)
router.post("/", verificarToken, crearDesparasitacion);

// GET /api/desparasitaciones/mascota/:mascotaId -> historial de desparasitaciones (filtro opcional ?tipo=interna|externa)
router.get("/mascota/:mascotaId", verificarToken, listarDesparasitaciones);

// GET /api/desparasitaciones/mascota/:mascotaId/plan -> plan interna/externa: estado y próxima fecha
router.get("/mascota/:mascotaId/plan", verificarToken, obtenerPlan);

// PUT /api/desparasitaciones/:id -> editar una desparasitación (ej: marcarla como aplicada)
router.put("/:id", verificarToken, actualizarDesparasitacion);

module.exports = router;
