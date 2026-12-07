# Fase 2 — clasificador visual propio: estado y plan

## Estado real
No existe aún un modelo entrenado ni un conjunto de fotografías propias revisadas. La fase 1 recoge fotos localmente y las combina con respuestas declaradas; las imágenes no influyen todavía en la puntuación.

## Arquitectura inicial
- Entrenar fuera del sitio estático, con TensorFlow/Keras o PyTorch.
- Transfer learning con MobileNetV2 o EfficientNet ligera como experimento.
- Exportar a TensorFlow.js solo después de evaluación independiente y pruebas en dispositivos.
- Inferencia local en navegador; ninguna foto se transmite por defecto.
- Seis clases iniciales: cuarzo, calcita, yeso, halita, moscovita y biotita (grupo), más «otras / no clasificable».

## Datos y licencias
Cada foto debe pertenecer a un ejemplar físico identificado y revisado. Registrar sample_id, class_id, fotógrafo, licencia, atribución, URL fuente, vista, iluminación, fondo, estado de muestra y revisor. No entrenar con imágenes sin derechos claros ni etiquetas no verificadas.

Todas las vistas del mismo ejemplar deben permanecer en una sola partición. Separar entrenamiento, validación y prueba por ejemplares, no por archivos. Incluir ejemplares de procedencia distinta y muestras fuera de las seis clases.

## Evaluación y rechazo
Medir precisión, recall y F1 por clase, matriz de confusión, tasa de rechazo y rendimiento fuera de distribución. No mostrar porcentaje de probabilidad. El clasificador debe abstenerse ante imágenes borrosas, muestras no reconocibles o clases no admitidas.

## Integración multimodal
La salida visual será una pista adicional. Fusionar puntuaciones solo tras validar una regla en un conjunto reservado. Si imagen y cuestionario discrepan, mostrar la discrepancia y pedir otra vista o revisión humana; no forzar un nombre.

## Privacidad
La fase 1 usa URL.createObjectURL y no hace solicitudes de subida. Si se añade servidor, publicar finalidad, base legal, retención, borrado, controles de acceso y ubicación del almacenamiento antes de activarlo. Nunca incluir claves API en JavaScript público.

## Hitos
1. Reunir fotos propias y revisar permisos.
2. Verificar etiquetas con fuente y revisor.
3. Auditar duplicados, equilibrio y particiones por ejemplar.
4. Entrenar y evaluar un baseline.
5. Validar rechazo de «otras» y calibración.
6. Exportar a TensorFlow.js y probar rendimiento.
7. Integrar como pista junto al cuestionario, con revisión humana.

**No anunciar exactitud ni activar clasificación automática hasta completar la evaluación.**
