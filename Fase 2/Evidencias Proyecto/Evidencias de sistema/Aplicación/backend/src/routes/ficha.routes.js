const express = require("express");
const router = express.Router();
const { obtenerFicha } = require("../controllers/ficha.controller");
const verificarToken = require("../middleware/auth.middleware");

// GET /api/fichas/mascota/:mascotaId -> ficha clínica completa de una mascota
// GET /api/fichas/mascota/:mascotaId?pestana=vacunas -> solo una pestaña
//   (resumen, consultas, vacunas, desparasitacion o procedimientos)
router.get("/mascota/:mascotaId", verificarToken, obtenerFicha);

module.exports = router;
