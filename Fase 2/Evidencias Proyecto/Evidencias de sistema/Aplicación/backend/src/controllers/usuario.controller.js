const prisma = require("../lib/prisma");

const ROLES = ["tutor", "estudiante", "docente"];

// Buscar usuarios para asignarles un rol (solo docentes).
// GET /api/usuarios?q=texto -> busca por nombre o correo, hasta 20 resultados. Nunca devuelve la contraseña.
async function buscarUsuarios(req, res) {
  try {
    const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
    if (q.length < 3) {
      return res.status(400).json({ error: "Escribe al menos 3 caracteres para buscar" });
    }
    const usuarios = await prisma.usuario.findMany({
      where: {
        OR: [
          { nombre: { contains: q, mode: "insensitive" } },
          { email: { contains: q, mode: "insensitive" } },
        ],
      },
      select: { id: true, nombre: true, email: true, rol: true },
      orderBy: { nombre: "asc" },
      take: 20,
    });
    res.json(usuarios);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Error al buscar usuarios" });
  }
}

// Cambiar el rol de un usuario (solo docentes). PUT /api/usuarios/:id/rol  { "rol": "estudiante" }
async function cambiarRol(req, res) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ error: "Id de usuario inválido" });
    }
    const { rol } = req.body;
    if (!ROLES.includes(rol)) {
      return res.status(400).json({ error: `El rol debe ser uno de: ${ROLES.join(", ")}` });
    }
    // Para no quedarse sin ningún docente por error, nadie puede quitarse a sí mismo el rol de docente
    if (id === req.usuario.id && rol !== "docente") {
      return res.status(400).json({ error: "No puedes quitarte a ti mismo el rol de docente" });
    }
    const existente = await prisma.usuario.findUnique({ where: { id } });
    if (!existente) {
      return res.status(404).json({ error: "Usuario no encontrado" });
    }
    const usuario = await prisma.usuario.update({
      where: { id },
      data: { rol },
      select: { id: true, nombre: true, email: true, rol: true },
    });
    res.json(usuario);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Error al cambiar el rol" });
  }
}

module.exports = { buscarUsuarios, cambiarRol };
