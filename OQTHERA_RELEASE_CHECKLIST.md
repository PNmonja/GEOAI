# OQTHERA — lista de cierre técnico

Estado revisado en la rama `visual-experimental`. Esta lista distingue implementación en código de validación real.

## Hecho en esta rama
- [x] Mantener los cambios fuera de `main` y agruparlos en un PR de borrador.
- [x] Separar el cuestionario de la sugerencia visual experimental.
- [x] Normalizar las etiquetas exportadas del modelo y rechazar clases inesperadas.
- [x] Separar la caché del shell web y la caché del modelo en el service worker.
- [x] Gateway de solo lectura, token únicamente en servidor, CORS con orígenes HTTPS exactos y límites de entrada/respuesta.
- [x] Reutilizar conexiones HTTP, limitar llamadas simultáneas a Mindat y cachear respuestas correctas durante 30 segundos.
- [x] Agrupar consultas idénticas que llegan simultáneamente para evitar duplicar llamadas upstream.
- [x] Limitar solicitudes simultáneas entrantes por proceso y devolver 503 con Retry-After si la cola está saturada.
- [x] Añadir pruebas de regresión para agrupación simultánea, caché y respuesta de saturación.
- [x] Documentar límites reales de escalado y variables de capacidad.

## Parcial — requiere validación
- [ ] Clasificador visual: el código está integrado, pero no se ha validado su precisión con fotografías independientes etiquetadas por especialistas.
- [ ] Archivos del modelo: hay dos ZIP en `modelo/`; aún no se ha confirmado que sus contenidos sean los archivos desplegables `model.json`, `metadata.json` y `weights.bin` en la ruta exacta que carga el navegador.
- [ ] Gateway: el control de concurrencia y la caché son por proceso; varias réplicas no comparten estado.
- [ ] Protección antiabuso: el rate limit actual en memoria no es una cuota global por visitante y no sustituye un límite en el proveedor/edge.
- [ ] Pruebas: las pruebas nuevas están añadidas al repositorio, pero deben ejecutarse en GitHub Actions y corregirse los fallos que aparezcan.
- [ ] Rendimiento: no hay mediciones de carga, latencia p95/p99, memoria ni número máximo de usuarios concurrentes.

## Pendiente antes de abrir al público
- [ ] Ejecutar CI completo: pytest, ruff, bandit, pip-audit y escaneo de secretos.
- [ ] Extraer y verificar los ZIP del modelo; si son válidos, publicar los tres archivos sueltos bajo `modelo/` y probar la carga real desde GitHub Pages.
- [ ] Prueba funcional en navegador de móvil y escritorio, incluida carga de varias fotos, errores de modelo y reinicio del cuestionario.
- [ ] Añadir rate limiting compartido (Redis o servicio equivalente) o límites gestionados en el edge/proveedor.
- [ ] Configurar límites de recursos/replicas, alertas, logs y procedimiento de recuperación en Railway.
- [ ] Ejecutar pruebas de carga escalonadas y de resistencia; fijar un objetivo de usuarios concurrentes basado en resultados, no inventado.
- [ ] Confirmar que el uso de Mindat, atribución, cuotas y almacenamiento cumplen sus condiciones y autorización.
- [ ] Revisar el diff final completo y obtener aprobación antes de fusionar el PR.

## Decisión de publicación
**No marcar como listo para producción todavía.** La web estática puede recibir visitas independientes del Gateway, pero la capacidad real depende del alojamiento y debe medirse. No se debe prometer disponibilidad ilimitada ni precisión del clasificador sin pruebas.
