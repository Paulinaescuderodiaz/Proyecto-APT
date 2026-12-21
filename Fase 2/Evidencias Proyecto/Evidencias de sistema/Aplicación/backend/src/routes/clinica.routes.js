const express = require("express");
const router = express.Router();
const { listarClinicas, obtenerClinica, crearClinica, actualizarClinica } = require("../controllers/clinica.controller");
const verificarToken = require("../middleware/auth.middleware");
const requerirRol = require("../middleware/rol.middleware");

// GET /api/clinicas -> catálogo de clínicas activas (filtros opcionales ?comuna= ?q=)
router.get("/", verificarToken, listarClinicas);

// GET /api/clinicas/:id -> una clínica
router.get("/:id", verificarToken, obtenerClinica);

// POST /api/clinicas y PUT /api/clinicas/:id -> solo docentes administran el catálogo
router.post("/", verificarToken, requerirRol("docente"), crearClinica);
router.put("/:id", verificarToken, requerirRol("docente"), actualizarClinica);

module.exports = router;
