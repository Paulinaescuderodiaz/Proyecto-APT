# PetHub · Informe de práctica profesional del Sprint 6

> **Entrega inicial hasta 8e0092f.** Para las correcciones posteriores de API y frontend, las pruebas vigentes y los riesgos pendientes, consultar la [auditoría del PR 23](auditoria/README.md).

**Objetivo.** Completar en la plataforma web las funciones clínicas, de agenda y de educación disponibles en la API. La entrega se preparó en `sprint-6` a partir de `21c84dd`. El trabajo integró el rediseño de `feat/web-redesign` en `d8663de`. La revisión y la fusión con `main` son decisiones separadas.

**Alcance técnico.** El backend, sus pruebas y las migraciones existentes se conservaron sin cambios. El desarrollo se concentró en Angular 22 e Ionic 9. Los recorridos de prueba usaron datos ficticios en PostgreSQL local. Las capturas corresponden a Chromium y muestran cuentas de demostración. Este documento registra el trabajo realizado con asistencia de Codex y las verificaciones automatizadas.

![Inicio de PetHub con navegación lateral](home-1440.png)

## Funcionalidades y criterios comprobados

| Módulo | Implementación y contrato | Evidencia |
|---|---|---|
| Identificación | La ficha permite crear, modificar y quitar el microchip y su fecha. Conserva ceros iniciales, normaliza espacios y guiones, exige 15 dígitos y conserva el formulario ante un conflicto HTTP 409. | [Ficha](ficha.png), pruebas de la página de mascotas |
| Ficha | Resumen, consultas, vacunas, desparasitación, procedimientos, donación y vista completa. El resumen consulta `GET /api/fichas/mascota/:id?pestana=resumen`. La vista completa mantiene disponibles los adjuntos y las acciones previas. | Chromium confirmó los conteos tras crear dos dosis y dos procedimientos. |
| Desparasitación | Lectura del plan de la API y registro o edición de dosis internas y externas, aplicadas o programadas. Se verifican producto, peso y orden de fechas. El plan muestra el aviso veterinario. | Pruebas de límites y edición del peso en Chromium |
| Procedimientos y cirugías | Alta y edición con profesional, clínica, detalle, anestesia, recomendaciones y fecha de control posterior. | Chromium guardó ambos tipos y agregó un control. |
| Identidad y permisos | El perfil lee el rol de la API. El docente busca usuarios por nombre o correo y confirma el cambio de rol. La autorización se mantiene en el servidor. | Cambio de tutor a estudiante, restricciones de autoría y autorrevisión |
| Clínicas | Búsqueda por nombre y comuna exacta, dirección y teléfono. El docente crea, modifica y retira clínicas del catálogo activo. | [Catálogo móvil](clinicas-390.png), alta, búsqueda, edición y selección desde la agenda |
| Agenda | Vista mensual con inicio en lunes, filtro por mascota y selección de día. Permite crear, reprogramar, realizar o cancelar citas y definir el aviso entre 1 y 168 horas. El cálculo usa America/Santiago. | [Calendario](agenda.png), prueba de febrero bisiesto, horas de verano e invierno, creación y cancelación |
| Educación | Biblioteca con búsqueda, categorías, especie, paginación y detalle. El editor valida extensiones de texto y admite imágenes JPG, PNG o WebP de hasta 2 MB. El autor consulta el estado y el motivo de devolución en Mis artículos. | [Vista del autor](autor.png). Para probar la portada se usó una captura del propio formulario. |
| Revisión | Un docente distinto del autor puede solicitar correcciones o aprobar y publicar. Se valida la extensión del motivo. | [Bandeja docente](revision.png). Se verificó devolución, edición, reenvío, aprobación y lectura en la biblioteca. |
| Adaptación web | Navegación lateral en escritorio y selector compacto en pantallas pequeñas. Tarjetas, formularios, calendario y grillas se adaptan al espacio disponible. Se habilitó el zoom y se añadió una alternativa local para la imagen de bienvenida. | [Inicio en tablet](home-768.png) y [agenda móvil](agenda-390.png) |

## Validación y diagnóstico

| Verificación local | Resultado |
|---|---|
| Prisma 5.22 y PostgreSQL 16 | 16 migraciones aplicadas. Esquema actualizado en la base de pruebas. |
| Backend · Jest y Supertest | 271 pruebas aprobadas en 25 suites |
| Frontend · Angular y Vitest | 136 pruebas aprobadas en 24 archivos. La referencia anterior al microchip fue de 119. |
| Total | **407 pruebas aprobadas**. Los recorridos de navegador se cuentan aparte. |
| Regresión en Chromium 156 | Sprint 5 y documentos aprobados. Se comprobaron perfil, mascotas, vacunas, recordatorios, consultas, notificaciones, PDF, PNG, visor y descarga. |
| Sprint 6 en Chromium | Flujo clínico, permisos, catálogo, agenda y ciclo editorial aprobados. |
| Diseño adaptable | 14 vistas en 1440 × 960, 768 × 1024 y 390 × 844. Se verificaron ancho del contenido principal y navegación aplicable, y se generaron 42 capturas. |
| Análisis estático | `npm run lint` aprobado. Se aplicó la migración oficial de Angular a `inject()` en un commit independiente. |
| Producción | `npm run build` aprobado con la configuración estándar. Carga inicial de 577,16 kB y transferencia estimada de 141,48 kB. |

Los cuatro avisos de presupuesto CSS de inicio, mascotas, acceso y registro se resolvieron compartiendo estilos y separando componentes. Se conservaron los límites de Angular. El compilador todavía informa que algunas versiones antiguas de Browserslist quedan fuera de su soporte.

Durante la integración se detectaron cuentas repetidas al ejecutar pruebas antiguas con correos fijos y una instancia de la API que apuntaba a la base anterior. Se detuvieron únicamente los servidores de prueba iniciados durante el trabajo y se volvió a comprobar el flujo contra una base aislada, sin eliminar bases. La descarga de Google Fonts sufrió cortes temporales. La compilación final completó la descarga sin desactivar la verificación TLS ni cambiar las opciones de producción.

## Reproducción

1. Desde `Fase 2/Evidencias Proyecto/Evidencias de sistema/Aplicación`, usar Node 26 y ejecutar `npm ci` en backend y frontend. Configurar el backend con un JWT temporal y una base PostgreSQL local exclusiva de pruebas cuyo nombre termine en `_test`. Usar una base nueva para los recorridos históricos.
2. En backend ejecutar `npx --no-install prisma generate`, `npx --no-install prisma migrate deploy`, `npx --no-install prisma migrate status`, `mkdir -p uploads` y `npm test -- --ci`. En frontend ejecutar `npm test -- --watch=false`, `npm run lint` y `npm run build`.
3. Iniciar la API en el puerto 3000 con `npm start` y Angular en el 4200 con `npm start -- --host 127.0.0.1`. Comprobar que la API y el script de prueba usan la misma base. Instalar Playwright 1.56.1 en una carpeta temporal y copiar allí los scripts de [pruebas de navegador](../../.github/tests/).
4. Desde backend ejecutar con Node las copias de `sprint6.mjs` y `responsive.mjs`. Estas pruebas crean usuarios y datos de demostración. La primera usa el script existente de asignación de rol para crear el docente inicial. Se puede indicar el ejecutable en `CHROMIUM_PATH` y una carpeta de capturas en `DEMO_OUTPUT`. Los recorridos históricos `sprint5.mjs` y `documentos.mjs` usan el canal Chrome. Localmente se suministró Chromium mediante un adaptador temporal de lanzamiento, conservando sus aserciones.

## Límites y revisión humana

- La agenda registra horas personales. Las clínicas no reciben solicitudes de reserva. El proceso de avisos internos ya existe en la API y se probó mediante su suite, sin esperar una ejecución real del reloj horario.
- La biblioteca necesita contenidos revisados por responsables académicos. Los textos de prueba no son material clínico validado.
- Chromium con tamaños simulados permite detectar regresiones de presentación. Queda pendiente la evaluación de usabilidad con personas y la prueba en dispositivos físicos, Safari y Firefox.
- No se realizó despliegue de producción. El frontend sigue usando los servicios locales del proyecto. El acceso a fuentes externas depende de la conectividad del entorno.

## Trazabilidad

[Inventario de archivos por módulo](archivos.md) · [Pruebas del Sprint 6](../../.github/tests/sprint6.mjs) · [Prueba adaptable](../../.github/tests/responsive.mjs)

Los commits siguientes corresponden al desarrollo y las pruebas previos al informe. La integración del rediseño incorpora el commit original `d8663de`.

- [`c077b5c`](https://github.com/Paulinaescuderodiaz/Proyecto-APT/commit/c077b5c77d0eef49a790788e544d5b0170a643e7) Integra el registro y la edición del microchip en la ficha de mascotas
- [`2070e1e`](https://github.com/Paulinaescuderodiaz/Proyecto-APT/commit/2070e1ee905fbcddfb11b52ef3e44b173c7cc7f6) Integra la navegación web de PetHub sin sustituir las pantallas existentes
- [`be1a814`](https://github.com/Paulinaescuderodiaz/Proyecto-APT/commit/be1a814cbb9dec4da8e82fd28ffcb81b82ac3153) Organiza la ficha clínica por pestañas con resumen y vista completa
- [`b7f530b`](https://github.com/Paulinaescuderodiaz/Proyecto-APT/commit/b7f530b855d6f8f5206dc29445966cf4acd46455) Añade el plan y el historial de desparasitación interna y externa
- [`43a05e2`](https://github.com/Paulinaescuderodiaz/Proyecto-APT/commit/43a05e232f7a8acd46a5b2c674e095d883a15296) Registra procedimientos y cirugías con seguimiento del control
- [`6fa5d2c`](https://github.com/Paulinaescuderodiaz/Proyecto-APT/commit/6fa5d2ce485b39d2f8a186c09f57ae72629a3122) Muestra el rol en el perfil y permite a docentes gestionar permisos
- [`966e701`](https://github.com/Paulinaescuderodiaz/Proyecto-APT/commit/966e70147ed14cf2c127aa68dd8ab38268aa5b16) Incorpora el catálogo de clínicas y su administración docente
- [`ad4a189`](https://github.com/Paulinaescuderodiaz/Proyecto-APT/commit/ad4a189ea232c0310ea204a17cdf59795d5a9dc8) Implementa la agenda mensual con reprogramación y horarios de Santiago
- [`a56c2ee`](https://github.com/Paulinaescuderodiaz/Proyecto-APT/commit/a56c2ee96d1268aaa4f2ac0c9b2b8c9a61442302) Publica la biblioteca educativa con filtros, paginación y lectura protegida
- [`3cd895f`](https://github.com/Paulinaescuderodiaz/Proyecto-APT/commit/3cd895fd5edb3ca926217c7fffd7d41bea38fd99) Añade el editor, las portadas y el envío desde Mis artículos
- [`d590f30`](https://github.com/Paulinaescuderodiaz/Proyecto-APT/commit/d590f30fc5d54a08dc08778d5edf82aaea602eb5) Incorpora la bandeja docente, la devolución motivada y la aprobación
- [`a164f9b`](https://github.com/Paulinaescuderodiaz/Proyecto-APT/commit/a164f9b51881c6b9c96fafb47145ccc03e4dee83) Prueba en Chromium tratamientos, permisos, agenda y ciclo editorial
- [`0aa96c6`](https://github.com/Paulinaescuderodiaz/Proyecto-APT/commit/0aa96c645b3b5d4e27fde5db5d26d64f6e02c979) Adapta navegación y pantallas a escritorio, tablet y móvil y comparte estilos de formularios
- [`956ae6d`](https://github.com/Paulinaescuderodiaz/Proyecto-APT/commit/956ae6d85a139211a60e292aa082272918969305) Aplica la migración oficial de Angular a inject para cumplir las reglas de lint del frontend
- [`21ae824`](https://github.com/Paulinaescuderodiaz/Proyecto-APT/commit/21ae824f3f0843c9d81baa7a3a6103fbf69b50c0) Verifica edición clínica y permisos y ajusta la portada en tablet y escritorio
- [`65d76eb`](https://github.com/Paulinaescuderodiaz/Proyecto-APT/commit/65d76eb066a3e9c4ed628869916df872824d1a01) Comprueba la persistencia del microchip y captura evidencias de ficha, agenda y revisión
