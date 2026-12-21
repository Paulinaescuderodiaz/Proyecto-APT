// Asigna un rol a un usuario por su correo. Sirve para crear al PRIMER docente, que luego puede
// asignar roles a los demás desde la propia aplicación (PUT /api/usuarios/:id/rol).
//
// Uso (con Docker):  docker compose exec api node scripts/asignar-rol.js correo@ejemplo.cl docente
// Roles válidos: tutor, estudiante, docente
require("dotenv").config();
const prisma = require("../src/lib/prisma");

const ROLES = ["tutor", "estudiante", "docente"];

async function main() {
  const [email, rol] = process.argv.slice(2);
  if (!email || !ROLES.includes(rol)) {
    console.error(`Uso: node scripts/asignar-rol.js <correo> <${ROLES.join("|")}>`);
    process.exitCode = 1;
    return;
  }
  const usuario = await prisma.usuario.findUnique({ where: { email: email.trim().toLowerCase() } });
  if (!usuario) {
    console.error("No existe un usuario con ese correo. Debe registrarse primero en la aplicación.");
    process.exitCode = 1;
    return;
  }
  await prisma.usuario.update({ where: { id: usuario.id }, data: { rol } });
  console.log(`Listo: ${usuario.nombre} (${usuario.email}) ahora tiene el rol "${rol}".`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
