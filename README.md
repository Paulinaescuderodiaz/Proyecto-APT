# Pethub

## 1. Descripción del proyecto

Pethub es una aplicación web dirigida a tutores de mascotas para organizar su información sanitaria y facilitar la búsqueda de donantes voluntarios de sangre animal. Busca reducir la dispersión de vacunas, diagnósticos y documentos veterinarios, y apoyar la búsqueda de un donante cuando existe una solicitud de sangre.

Incorpora registro e inicio de sesión, gestión de mascotas, vacunas, historial médico, documentos veterinarios, recordatorios dentro de la aplicación, inscripción de donantes, publicación y cierre de solicitudes de sangre y búsqueda por especie y grupo sanguíneo, con prioridad por comuna cuando se indica.

Es un proyecto académico en desarrollo. La búsqueda relaciona datos registrados; la compatibilidad y la aptitud para donar deben confirmarse con un equipo veterinario. El alcance vigente es una plataforma web con carnet sanitario, red de donantes y una biblioteca educativa con revisión docente (HU18 / RF-28). Los contenidos académicos requieren validación. El foro y su moderación se retiraron del alcance; se conservan sus identificadores históricos. Las notificaciones son internas: esta entrega no exige push ni una aplicación nativa Android/iOS. El contacto directo y la mensajería entre tutores están implementados en la versión web, con conversaciones guardadas y actualización manual de mensajes. La agenda permite asociar clínicas del catálogo a las citas personales. La reserva directa y el correo quedan fuera de esta entrega.

## 2. Tecnologías utilizadas

- **Lenguajes:** TypeScript 6.0, JavaScript, HTML, SCSS y SQL.
- **Frameworks:** Angular 22.0.1 e Ionic 9 en el frontend; Node.js 20 en Docker y Express 5.2.1 en el backend.
- **Base de datos:** PostgreSQL 16 y Prisma ORM 5.22, con migraciones versionadas.
- **Cloud / Infraestructura:** Docker y Docker Compose para frontend, API y PostgreSQL localmente; Nginx sirve la compilación del frontend. No se documenta un despliegue productivo en la nube.
- **Autenticación:** JWT y bcryptjs.
- **Pruebas:** Vitest 4 y HttpTestingController en frontend; Jest 29.7 y Supertest 7 en backend.
- **Control de versiones:** Git y GitHub.

Las versiones corresponden a las declaradas en los archivos `package.json`, `Dockerfile` y `docker-compose.yml`; `package-lock.json` fija las dependencias instaladas. El backend en Docker utiliza Node.js 20. El frontend se compila con Node.js 26 en una etapa de construcción y se sirve con Nginx en la imagen final.

## 3. Instrucciones para ejecutar el proyecto localmente

### Requisitos

Git y Docker Desktop abierto, en modo contenedores Linux, con Docker Compose **2.20 o posterior** (`docker compose version`). El modo completo en Docker no requiere Node.js ni PostgreSQL instalados en el computador. La primera construcción necesita Internet.

Los comandos siguientes están escritos para **PowerShell en Windows**. En Linux o macOS adapta `Copy-Item` a `cp` y `Test-Path` a la comprobación de archivos de tu shell.

### Configurar y levantar los tres servicios

```powershell
git clone https://github.com/Paulinaescuderodiaz/Proyecto-APT.git
cd "Proyecto-APT/Fase 2/Evidencias Proyecto/Evidencias de sistema/Aplicación"
if (!(Test-Path backend/.env)) { Copy-Item backend/.env.example backend/.env }
```

Edita `backend/.env` y define `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` y `JWT_SECRET` con valores de desarrollo propios. Si ya existe, conserva su configuración. No publiques `.env`. La API sigue construyendo `DATABASE_URL` con las variables de PostgreSQL.

Desde **Aplicación**, ejecuta:

```powershell
docker compose up --build
```

Este comando inicia **frontend, API y PostgreSQL**. Abre **http://localhost:4200** cuando termine el arranque. La API sigue en **http://localhost:3000**; sus migraciones se aplican con el procedimiento existente. PostgreSQL permanece en la red interna de Compose, sin publicar un puerto en el equipo. Mantén abierta la terminal.

El Compose nuevo incluye `backend/docker-compose.yml` sin modificarlo y conserva el nombre predeterminado del proyecto `backend`, para reutilizar `backend_pgdata`. Si ya utilizabas otro nombre mediante `-p` o `COMPOSE_PROJECT_NAME`, conserva ese mismo nombre. Este modo está preparado para usar el navegador en el mismo computador que ejecuta Docker; las URL de la API siguen apuntando a `localhost:3000`.

### Alternativa para desarrollar el frontend

Para modificar la interfaz con recarga automática, inicia únicamente el Compose anterior desde `backend` y ejecuta el frontend aparte. Necesitas Node.js compatible con Angular 22 (24.15 o superior dentro de la versión 24, o 22 desde 22.22.3) y npm. Desde `frontend`, en otra terminal:

```powershell
npm.cmd ci
npm.cmd start -- --port 4200
```

No ejecutes este servidor y el contenedor frontend simultáneamente en el puerto 4200. La [guía de Docker, con explicación de cada línea](Fase%202/Evidencias%20Proyecto/Evidencias%20de%20sistema/Aplicaci%C3%B3n/frontend/DOCKER.md) detalla los archivos y la prueba en el computador de la presentación.

**Cuenta de prueba:** no se incluye una cuenta compartida ni una carga inicial de usuarios. Crea una cuenta desde `/registro` e inicia sesión en `/login`. Para probar la búsqueda con resultados, registra una mascota como donante e indica su grupo sanguíneo.

| Dirección | Acceso después de iniciar sesión |
| --- | --- |
| `/home` | Inicio de la cuenta |
| `/mascotas` | Mascotas, carnet sanitario e inscripción como donante |
| `/solicitudes-sangre` | Publicación y gestión de solicitudes propias |
| `/buscar-donantes` | Búsqueda de donantes |
| `/notificaciones` | Avisos de solicitudes coincidentes y marcado como leídos |
| `/perfil` | Datos de la cuenta y cierre de sesión |
| `/conversaciones` | Listado de conversaciones propias |
| `/conversaciones/:id` | Consulta y envío de mensajes en una conversación propia |

Inicio ofrece accesos a solicitudes, inscripción y búsqueda de donantes. La campana abre las notificaciones, donde puedes consultar todos los avisos, filtrar los no leídos y marcarlos como leídos. El acceso a mensajes abre las conversaciones propias. Desde los resultados de búsqueda, «Contactar al tutor» inicia o recupera una conversación y muestra el aviso de evaluación veterinaria obligatoria. Los mensajes se guardan y se consultan mediante actualización manual; no se implementa mensajería en tiempo real ni alertas push. El foro está retirado del alcance. Educación ofrece artículos publicados, edición para estudiantes y docentes y revisión docente. Consulta el [informe de práctica del Sprint 6](docs/sprint-6/README.md).

### Pruebas y apagado

Ejecución histórica de referencia: **12 de noviembre de 2026**, sobre el commit `68113e8c68fe1747f9953aed5be8d3aa35b24ed0`, integrado en `main` mediante el [PR 14](https://github.com/Paulinaescuderodiaz/Proyecto-APT/pull/14). Se aprobaron **119 pruebas del frontend en 17 archivos** y **154 pruebas del backend en 17 suites**: **273 pruebas en total**. La compilación de producción del frontend también fue aprobada. [Consultar la ejecución y sus registros en GitHub Actions](https://github.com/Paulinaescuderodiaz/Proyecto-APT/actions/runs/43329517606). Estas cifras corresponden a esa ejecución; no equivalen a una validación de usabilidad ni clínica.

Desde `frontend`:

```powershell
npm.cmd test -- --watch=false
```

Las pruebas del backend se ejecutan con `npm.cmd test` desde `backend`, después de instalar sus dependencias. Requieren `DATABASE_URL` y `JWT_SECRET` para una base exclusiva de pruebas con las migraciones aplicadas: crean y eliminan registros. Compose no expone PostgreSQL al host; una URL `localhost:5432` no apunta automáticamente a ese contenedor.

Para apagar los tres servicios en el modo completo, ejecuta desde **Aplicación**:

```powershell
docker compose down
```

Este comando conserva el volumen de datos y los adjuntos. No añadas `-v` si necesitas mantener la información. La validación conjunta del contenedor frontend se realiza en el workflow **Docker — frontend con API y PostgreSQL**, con una base efímera y datos ficticios; no sustituye la prueba en el computador de la comisión.

## 4. Integrantes del equipo y roles

| Integrante | Rol |
| --- | --- |
| Escudero Díaz, Paulina Andrea | Desarrollo frontend, interfaz, validaciones y pruebas del frontend. |
| Barrera Guevara, Evelyn | Desarrollo backend, API, base de datos, migraciones y pruebas del backend. |

Ambas integrantes participan en la integración, documentación, planificación y revisión de las historias de usuario.

## 5. Metodología de trabajo

El equipo utiliza **Scrum adaptado a dos integrantes**, con sprints de dos semanas. El trabajo se organiza mediante historias de usuario y criterios de aceptación, Product Backlog, Sprint Backlog y un tablero de avance.

Se realizan planificación del sprint, reuniones de seguimiento, revisión del incremento y retrospectiva. Los registros Scrum, la Carta Gantt y las evidencias de pruebas se mantienen en los documentos del proyecto. GitHub permite versionar el código y revisar los cambios; las funcionalidades se desarrollan en ramas y se integran a `main` tras su revisión y verificación.

Elegimos Scrum porque permite entregar y revisar funcionalidades de forma gradual, recibir retroalimentación y ajustar las prioridades al tiempo disponible. En un equipo de dos integrantes, los sprints ayudan a coordinar el frontend y el backend y a detectar dificultades de integración antes del cierre.

Los documentos de seguimiento están en el repositorio:

- [Historias de usuario, criterios de aceptación y Definition of Done](Fase%202/Evidencias%20Proyecto/Evidencias%20de%20documentaci%C3%B3n/Pethub_Historias_Usuario_3.xlsx).
- [Planificación, seguimiento y retrospectiva del Sprint 1](Fase%202/Evidencias%20Proyecto/Evidencias%20de%20documentaci%C3%B3n/Pethub_Sprint1.xlsx).
- [Backlog, seguimiento y retrospectiva del Sprint 3](Fase%202/Evidencias%20Proyecto/Evidencias%20de%20documentaci%C3%B3n/Pethub_Sprint3.xlsx).
- [Carta Gantt](Fase%202/Evidencias%20Proyecto/Evidencias%20de%20documentaci%C3%B3n/Pethub_Carta_Gantt.xlsx).

## 6. Arquitectura de la solución

La solución utiliza una arquitectura cliente-servidor. El navegador ejecuta el frontend Angular/Ionic, que envía solicitudes HTTP a la API REST de Express. El backend valida los datos y el token JWT, aplica las reglas de negocio y utiliza Prisma para consultar PostgreSQL. Los documentos adjuntos se almacenan en `backend/uploads`, montado como carpeta persistente en Docker.

![Diagrama de arquitectura de Pethub](docs/arquitectura-pethub.svg)

[Ver el diagrama de arquitectura](docs/arquitectura-pethub.svg). Representa el arranque conjunto: Nginx entrega el frontend al navegador; el JavaScript llama a la API del puerto 3000. Compose inicia Nginx, API y PostgreSQL y conserva el almacenamiento existente.

| Capa | Responsabilidad | Ubicación |
| --- | --- | --- |
| Presentación | Pantallas, formularios, navegación y consumo de la API. | `frontend/src/app/` |
| Aplicación | Rutas HTTP, autenticación, controladores y reglas de negocio. | `backend/src/` |
| Datos | Modelo relacional y migraciones mediante Prisma y PostgreSQL. | `backend/prisma/` |

Estas rutas parten de `Fase 2/Evidencias Proyecto/Evidencias de sistema/Aplicación/`. La copia del esquema en `Base de datos/` es una evidencia académica; el esquema operativo está en `Aplicación/backend/prisma/`.

El portafolio se organiza en [Fase 1](Fase%201/), [Fase 2](Fase%202/) y [Fase 3](Fase%203/), con evidencias individuales y grupales. La Fase 2 también contiene las evidencias de documentación y sistema. El informe y sus anexos están identificados en el [índice de evidencias grupales](Fase%202/Evidencias%20Grupales/README.md).

---

### Sección de innovación (documento de cierre)

- **¿Qué problema resuelve?** La dispersión del historial sanitario de las mascotas y la dificultad de encontrar rápidamente posibles donantes de sangre animal.
- **¿Qué hace diferente a la solución?** Reúne el carnet sanitario y una red de donantes en una misma aplicación, con solicitudes por nivel de urgencia y búsqueda por especie, grupo sanguíneo y comuna. Esta combinación es la propuesta del proyecto; no implica exclusividad en el mercado.
- **¿Qué valor agrega?** Facilita al tutor la consulta de los antecedentes de su mascota y la identificación de posibles donantes, sin publicar los datos de contacto del dueño en los resultados de búsqueda. La evaluación clínica permanece a cargo del equipo veterinario.
