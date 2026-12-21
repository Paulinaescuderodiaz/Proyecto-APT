const express = require("express");
const router = express.Router();
const c = require("../controllers/articulo.controller");
const verificarToken = require("../middleware/auth.middleware");
const requerirRol = require("../middleware/rol.middleware");

// Lectura: cualquier usuario con sesión
// GET /api/articulos -> artículos publicados (filtros ?categoria= ?especie= ?q= y paginación ?pagina= ?limite=)
router.get("/", verificarToken, c.listarPublicados);

// Autores (estudiantes y docentes)
// GET /api/articulos/mios -> mis artículos en cualquier estado
router.get("/mios", verificarToken, requerirRol("estudiante", "docente"), c.listarMios);
// POST /api/articulos -> escribir un artículo (queda en borrador)
router.post("/", verificarToken, requerirRol("estudiante", "docente"), c.crearArticulo);

// Docentes
// GET /api/articulos/revision -> artículos esperando revisión
router.get("/revision", verificarToken, requerirRol("docente"), c.listarEnRevision);

// "/mios" y "/revision" van ANTES de "/:id" para que no se confundan con un id
router.get("/:id", verificarToken, c.obtenerArticulo);
router.get("/:id/portada", verificarToken, c.obtenerPortada);

router.put("/:id", verificarToken, requerirRol("estudiante", "docente"), c.actualizarArticulo);
router.post("/:id/portada", verificarToken, requerirRol("estudiante", "docente"), c.subirPortada);
router.post("/:id/enviar", verificarToken, requerirRol("estudiante", "docente"), c.enviarARevision);

router.post("/:id/aprobar", verificarToken, requerirRol("docente"), c.aprobarArticulo);
router.post("/:id/rechazar", verificarToken, requerirRol("docente"), c.rechazarArticulo);

module.exports = router;
