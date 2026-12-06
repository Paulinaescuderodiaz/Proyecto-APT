# Adaptación del diseño para computador

Rama: `feat/version-web`. Se mantiene Angular con Ionic y la API existente.

## Distribución

A partir de 1024 px se muestra un menú lateral con inicio, mascotas, búsqueda,
solicitudes, notificaciones, mensajes y perfil. La sección activa se identifica
visualmente y mediante `aria-current`. En las rutas de acceso y registro no se
muestra el menú de la cuenta. La API conserva la responsabilidad de autorizar datos.

El inicio aprovecha dos columnas; mascotas utiliza tarjetas en cuadrícula y una
ficha amplia. Sus datos y vacunas se presentan en paralelo; el historial distribuye
formulario y registros anteriores. Búsqueda y solicitudes separan formulario y
resultados/listado. Perfil y mensajes cuentan con más espacio de lectura.
Bienvenida utiliza portada y contenido en paralelo; ingreso y registro conservan
un ancho cómodo para formularios.

Por debajo de 1024 px se conserva la distribución móvil, incluyendo el menú
inferior del inicio. No cambian contratos de la API, almacenamiento ni reglas de negocio.
Los estilos amplios compartidos se encuentran en `frontend/src/theme/desktop.scss`,
limitados a los componentes de inicio y mascotas; el resto permanece en sus páginas.

## Comprobación

Desde `Fase 2/Evidencias Proyecto/Evidencias de sistema/Aplicación/frontend`:

```powershell
npm.cmd ci
npm.cmd test -- --watch=false
npm.cmd run build
npm.cmd start -- --port 4200
```

Se comprobaron 120 pruebas del frontend en 17 archivos. Una prueba nueva verifica
el menú en una conversación, su enlace activo con parámetros de consulta y su
retirada al volver a login. La compilación de producción conserva los presupuestos
existentes; quedan advertencias de tamaño de estilos y Browserslist del proyecto.

La revisión de navegador utiliza respuestas simuladas de API con dos mascotas y
listas vacías para revisar presentación, sin cuentas ni datos reales. Se recorren
bienvenida, login, registro, inicio, mascotas, búsqueda, solicitudes,
notificaciones, conversaciones y perfil en anchos de 390, 768, 1024 y 1440 px.
También se abre la ficha de mascota, se comprueba ausencia de desbordamiento
horizontal del contenedor de página y se prueba un enlace del menú sin recargar.
Esta comprobación de diseño no sustituye una prueba de persistencia contra la API.
La imagen de portada depende de una fuente externa ya presente en el proyecto.

Para revisar manualmente, comprobar además zoom del navegador, contenido largo,
listas pobladas, formularios con errores, foco de teclado y navegación de regreso.
