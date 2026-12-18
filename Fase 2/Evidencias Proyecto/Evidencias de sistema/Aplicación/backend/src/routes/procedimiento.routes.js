const express = require("express");
const router = express.Router();
const {
  crearProcedimiento,
  listarProcedimientos,
  obtenerProcedimiento,
  actualizarProcedimiento,
} = require("../controllers/procedimiento.controller");
const verificarToken = require("../middleware/auth.middleware");

// POST /api/procedimientos -> registrar un procedimiento o cirugía (recibe mascotaId en el body)
router.post("/", verificarToken, crearProcedimiento);

// GET /api/procedimientos/mascota/:mascotaId -> procedimientos de una mascota (filtro opcional ?tipo=cirugia|procedimiento)
router.get("/mascota/:mascotaId", verificarToken, listarProcedimientos);

// GET /api/procedimientos/:id -> detalle de un procedimiento, con sus recomendaciones
router.get("/:id", verificarToken, obtenerProcedimiento);

// PUT /api/procedimientos/:id -> editar un procedimiento
router.put("/:id", verificarToken, actualizarProcedimiento);

module.exports = router;
