# Seguridad del sitio OQTHERA

## Alcance actual
OQTHERA se publica como sitio estático en GitHub Pages. No hay un servidor de autenticación ni una base de datos privada en esta web. No introducir contraseñas, documentos, datos médicos ni información sensible.

## Medidas aplicadas en el código
- Ubicación solo bajo acción explícita; conversión UTM local en el navegador.
- Enlaces externos que abren pestaña nueva deben usar `rel="noopener noreferrer"`.
- Búsqueda visual limitada a Wikimedia Commons y sus metadatos; cada archivo requiere revisión de licencia.
- Service worker limitado a solicitudes GET del mismo origen para la caché; no intercepta envíos de formularios.
- El catálogo se descarga como JSON público; no contiene secretos.
- Navegación con enlace para saltar al contenido, foco visible, estados de controles y soporte de movimiento reducido.

## Límites de GitHub Pages
GitHub Pages no permite configurar libremente cabeceras HTTP del servidor como `Content-Security-Policy`, `Strict-Transport-Security`, `Permissions-Policy` o `X-Content-Type-Options` mediante un archivo arbitrario `_headers`. No afirmar que esas cabeceras están activas sin comprobarlas en la respuesta HTTP. La CSP mediante metaetiqueta tampoco sustituye todas las directivas de cabecera y puede romper scripts existentes; debe implantarse tras eliminar scripts inline y definir una política compatible.

## Revisión antes de producción
1. Ejecutar Lighthouse y axe-core/WAVE en escritorio y móvil; corregir todos los errores WCAG 2.2 AA que se puedan reproducir.
2. Comprobar cabeceras reales con una herramienta HTTP y valorar un proxy/CDN compatible si se necesitan cabeceras de seguridad.
3. Revisar dependencias externas, versiones, enlaces, licencias y permisos.
4. Evitar insertar datos no confiables mediante `innerHTML`; preferir `textContent` y creación de nodos. Revisar especialmente metadatos externos y el contenido del catálogo.
5. Mantener el repositorio sin tokens, claves privadas ni credenciales. Si alguna se expone, revocarla y rotarla inmediatamente.
6. Activar protección de ramas, revisión de cambios y GitHub secret scanning si el plan lo permite.
7. Probar teclado, lector de pantalla, zoom al 200–400 %, contraste, foco, formularios y estados de error.

## Reporte de vulnerabilidades
No se publica una dirección de correo de seguridad hasta que el responsable del proyecto proporcione una dirección oficial. Mientras tanto, no envíes datos sensibles por formularios públicos ni incluyas pruebas que afecten a terceros.
