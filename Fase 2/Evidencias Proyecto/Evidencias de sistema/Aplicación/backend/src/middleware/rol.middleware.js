const prisma = require("../lib/prisma");

// Middleware de roles: se usa DESPUÉS de verificarToken para limitar una ruta a ciertos roles.
// Ejemplo: router.post("/", verificarToken, requerirRol("estudiante", "docente"), crearArticulo)
//
// El rol se consulta en la base de datos en cada petición (no se guarda en el token), así que si un
// docente le quita o le da un rol a alguien, el cambio vale al instante y no hay que esperar a que
// el token venza.
function requerirRol(...rolesPermitidos) {
  return async (req, res, next) => {
    try {
      const usuario = await prisma.usuario.findUnique({
        where: { id: req.usuario.id },
        select: { rol: true },
      });
      if (!usuario || !rolesPermitidos.includes(usuario.rol)) {
        return res.status(403).json({ error: "No tienes permiso para realizar esta acción" });
      }
      req.rol = usuario.rol; // los controladores pueden usarlo sin volver a consultar
      next();
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: "Error al verificar los permisos" });
    }
  };
}

module.exports = requerirRol;
