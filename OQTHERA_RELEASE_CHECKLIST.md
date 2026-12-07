# OQTHERA — lista de cierre técnico

Estado revisado en la rama `visual-experimental`. Se distingue implementación en código de validación real.

## Hecho y verificado en esta rama
- [x] Mantener los cambios fuera de `main` y agruparlos en un PR de borrador.
- [x] Separar el cuestionario de la sugerencia visual experimental.
- [x] Normalizar las etiquetas exportadas del modelo y rechazar clases inesperadas.
- [x] Separar la caché del shell web y la caché del modelo en el service worker.
- [x] Gateway de solo lectura, token únicamente en servidor, CORS con orígenes HTTPS exactos y límites de entrada/respuesta.
- [x] Reutilizar conexiones HTTP, limitar llamadas simultáneas a Mindat y cachear respuestas correctas durante 30 segundos.
- [x] Agrupar consultas idénticas simultáneas para evitar duplicar llamadas upstream.
- [x] Limitar solicitudes simultáneas entrantes por proceso y devolver 503 con Retry-After si la cola está saturada.
- [x] Añadir pruebas de regresión para agrupación simultánea, caché y saturación.
- [x] CI completo correcto en GitHub Actions: compilación, pytest, Ruff, Bandit, pip-audit y escaneo de secretos. Ejecución #107: https://github.com/PNmonja/GEOAI/actions/runs/47888285862

## Parcial — requiere validación externa
- [ ] Clasificador visual: código integrado, pero precisión no validada con fotografías independientes etiquetadas por especialistas.
- [ ] Archivos del modelo: los ZIP están en `modelo/`; falta confirmar que contienen `model.json`, `metadata.json` y `weights.bin` desplegables en la ruta exacta que carga el navegador.
- [ ] Gateway: control de concurrencia y caché por proceso; varias réplicas no comparten estado.
- [ ] Protección antiabuso: el rate limit actual en memoria no es una cuota global por visitante y no sustituye un límite en proveedor/edge.
- [ ] Rendimiento: no hay mediciones reproducibles de carga, latencia p95/p99, memoria ni máximo de usuarios concurrentes.

## Pendiente antes de abrir al público
- [ ] Extraer/verificar los ZIP, publicar los tres archivos sueltos bajo `modelo/` y probar la carga real desde GitHub Pages.
- [ ] Prueba funcional en navegador móvil y escritorio: varias fotos, errores del modelo y reinicio del cuestionario.
- [ ] Configurar rate limiting compartido (Redis o equivalente) o límites gestionados en edge/proveedor.
- [ ] Configurar límites de recursos/réplicas, alertas, logs y recuperación en Railway.
- [ ] Ejecutar pruebas de carga escalonadas y de resistencia; fijar un objetivo de concurrencia basado en resultados.
- [ ] Confirmar condiciones de Mindat: autorización, cuotas, atribución y almacenamiento.
- [ ] Revisar el diff final y obtener aprobación antes de fusionar el PR.

## Decisión de publicación
**No está certificado para producción.** No prometer disponibilidad ilimitada ni precisión del clasificador sin validaciones reales.
