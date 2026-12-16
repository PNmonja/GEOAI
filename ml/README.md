# Entrenamiento experimental (no ejecutar hasta tener dataset revisado)

1. Reúne imágenes propias o reutilizables y revisa una por una su licencia y atribución.
2. Completa `data/image_manifest.csv`. Cada pieza física debe tener un `sample_id` estable.
3. Marca `review_status=verified` solo tras revisión científica y legal.
4. Ejecuta `python scripts/split_dataset.py` para asignar particiones por ejemplar.
5. Ejecuta `python scripts/validate_dataset.py` y corrige todos los errores.
6. Instala dependencias: `pip install -r requirements-ml.txt`.
7. Ejecuta: `python ml/train.py`.

El entrenamiento usa MobileNetV2 preentrenada como extractor congelado y una cabeza clasificadora de siete clases (seis minerales y una clase de rechazo «Otros / no clasificable»). La fase visual inicial contempla seis clases minerales y una clase explícita «Otros / no clasificable» para enseñar al modelo a rechazar imágenes fuera de alcance. No se debe entrenar solo con seis minerales: esa clase de rechazo es obligatoria. La fase visual no se amplía a nuevas especies hasta reunir suficientes ejemplares revisados por clase. El cuestionario web sí registra ocho variables observables (brillo, raya opcional, marca observada, exfoliación/fractura, color, transparencia, hábito cristalino y magnetismo observado); estas variables no son etiquetas de imagen ni sustituyen el entrenamiento. Es un experimento inicial, no un sistema de identificación mineralógica validado. Exige al menos veinte ejemplares físicos distintos de entrenamiento por clase y las seis clases en entrenamiento y validación. Una evaluación fiable necesita bastantes más ejemplares, variedad de colecciones y una prueba externa independiente.

El informe contiene precisión, recall, F1 y matriz de confusión por clase. No implementa calibración de confianza ni rechazo automático de imágenes fuera de categoría. No se debe mostrar al público como certeza ni usar para decisiones profesionales.


## Exportación para la web

Tras completar el manifiesto, el entrenamiento y la evaluación, instala opcionalmente `tensorflowjs` en el entorno de entrenamiento para exportar el modelo a `modelo/`. La página carga `modelo/model.json` y `modelo/metadata.json` desde el mismo origen. No copies un modelo no evaluado al directorio público. Actualmente el manifiesto del proyecto registra cero imágenes verificadas y `model_trained=false`: el clasificador visual permanece desactivado hasta que existan datos suficientes y una evaluación externa adecuada.
