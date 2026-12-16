# OQTHERA · IA paleontológica: plan de desarrollo y validación

## Estado real

La web todavía no dispone de un modelo paleontológico entrenado y validado. No debe mostrar porcentajes de acierto ni presentar una sugerencia automática como identificación científica. La ficha y las herramientas de archivo sirven para documentar observaciones; no son un clasificador.

## Alcance de la primera versión

El futuro módulo analizará fotografías como ayuda para ordenar hipótesis, no para certificar ejemplares. La salida deberá incluir:
- Grupo amplio candidato (por ejemplo, ammonoideos, trilobites, equinodermos, vertebrados, plantas fósiles, icnofósiles o microfósiles), solo cuando exista evidencia visual suficiente.
- Rasgos visibles que sustentan la sugerencia y rasgos que no pueden observarse.
- Alternativas plausibles y explicación de la incertidumbre.
- Campos separados para edad propuesta, contexto estratigráfico y procedencia; la IA no inferirá estos datos desde una fotografía.
- Estado explícito: sin datos suficientes / hipótesis orientativa / revisión bibliográfica / revisión experta.

## Datos necesarios antes de entrenar

1. Colección de imágenes con permiso de uso y licencia documentada.
2. Etiquetas revisadas por especialistas y referencias bibliográficas trazables.
3. Identificador de ejemplar físico o lote para agrupar imágenes del mismo espécimen.
4. Metadatos de escala, vista, preservación, preparación, localidad general y contexto, cuando estén disponibles y se puedan publicar.
5. Clases equilibradas y clase «otros / no clasificable».
6. División de entrenamiento, validación y prueba por ejemplar físico, nunca por fotografía, para evitar que imágenes del mismo fósil aparezcan en varios conjuntos.
7. Evaluación por clase, matriz de confusión, calibración, pruebas con imágenes fuera de distribución y revisión independiente.

Como objetivo inicial de ingeniería se buscarán al menos 50 ejemplares físicos distintos por clase antes de experimentar; no es una garantía de suficiencia científica ni sustituye el análisis de diversidad, sesgo y calidad de etiquetas. Las clases raras o visualmente ambiguas requerirán más datos o quedarán fuera del alcance inicial.

## Fuentes y procedencia

Priorizar museos, universidades, colecciones públicas, artículos científicos y repositorios con licencia explícita. No copiar fotografías de webs divulgativas ni entrenar con imágenes sin autorización. Mantener autor, institución, URL de origen, licencia, fecha de consulta y hash de cada archivo.

## Límites de seguridad y patrimonio

- No recomendar extracción, excavación, limpieza ni manipulación de fósiles.
- No publicar coordenadas exactas de yacimientos sensibles.
- No atribuir una edad geológica, formación o procedencia a partir de una foto aislada.
- La validación taxonómica y estratigráfica corresponde a personal competente.
- Un modelo no sustituye permisos, normativa de patrimonio ni el criterio de un museo o especialista.

## Activación

El módulo solo podrá pasar a «identificación experimental» cuando exista un conjunto de datos autorizado, evaluación reproducible y un servicio de inferencia desplegado. Hasta entonces, la interfaz debe decir claramente «modelo no disponible / en preparación».
