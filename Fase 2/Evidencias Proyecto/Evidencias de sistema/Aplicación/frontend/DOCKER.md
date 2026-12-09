# Frontend de Pethub en Docker

## Arranque en el computador de la presentación

Requisitos: Docker Desktop abierto, contenedores Linux y Docker Compose 2.20.0 o posterior. Comprueba `docker compose version`. La primera construcción necesita conexión a Internet para descargar imágenes y dependencias. No necesitas instalar Node ni PostgreSQL en el computador para este modo.

Desde la raíz del repositorio, en PowerShell:

```powershell
cd "Fase 2/Evidencias Proyecto/Evidencias de sistema/Aplicación"
```

Si aún no existe `backend/.env`, créalo sin reemplazar uno existente:

```powershell
if (!(Test-Path backend/.env)) { Copy-Item backend/.env.example backend/.env }
```

Configura ahí `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` y `JWT_SECRET` con los valores propios del entorno. Se reutilizan las mismas variables que ya pedía el Compose de Evelyn. No publiques ese archivo. Luego ejecuta:

```powershell
docker compose up --build
```

Abre **http://localhost:4200**. La API continúa en **http://localhost:3000**. No ejecutes `npm start` simultáneamente en esos puertos. Espera a que la API termine las migraciones antes de iniciar sesión. La terminal permanece ocupada mostrando los registros; `Ctrl+C` detiene el arranque en primer plano.

Desde la misma carpeta puedes consultar y apagar:

```powershell
docker compose ps
docker compose logs --tail 80 frontend api
docker compose down
```

`down` elimina contenedores y red, conservando el volumen de PostgreSQL y los archivos de `backend/uploads`. No añadas `--volumes` ni `-v` si necesitas conservar los datos.

El nuevo `compose.yaml` fija `name: backend`, el nombre predeterminado del Compose anterior ejecutado desde `backend`. Así reutiliza `backend_pgdata`. Si anteriormente elegiste otro nombre mediante `-p` o `COMPOSE_PROJECT_NAME`, debes conservar ese mismo nombre también en el nuevo arranque; compruébalo antes de la demostración. No arranques dos copias simultáneas del mismo proyecto. El comando ejecutado **dentro de backend** sigue levantando solo API y base; el arranque completo se realiza **desde Aplicación**.

## Qué sucede al levantarlo

1. Compose incluye `backend/docker-compose.yml` y resuelve sus rutas desde `backend`; utiliza su `.env` para interpolar variables. Reutiliza sus servicios `db`, `api`, migraciones, uploads y volumen sin editar ningún archivo de esa carpeta.
2. Construye el frontend: instala las versiones del lockfile y compila Angular/Ionic en modo producción. `angular.json` define la salida en `www`.
3. Copia únicamente `www` a una imagen con Nginx. El navegador descarga HTML, CSS y JavaScript desde el puerto 4200.
4. El JavaScript se ejecuta en el navegador y llama a `localhost:3000`, como antes. La API accede a PostgreSQL dentro de la red Docker.

Este modo está preparado para abrir la aplicación en el **mismo computador** que ejecuta Docker. No cambia las URL actuales de los servicios ni añade un proxy. Abrirla desde un celular u otro computador requeriría configurar la dirección de la API. El contenedor final no ejecuta `ng serve` ni ofrece recarga automática del código: después de editarlo se vuelve a ejecutar `docker compose up --build`.

## Dockerfile, línea por línea

Las líneas que comienzan con `#` son comentarios y las líneas en blanco separan etapas.

| Instrucción | Qué hace y por qué |
| --- | --- |
| `FROM node:26-bookworm-slim AS build` | Crea la etapa `build` con Node 26 sobre Debian. Permite usar el compilador de Angular y coincide con la versión del CI existente. |
| `WORKDIR /app` | Establece `/app` como carpeta de trabajo dentro de esa etapa. |
| `ENV NG_CLI_ANALYTICS=false` | Desactiva la analítica del CLI durante la compilación. No contiene configuración ni secretos de la API. |
| `COPY package.json package-lock.json ./` | Copia primero el manifiesto y el lockfile. Docker puede reutilizar la instalación si solo cambia el código. |
| `RUN npm ci` | Instala las versiones exactas del lockfile, incluidas las herramientas necesarias para compilar. |
| `COPY . .` | Copia el código del frontend, exceptuando lo excluido por `.dockerignore`. |
| `RUN npm run build` | Ejecuta el script existente `ng build`; su configuración predeterminada es producción y genera `www`. |
| `FROM nginx:stable-alpine` | Inicia una segunda etapa con Nginx sobre Alpine, sin conservar Node ni las dependencias de compilación. |
| `COPY nginx.conf /etc/nginx/conf.d/default.conf` | Instala la configuración de Nginx para esta aplicación. |
| `COPY --from=build /app/www /usr/share/nginx/html` | Trae solo los archivos compilados de la primera etapa a la carpeta pública de Nginx. |
| `EXPOSE 80` | Documenta el puerto interno del contenedor. No publica por sí solo un puerto del computador. |
| `CMD ["nginx", "-g", "daemon off;"]` | Inicia Nginx en primer plano para mantener vivo el contenedor y permitir que Docker gestione el proceso. |

## Nginx, línea por línea

| Directiva | Explicación |
| --- | --- |
| `server { ... }` | Agrupa la configuración del servidor HTTP. Las llaves abren y cierran los bloques. |
| `listen 80;` | Recibe tráfico dentro del contenedor por el puerto 80. |
| `server_name _;` | Utiliza un nombre convencional para este servidor; no necesita un dominio en la demostración local. |
| `root /usr/share/nginx/html;` | Indica dónde están los archivos compilados. |
| `index index.html;` | Define el documento inicial al abrir una carpeta. |
| `location = /healthz { ... }` | Define una ruta exacta para comprobar si responde el frontend. |
| `access_log off;` | Evita registrar continuamente esas comprobaciones. |
| `default_type text/plain;` | Declara que la respuesta de salud es texto. |
| `return 200 "ok\n";` | Devuelve HTTP 200 y el texto `ok`. Comprueba Nginx, no el estado de la base de datos. |
| `location / { ... }` | Atiende las demás rutas del sitio. |
| `try_files $uri $uri/ /index.html;` | Busca primero el archivo o carpeta; si no existe, entrega Angular. Permite abrir o recargar `/login` y `/mascotas` sin un 404 del servidor. Los permisos siguen siendo responsabilidad de los guards y la API. |

## Compose, línea por línea

| Elemento de `compose.yaml` | Explicación |
| --- | --- |
| `name: backend` | Conserva el nombre predeterminado anterior y, con él, el volumen de datos. `-p` o `COMPOSE_PROJECT_NAME` tienen prioridad si ya se usaban. |
| `include:` y `- ./backend/docker-compose.yml` | Cargan la configuración existente sin copiar ni modificar sus servicios. Sus rutas siguen siendo relativas a `backend`. Requiere Compose 2.20 o posterior. |
| `services:` | Inicia la declaración del servicio adicional. |
| `frontend:` | Da nombre al nuevo servicio. |
| `build: ./frontend` | Usa esa carpeta como contexto y su Dockerfile para construir la imagen. |
| `restart: unless-stopped` | Reinicia el servicio ante una salida del proceso, salvo que se haya detenido expresamente. |
| `depends_on:` y `- api` | Ordenan el arranque después del inicio de la API. No garantizan que la API ya haya terminado de aplicar migraciones. |
| `ports:` y `- "4200:80"` | Conectan el puerto 4200 del computador con el 80 de Nginx. |
| `healthcheck:` | Declara la comprobación periódica de salud del frontend. |
| `test: ["CMD", "wget", ...]` | Ejecuta `wget` dentro del contenedor contra `/healthz`. `-q` silencia la salida; `-O /dev/null` descarta el contenido. |
| `interval: 10s` | Ejecuta la comprobación cada diez segundos. |
| `timeout: 3s` | Limita cada intento a tres segundos. |
| `retries: 5` | Marca el contenedor como no saludable después de cinco fallos consecutivos. |
| `start_period: 10s` | Da un período inicial de tolerancia. Un estado no saludable por sí solo no reinicia el contenedor. |

## Qué excluye .dockerignore

`node_modules` excluye dependencias del computador; `www` excluye compilaciones anteriores; `.angular` excluye la caché; `coverage` excluye informes de pruebas; `.git` excluye metadatos Git; `*.log` excluye registros; `.env` y `.env.*` excluyen archivos locales de entorno. Así la imagen se construye desde el código y el lockfile, sin copiar configuraciones privadas del frontend.

## Validación y preparación de la comisión

El workflow **Docker — frontend con API y PostgreSQL** construye los tres contenedores en un runner de GitHub con una base efímera y datos ficticios. Valida la configuración de Nginx, rutas directas y scripts; ejecuta el recorrido de navegador existente de login, historial, subida, vista y descarga de documentos; y comprueba cuenta, mascota y archivos tras recrear los contenedores. La evidencia se guarda como artefacto `Pethub-Docker-frontend`. Las pruebas unitarias y la compilación siguen a cargo del workflow existente **Validación Pethub**.

La aprobación de GitHub no sustituye la prueba en el computador de la presentación. Allí hay que comprobar:

1. Abrir Docker Desktop, revisar su versión y confirmar las variables del entorno sin sobrescribir datos existentes.
2. Ejecutar el comando desde `Aplicación` y verificar `db`, `api` y `frontend` con `docker compose ps`.
3. Abrir `http://localhost:4200/login`, iniciar sesión, agregar o editar una mascota y recargar.
4. Consultar vacunas e historial; subir, ver y descargar un documento de prueba.
5. Apagar con `docker compose down`, volver a levantar y comprobar que la información permanece.
6. Tener el navegador, las imágenes ya construidas y la cuenta de demostración preparados antes de presentar.

### Respuestas breves para la comisión

- **¿Qué aportaste tú?** «Agregué la imagen del frontend, Nginx y un Compose que reutiliza el trabajo de Evelyn. Así las tres partes se pueden iniciar juntas».
- **¿Por qué dos etapas?** «Node compila; la imagen final sirve los archivos con Nginx y no necesita conservar las herramientas de desarrollo».
- **¿Angular corre dentro de Nginx?** «Nginx entrega los archivos. Angular se ejecuta en el navegador y consume la API».
- **¿Por qué no `npm start`?** «Ese comando inicia el servidor de desarrollo. Para esta demostración usamos la compilación de producción servida por Nginx».
- **¿Dónde se guardan los datos?** «PostgreSQL mantiene sus datos en el volumen existente; los adjuntos siguen en la carpeta uploads del backend».
- **¿Docker es una máquina virtual?** «Un contenedor aísla procesos y sus dependencias. En Docker Desktop, los contenedores Linux se ejecutan mediante su entorno Linux».
- **¿Cambiaste el backend?** «No modifiqué archivos de backend ni de base de datos. El nuevo Compose incluye la configuración que ya existía».

## Referencias

- [Construcción en varias etapas — Docker](https://docs.docker.com/build/building/multi-stage/)
- [Include y rutas de los archivos — Docker Compose](https://docs.docker.com/reference/compose-file/include/)
- [try_files — Nginx](https://nginx.org/en/docs/http/ngx_http_core_module.html#try_files)
