const express = require("express");
const router = express.Router();
const { buscarUsuarios, cambiarRol } = require("../controllers/usuario.controller");
const verificarToken = require("../middleware/auth.middleware");
const requerirRol = require("../middleware/rol.middleware");

// Solo los docentes administran roles
// GET /api/usuarios?q=texto -> buscar usuarios por nombre o correo
router.get("/", verificarToken, requerirRol("docente"), buscarUsuarios);

// PUT /api/usuarios/:id/rol -> asignar rol (tutor, estudiante o docente)
router.put("/:id/rol", verificarToken, requerirRol("docente"), cambiarRol);

module.exports = router;
