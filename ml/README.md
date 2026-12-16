# Entrenamiento experimental (no ejecutar hasta tener dataset revisado)

1. Reúne imágenes propias o reutilizables y revisa una por una su licencia y atribución.
2. Completa `data/image_manifest.csv`. Cada pieza física debe tener un `sample_id` estable.
3. Marca `review_status=verified` solo tras revisión científica y legal.
4. Ejecuta `python scripts/split_dataset.py` para asignar particiones por ejemplar.
5. Ejecuta `python scripts/validate_dataset.py` y corrige todos los errores.
6. Instala dependencias: `python -m pip install -r requirements-ml.txt`.
7. Ejecuta: `python ml/train.py`.

El entrenamiento usa MobileNetV2 preentrenada como extractor congelado y una cabeza clasificadora de siete clases (seis minerales y una clase de rechazo «Otros / no clasificable»). La fase visual inicial contempla seis clases minerales y una clase explícita «Otros / no clasificable» para enseñar al modelo a rechazar imágenes fuera de alcance. No se debe entrenar solo con seis minerales: esa clase de rechazo es obligatoria. La fase visual no se amplía a nuevas especies hasta reunir suficientes ejemplares revisados por clase. El cuestionario web sí registra ocho variables observables (brillo, raya opcional, marca observada, exfoliación/fractura, color, transparencia, hábito cristalino y magnetismo observado); estas variables no son etiquetas de imagen ni sustituyen el entrenamiento. Es un experimento inicial, no un sistema de identificación mineralógica validado. Exige al menos veinte ejemplares físicos distintos de entrenamiento por clase y las siete clases en entrenamiento, validación y prueba. Una evaluación fiable necesita bastantes más ejemplares, variedad de colecciones y una prueba externa independiente.

La exportación TensorFlow.js genera `modelo/model.json` y `modelo/metadata.json` con el preprocesamiento exacto que utiliza `app.js` (MobileNetV2, píxeles normalizados a [-1, 1]). La web carga el modelo con `tf.loadLayersModel`; no usa el formato Teachable Machine. El informe contiene precisión, recall, F1 y matriz de confusión por clase. No implementa calibración de confianza ni rechazo automático de imágenes fuera de categoría. No se debe mostrar al público como certeza ni usar para decisiones profesionales.


## Exportación para la web

Tras completar el manifiesto, el entrenamiento y la evaluación, instala opcionalmente `tensorflowjs` en el entorno de entrenamiento para exportar el modelo a `modelo/`. La página carga `modelo/model.json` y `modelo/metadata.json` desde el mismo origen. No copies un modelo no evaluado al directorio público. Actualmente el manifiesto del proyecto registra cero imágenes verificadas y `model_trained=false`: el clasificador visual permanece desactivado hasta que existan datos suficientes y una evaluación externa adecuada.


## Recopilación acelerada desde Wikimedia Commons

1. En la sección «Banco visual» de la web busca cada clase y añade candidatos.
2. Exporta el CSV de revisión.
3. En tu ordenador ejecuta: `python scripts/download_commons_candidates.py oqthera-candidatos-pendientes.csv`.
4. El script descarga solo archivos de Wikimedia Commons con licencias de reutilización admitidas (CC0, dominio público, CC BY y CC BY-SA), guarda metadatos y SHA-256 y añade filas `pending` al manifiesto.
5. Revisa cada muestra con una fuente mineralógica fiable. Agrupa las distintas vistas del mismo ejemplar bajo el mismo `sample_id`. Solo tras esa revisión puede cambiarse a `verified`.
6. Ejecuta `python scripts/validate_dataset.py`, después `python scripts/split_dataset.py` y vuelve a validar.
7. Entrena con `python ml/train.py`. No se publica el modelo hasta revisar la matriz de confusión y el comportamiento de rechazo.

No se deben etiquetar como cuarzo, calcita u otra especie solo por el texto de una foto. Una página de Commons es una fuente de derechos y atribución, no una determinación mineralógica. Las imágenes candidatas no se convierten automáticamente en datos de entrenamiento.


## Alcance del clasificador frente al catálogo

El catálogo mineralógico puede contener más especies que el clasificador visual. En esta fase el modelo solo contempla Cuarzo (MIN-001), Calcita (MIN-002), Yeso (MIN-003), Halita (MIN-004), Moscovita (MIN-005), Biotita (MIN-006) y «Otros / no clasificable» (OTHER-000). Las especies añadidas al catálogo (por ejemplo, fluorita, pirita, hematita, magnetita, aragonito, barita, galena, goethita, azurita, malaquita, apatito, granate y turmalina) no son clases entrenables en esta versión: si se amplía el modelo, habrá que reunir datos independientes y suficientes para cada nueva clase, actualizar el esquema, dividir por ejemplar físico y evaluar de nuevo. Hasta entonces deben quedar fuera del alcance del clasificador y no se deben forzar a una de las seis clases existentes.

## Estado real del dataset

El manifiesto `data/image_manifest.csv` se inicia vacío. Las fotografías ilustrativas de las fichas y las galerías de rutas/paleontología no se copian al conjunto de entrenamiento. Solo se incorporan candidatos mediante el banco visual y el importador, quedan como `pending`, y requieren comprobación de identidad, ejemplar físico, derechos, atribución, calidad y duplicados. La web no debe afirmar que el modelo está entrenado mientras `model_trained` sea `false`.
