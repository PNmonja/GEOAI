# OQTHERA — lista de control de privacidad, seguridad y publicación

**Auditoría estática del repositorio · 14 de diciembre de 2026**

Este documento separa lo observado en el código de las verificaciones que todavía requieren una persona responsable, pruebas en navegador o asesoramiento profesional. No es un certificado de cumplimiento.

## 1. Hallazgos comprobados en los archivos revisados

| Área | Hallazgo estático | Estado |
|---|---|---|
| Alojamiento | Sitio estático publicado mediante GitHub Pages | Observado |
| Cuentas y pagos | No se identificó un sistema propio de cuentas, inicio de sesión o pagos en los archivos principales revisados | No observado |
| Formularios | No se identificó un formulario propio de contacto en la página principal revisada | No observado |
| Fotografías de muestras | Se usan URL temporales locales para la vista previa; no se identificó subida al servidor de OQTHERA | Observado en código |
| Geolocalización | Solicitud tras pulsar el botón; conversión UTM local; no se observa envío de coordenadas por el código de OQTHERA | Observado en código |
| localStorage | `mineral-images.js` guarda caché de metadatos de imágenes: URL, título, ficha original y licencia | Observado |
| Service worker | Guarda recursos propios y respuestas GET satisfactorias del mismo origen | Observado |
| Wikimedia Commons | Consultas de API, metadatos y miniaturas de imágenes | Observado |
| Google Fonts | Carga de tipografías desde Google | Observado |
| jsDelivr | Carga de TensorFlow.js y Teachable Machine | Observado |
| Unsplash | Imágenes remotas de fondo en páginas de mineralogía y rutas | Observado |
| Google Maps | Enlace que abre una búsqueda de zona cuando el usuario lo pulsa | Observado |
| Cookies | No se ha identificado escritura de cookies propias en los archivos JavaScript principales revisados; no se ha hecho una prueba completa de cookies de terceros | Pendiente de prueba |
| Modelo visual | El código intenta cargar archivos locales de `modelo/`, pero esa carpeta no aparece en el árbol de la rama principal examinada | No verificado; no anunciar como función operativa |
| Cabeceras HTTP | No se han medido las cabeceras reales de la web publicada | Pendiente |
| Contacto legal | No se ha verificado identidad legal ni canal privado de contacto del responsable | Pendiente |

## 2. Bloqueos antes de declarar el aviso legal definitivo

- Una persona adulta responsable del proyecto debe identificar quién es el responsable del tratamiento en términos legales y qué datos de contacto adecuados se publicarán.
- Determinar si el proyecto se desarrolla como actividad personal/doméstica, educativa o como servicio ofrecido al público, y qué obligaciones resultan aplicables en el contexto real.
- Confirmar la finalidad y base jurídica de cada tratamiento bajo control de OQTHERA.
- Revisar las condiciones de GitHub Pages, Google Fonts, jsDelivr, Wikimedia Commons, Unsplash y Google Maps: roles, datos tratados, conservación, subencargados, transferencias internacionales y garantías aplicables.
- Decidir si se mantienen todos los recursos externos. Cuando no sean imprescindibles, valorar servir recursos propios con licencias adecuadas para reducir conexiones a terceros.
- Realizar prueba de red y almacenamiento en navegadores limpios: cookies, localStorage, IndexedDB, caché, solicitudes externas antes y después de aceptar o rechazar permisos.
- Si se incorporan cookies o tecnologías no necesarias sujetas a consentimiento, implantar una solución válida antes de activarlas. No añadir un banner ficticio sin conocer primero qué tecnologías se ejecutan.
- Preparar un procedimiento privado y verificable para recibir y responder solicitudes de derechos. No utilizar incidencias públicas de GitHub para datos personales.
- Documentar el análisis de riesgos y las medidas de seguridad. Valorar una evaluación de impacto solo si la naturaleza, alcance, contexto y fines del tratamiento pueden generar alto riesgo; no presumir que siempre sea obligatoria.
- Determinar si corresponde mantener un registro de actividades de tratamiento y documentar la decisión. No asumir que toda actividad está automáticamente exenta.
- Definir un procedimiento de respuesta a incidentes y brechas de datos personales, incluyendo evaluación, documentación y notificación cuando legalmente proceda.
- Revisar accesibilidad, enlaces, errores, comportamiento móvil, navegación por teclado y compatibilidad offline.
- Revisar los derechos de autor y las licencias de cada imagen, tipografía, biblioteca, modelo, dato y contenido externo antes de publicar o entrenar modelos.
- Revisar si el nombre y logotipo necesitan protección marcaria separada; no presentarlos como marca registrada sin inscripción o base acreditada.

## 3. Medidas técnicas recomendadas

1. Mantener el sitio sin cuentas ni recogida de datos personales innecesaria.
2. Mantener geolocalización bajo acción expresa y evitar guardar o transmitir coordenadas salvo que exista una necesidad documentada y una información legal específica.
3. No habilitar subida de fotografías a un servidor sin rediseñar el tratamiento, seguridad, retención y aviso de privacidad.
4. Mantener las dependencias externas limitadas, actualizadas y justificadas; fijar versiones y revisar licencias.
5. Evitar insertar contenido externo o datos no confiables mediante `innerHTML`; utilizar `textContent`, nodos DOM y validación de esquemas.
6. No incluir secretos, claves API privadas, contraseñas ni datos personales en repositorios, issues, logs o commits.
7. Verificar cabeceras HTTP reales. No afirmar que CSP, HSTS, Permissions-Policy u otras cabeceras están activas sin medirlas.
8. Probar el service worker tras cada cambio de caché, incluida la actualización y eliminación de versiones antiguas.
9. Mantener una lista de componentes y licencias (SBOM o inventario equivalente) y revisar vulnerabilidades antes de cada publicación.
10. No anunciar un clasificador visual activo hasta que los archivos del modelo estén publicados, se pruebe el funcionamiento y se documente la procedencia y licencia del dataset y de los pesos.

## 4. Documentación mínima que debe mantenerse

- Aviso de privacidad actualizado y accesible desde la página principal.
- Inventario de actividades de tratamiento, si resulta exigible o útil para demostrar responsabilidad proactiva.
- Análisis de riesgos y decisiones justificadas.
- Inventario de proveedores y contratos/condiciones aplicables.
- Procedimiento de ejercicio de derechos y gestión de incidentes.
- Inventario de derechos de autor, fuentes y licencias.
- Registro de cambios, pruebas y versiones publicadas.

## 5. Normativa y fuentes oficiales de consulta

- [AEPD — normativa vigente de protección de datos](https://www.aepd.es/preguntas-frecuentes/2-tus-obligaciones-como-responsable-del-tratamiento/2-aplicacion-de-la-normativa/FAQ-0201-cual-es-la-normativa-vigente-en-proteccion-de-datos)
- [AEPD — obligaciones y responsabilidad proactiva](https://www.aepd.es/derechos-y-deberes/cumple-tus-deberes)
- [AEPD — medidas para cumplir el RGPD](https://www.aepd.es/preguntas-frecuentes/2-tus-obligaciones-como-responsable-del-tratamiento/3-que-obligaciones-establece-el-rgpd-para-los-responsables/FAQ-0219-que-medidas-tengo-que-adoptar-para-cumplir-con-la-normativa)
- [AEPD — derecho de información](https://www.aepd.es/derechos-y-deberes/conoce-tus-derechos/derecho-de-informacion)
- [EUR-Lex — Reglamento (UE) 2016/679](https://eur-lex.europa.eu/eli/reg/2016/679/oj)
- [BOE — Ley Orgánica 3/2018](https://www.boe.es/buscar/act.php?id=BOE-A-2018-16673)
- [BOE — Ley de Propiedad Intelectual](https://www.boe.es/buscar/act.php?id=BOE-A-1996-8930)

## 6. Estado

**Documentación técnica preparada; cumplimiento legal y pruebas de producción pendientes.**

No se debe marcar OQTHERA como «certificada», «100 % conforme» o «totalmente segura». La conformidad depende del responsable real, de los tratamientos efectivos, de los proveedores, de las pruebas de producción y de la revisión jurídica aplicable.
