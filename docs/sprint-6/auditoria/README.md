# PetHub · Auditoría del PR 23

**Dictamen local.** Las pruebas de la aplicación permiten pasar a revisión de integración. Mantener el PR abierto hasta resolver la revisión de privacidad y comprobar los controles remotos. Rama `sprint-6`, entrega inicial `8e0092f`, código auditado con correcciones hasta `957e4c1`. [41 archivos de implementación y pruebas](archivos.txt). Sin cambios de esquema ni nuevas funciones.

## Hallazgos y decisiones

| Gravedad | Hallazgo y efecto | Medida y evidencia |
|---|---|---|
| Alta pendiente | El material académico anterior al PR requiere revisión de privacidad antes de continuar su difusión pública. | Confirmar autorización o restringir acceso y coordinar anonimización, incluido el historial cuando corresponda. Se omiten identificadores y ubicaciones. |
| Alta corregida | Ionic podía conservar vistas privadas al cambiar la sesión en otra pestaña. Respuestas tardías podían actualizar la interfaz de la cuenta anterior. | `ab966ca` descarta respuestas obsoletas y reinicia la navegación ante cambios de sesión. El 401 de la sesión vigente cierra la sesión. `957e4c1` verifica dos pestañas, dos cuentas y un 401 simulado. |
| Alta corregida | Dos decisiones editoriales simultáneas podían generar estados y avisos contradictorios. | `aa4d30b` verifica estado y versión al escribir dentro de la transacción. Prueba concurrente con una decisión aceptada y conflicto 409 para la otra. |
| Media corregida | Autenticación permisiva con el esquema de autorización, caché privada sin directiva explícita y confianza excesiva en el tipo declarado de la portada. | `aa4d30b` exige Bearer, impide almacenamiento de respuestas API y detección automática de tipo, comprueba firmas iniciales y limita la presentación del archivo. La firma inicial no equivale a decodificación completa. |
| Media corregida | Fechas inexistentes normalizadas, campos en blanco y reglas distintas al registrar o editar mascotas. | `04ac19a` comparte validación de fecha civil, controla sexo, nacimiento, microchip y conflictos de unicidad. Incluye citas, productos y procedimientos. |
| Media corregida | Faltaban recordatorios al filtrar citas. Una clínica inactiva podía impedir editar otros campos. | `9b3fa8d` incluye el tipo real de aviso. `ab966ca` evita reenviar una clínica sin cambios y distingue errores de red, permisos y servidor. |
| Media corregida | Contraste insuficiente y nombres accesibles distintos del texto visible. | `ab966ca` ajusta Inicio, Mascotas y Perfil, separa descripciones y declara español de Chile. Resultado de axe abajo. |
| Baja corregida | Cargas repetidas al entrar en Perfil y Mascotas, cálculos por celda y espacio sobrante en escritorio. | `ab966ca` usa el ciclo de entrada de Ionic, agrupa citas por día y muestra calendario y listado en columnas cuando caben. Conserva los componentes que separan listado, detalle y edición. |

La gravedad refleja el impacto potencial. No se observó una filtración efectiva entre cuentas en los recorridos. La revisión de código y las pruebas de autorización cubren titularidad de recursos, participación en conversaciones y restricciones de tutor, estudiante y docente. El servidor controla permisos independientemente de los botones visibles. El token sigue en almacenamiento local y el cliente usa la dirección local de API del proyecto. Revisar origen y política de sesión antes de desplegar. El cierre local no prueba revocación global.

## Resultados reproducibles

PostgreSQL local aislado con 16 migraciones y datos ficticios. No usar la base de producción. Ejecutar las suites antes de los recorridos para evitar interferencia de la limpieza de pruebas. La primera ejecución de tres suites con casos de regresión mostró 8 fallos de 56 casos. Resultados finales completos en local.

| Control | Resultado |
|---|---|
| Backend · npm test -- --ci | 285/285 en 26 suites Jest |
| Frontend · npm test -- --watch=false | 146/146 en 26 archivos Vitest |
| npm run lint y npm run build | Aprobados. Paquete inicial de 579,48 kB, transferencia estimada de 141,99 kB. Sin advertencias de presupuesto CSS. Angular avisa de navegadores antiguos fuera de soporte. |
| sprint5.mjs | Registro, edición de perfil y mascota, consulta, vacunas, refuerzo, avisos y filtros tras recarga |
| documentos.mjs | PDF y PNG, persistencia, visualización, cierre y descarga con comparación de bytes |
| sprint6.mjs | Microchip, ficha y tratamientos, roles, catálogo, agenda, portada, devolución, corrección y publicación |
| aislamiento.mjs | Donación, solicitud, lectura del aviso, búsqueda, mensajería, resolución persistente y cierre de sesión |
| responsive.mjs | 14 vistas en cinco tamaños. Sin desbordamiento horizontal de main por encima de la tolerancia de 2 px |

Son **431 pruebas**, 24 más que en la entrega inicial. Los recorridos de navegador se cuentan aparte. Para repetirlos, iniciar la API en localhost puerto 3000 y Angular en el 4200 sobre una base local nueva con sufijo `_test`. Instalar Playwright 1.56.1 y axe-core 4.14.1 junto a los guiones de `.github/tests`. Ejecutar con Node desde backend y la misma DATABASE_URL. Los dos guiones anteriores usan el canal Chrome, aquí sustituido en el lanzador local por Chromium 156. Los otros admiten CHROMIUM_PATH. Activar `AUDIT_AXE=1` para responsive y definir DEMO_OUTPUT para conservar capturas y JSON.

## Evidencia visual

[Mediciones antes y después por pantalla](mediciones.csv). En 1920 px la agenda pasa de 1150 a 1440 px útiles. Se conserva la navegación lateral desde 1024 px y el selector compacto por debajo. Se generaron 70 capturas y se publica una selección con datos de prueba.

| Tamaño | Capturas |
|---|---|
| 1920 × 1080 | [Inicio](home-1920.png) · [Agenda](agenda-1920.png) |
| 1440 × 960 | [Ficha](mascotas-detalle-1440.png) · [Educación](educacion-1440.png) |
| 1024 × 768 | [Agenda](agenda-1024.png) |
| 768 × 1024 | [Clínicas](clinicas-768.png) |
| 390 × 844 | [Inicio](home-390.png) · [Agenda](agenda-390.png) |

Axe pasó de 20 combinaciones de regla, vista y ancho con incidencias a cero para las etiquetas wcag2a, wcag2aa, wcag21a y wcag21aa. No certifica conformidad completa, estados dinámicos, lectores de pantalla ni uso en dispositivos físicos. No se midió carga concurrente general ni tiempos en redes móviles.

La revisión por patrones en archivos versionados, texto de PDF y documentos comprimidos no confirmó claves privadas ni tokens reales. Se revisaron ejemplos y configuración de pruebas. La revisión no incluye OCR, historial completo ni verificación de vigencia de credenciales. No se puede certificar ausencia de información personal.
