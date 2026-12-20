const express = require("express");
const router = express.Router();
const {
  crearCita,
  listarCitas,
  obtenerCalendario,
  obtenerCita,
  actualizarCita,
} = require("../controllers/cita.controller");
const verificarToken = require("../middleware/auth.middleware");

// POST /api/citas -> agendar una cita (recibe mascotaId en el body)
router.post("/", verificarToken, crearCita);

// GET /api/citas -> citas del usuario; filtros opcionales ?mascotaId= ?estado= ?desde= ?hasta=
router.get("/", verificarToken, listarCitas);

// GET /api/citas/calendario?mes=2026-12 -> citas del mes agrupadas por día
// (va ANTES de "/:id" para que "calendario" no se confunda con un id)
router.get("/calendario", verificarToken, obtenerCalendario);

// GET /api/citas/:id -> detalle de una cita
router.get("/:id", verificarToken, obtenerCita);

// PUT /api/citas/:id -> editar, reprogramar, marcar como realizada o cancelar
router.put("/:id", verificarToken, actualizarCita);

module.exports = router;
