// Carga las variables del archivo .env (como DATABASE_URL y JWT_SECRET)
// y las deja disponibles en process.env. Tiene que ir en la primera línea,
// antes de que cualquier otro archivo intente usar esas variables.
require("dotenv").config();

const express = require("express"); // el framework que maneja el servidor HTTP y las rutas
const cors = require("cors"); // permite que el frontend (en otro puerto/origen) pueda llamar a este backend

// Cada archivo de rutas agrupa los endpoints de un solo "tema" del proyecto
const authRoutes = require("./routes/auth.routes"); // login y registro
const mascotaRoutes = require("./routes/mascota.routes"); // crear/listar/editar mascotas
const vacunaRoutes = require("./routes/vacuna.routes"); // crear/listar/editar vacunas
const registroMedicoRoutes = require("./routes/registroMedico.routes"); // crear/listar diagnósticos y tratamientos
const documentoRoutes = require("./routes/documento.routes"); // subir fotos/PDFs asociados a un registro médico
const recordatorioRoutes = require("./routes/recordatorio.routes"); // revisión de vacunas próximas y recordatorios
const donanteRoutes = require("./routes/donante.routes"); // registrar mascotas como donantes
const solicitudRoutes = require("./routes/solicitud.routes"); // publicar solicitudes de sangre
const notificacionRoutes = require("./routes/notificacion.routes"); // avisos dentro de la plataforma
const desparasitacionRoutes = require("./routes/desparasitacion.routes"); // plan de desparasitación interna y externa
const procedimientoRoutes = require("./routes/procedimiento.routes"); // procedimientos y cirugías con detalle y recomendaciones
const fichaRoutes = require("./routes/ficha.routes"); // ficha clínica con pestañas (resumen, consultas, vacunas, desparasitación, procedimientos)
const citaRoutes = require("./routes/cita.routes"); // agenda de horas del tutor: citas, calendario y aviso previo
const usuarioRoutes = require("./routes/usuario.routes"); // administración de roles (solo docentes)
const clinicaRoutes = require("./routes/clinica.routes"); // catálogo de clínicas veterinarias
const articuloRoutes = require("./routes/articulo.routes"); // sección educativa: artículos de estudiantes revisados por docentes
const app = express(); // crea la aplicación Express propiamente tal
const conversacionRoutes = require("./routes/conversacion.routes"); // chat directo entre usuarios
// --- Middlewares globales ---
// Estos se ejecutan en TODAS las peticiones, sin importar la ruta.

app.disable("x-powered-by");
app.use("/api", (req, res, next) => {
  res.set("Cache-Control", "private, no-store");
  res.set("X-Content-Type-Options", "nosniff");
  next();
});
app.use(cors());
// Sin esto, el navegador bloquearía las peticiones del frontend (Angular/Ionic,
// que corre en otro puerto, ej. localhost:4200) hacia este backend (localhost:3000),
// por la política de seguridad "CORS" de los navegadores.

app.use(express.json({ limit: "10mb" }));
// Permite que Express entienda el body de las peticiones cuando viene en formato JSON
// (que es como el frontend manda los datos: nombre, fechas, etc.)
// y lo deja disponible como req.body. El límite de 10mb evita que alguien
// mande un body gigante que sature el servidor.

// Los documentos se sirven por /api/documentos/:id/archivo, con sesión y
// comprobación de pertenencia. La carpeta física no se publica por URL.

// --- Ruta de prueba / salud del servidor ---
app.get("/", (req, res) => {
  res.json({ mensaje: "Pethub backend funcionando" });
});
// Útil para comprobar rápidamente, desde el navegador o Postman,
// que el servidor está levantado y respondiendo.

// --- Conexión de cada grupo de rutas con su "prefijo" de URL ---
// A partir de aquí, cualquier ruta definida DENTRO de esos archivos
// se pega después del prefijo indicado.
app.use("/api/auth", authRoutes);                          // ej: POST /api/auth/login
app.use("/api/mascotas", mascotaRoutes);                    // ej: GET /api/mascotas
app.use("/api/vacunas", vacunaRoutes);                       // ej: POST /api/vacunas
app.use("/api/registros-medicos", registroMedicoRoutes);    // ej: POST /api/registros-medicos
app.use("/api/documentos", documentoRoutes);                 // ej: POST /api/documentos
app.use("/api/recordatorios", recordatorioRoutes);           // ej: GET /api/recordatorios/pendientes
app.use("/api/donantes", donanteRoutes);                     // ej: POST /api/donantes
app.use("/api/solicitudes", solicitudRoutes);                // ej: POST /api/solicitudes
app.use("/api/notificaciones", notificacionRoutes);          // ej: GET /api/notificaciones
app.use("/api/conversaciones", conversacionRoutes);          // ej: POST /api/conversaciones
app.use("/api/desparasitaciones", desparasitacionRoutes);    // ej: GET /api/desparasitaciones/mascota/1/plan
app.use("/api/procedimientos", procedimientoRoutes);         // ej: POST /api/procedimientos
app.use("/api/fichas", fichaRoutes);                         // ej: GET /api/fichas/mascota/1?pestana=vacunas
app.use("/api/citas", citaRoutes);                           // ej: GET /api/citas/calendario?mes=2026-12
app.use("/api/usuarios", usuarioRoutes);                     // ej: PUT /api/usuarios/3/rol
app.use("/api/clinicas", clinicaRoutes);                     // ej: GET /api/clinicas?comuna=Valparaíso
app.use("/api/articulos", articuloRoutes);                   // ej: GET /api/articulos?categoria=vacunas

// Se exporta "app" (sin llamar a .listen() aquí) para que:
// 1) index.js pueda importarla y hacerla escuchar en un puerto real, y
// 2) los tests con Supertest puedan importarla directo, sin necesidad
//    de levantar un servidor de verdad en un puerto.
module.exports = app;