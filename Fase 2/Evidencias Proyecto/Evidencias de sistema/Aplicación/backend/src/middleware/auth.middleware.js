// Importa la librería jsonwebtoken, que sirve para crear y verificar tokens JWT.
const jwt = require("jsonwebtoken");

/**
 * Middleware de autenticación: actúa como un "guardia" antes de las rutas protegidas.
 *
 * Qué hace:
 *   1. Lee el encabezado "Authorization" de la petición.
 *   2. Extrae el token JWT que el frontend guardó después del login.
 *   3. Verifica que el token sea auténtico (firmado con JWT_SECRET) y que no haya vencido.
 *   4. Si todo está bien, deja pasar la petición hacia el controlador (next).
 *      Si no, responde 401 (no autorizado) y la petición se detiene aquí.
 *
 * Cómo lo manda el frontend:  Authorization: Bearer <token>
 *
 * @param req  Petición HTTP entrante (aquí se lee el encabezado y se guarda el usuario).
 * @param res  Respuesta HTTP (se usa para rechazar con 401 si el token no sirve).
 * @param next Función que pasa el control al siguiente paso (el controlador de la ruta).
 */
function verificarToken(req, res, next) {
  // Lee el encabezado "Authorization". Si no viene, el usuario no está logueado.
  const authHeader = req.headers["authorization"];

  // Caso 1: no hay encabezado → se rechaza con 401 y no se ejecuta nada más.
  if (!authHeader) {
    return res.status(401).json({ error: "No se proporciono un token de autenticacion" });
  }

  // El encabezado tiene la forma "Bearer <token>". Se separa por el espacio y
  // se toma la segunda parte (índice 1), que es el token propiamente tal.
  const credencial = /^Bearer +([^\s]+)$/i.exec(authHeader);
  if (!credencial) return res.status(401).json({ error: "Se requiere autenticación Bearer" });
  const token = credencial[1];

  try {
    // Verifica dos cosas a la vez: que la firma sea válida (que el token lo creó este
    // backend con JWT_SECRET y nadie lo modificó) y que no haya expirado (dura 7 días).
    // Si algo falla, jwt.verify lanza un error y se salta al "catch".
    const datos = jwt.verify(token, process.env.JWT_SECRET);

    // Guarda los datos del token (el id y el email del usuario, firmados en el login)
    // en req.usuario, para que los controladores sepan QUIÉN hace la petición,
    // sin tener que volver a pedir el token.
    req.usuario = datos;

    // Todo bien: deja pasar la petición al siguiente paso (el controlador).
    next();
  } catch (error) {
    // Caso 2: token falso, alterado, vencido o mal formado → 401.
    // También cae aquí si el encabezado venía sin token (por ejemplo, solo "Bearer").
    return res.status(401).json({ error: "Token invalido o expirado" });
  }
}

// Exporta la función para usarla en las rutas, por ejemplo:
//   router.get("/perfil", verificarToken, verPerfil);
module.exports = verificarToken;
