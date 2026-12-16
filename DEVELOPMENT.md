# OQTHERA — guía de desarrollo

## Estado
- Sitio web estático publicado con GitHub Pages.
- Catálogo propio servido como JSON versionado en `data/minerals.json` (`/data/minerals.json`); no consulta Mindat ni otra API externa en tiempo de ejecución.
- Catálogo educativo inicial y guía de propiedades basada en reglas.
- La identificación visual se procesa localmente en el servidor OQTHERA con Ollama y un modelo de visión descargado antes del uso offline. NOK IA y MAR AI son perfiles de análisis; el modelo base no está entrenado por OQTHERA.
- Protocolo de dataset y manifiesto CSV preparados.
- No hay todavía imágenes registradas, modelo entrenado ni métricas.
- La conexión/API de Mindat queda expresamente fuera de este trabajo hasta decidir condiciones y permisos.

## Archivos importantes
- `index.html`, `styles.css`, `app.js`: web.
- `data/minerals.json`: fuente propia de datos del catálogo, expuesta como endpoint JSON estático de solo lectura.
- `assets/oqthera-emblem.svg`: emblema horizontal.
- `assets/oqthera-mark.svg`: símbolo compacto para navegación.
- `AI_DATASET_PROTOCOL.md`: protocolo científico del conjunto.
- `data/mineral-classes.json`: seis clases iniciales.
- `data/image_manifest.csv`: registro de fotografías y ejemplares.
- `DATA_COLLECTION_CHECKLIST.md`: control de calidad y derechos.
- `scripts/validate_dataset.py`: revisión de consistencia del manifiesto.
- `scripts/split_dataset.py`: partición reproducible por ejemplar físico.

## Flujo recomendado
1. Revisar el protocolo y confirmar el alcance.
2. Recopilar imágenes con licencia compatible y etiqueta verificable.
3. Registrar todas las vistas de una pieza con el mismo `sample_id`.
4. Marcar `review_status=verified` solo después de la revisión.
5. Ejecutar `python scripts/split_dataset.py`.
6. Ejecutar `python scripts/validate_dataset.py`.
7. Revisar manualmente el reparto y los posibles duplicados.
8. Diseñar y entrenar el modelo solo cuando el conjunto sea suficiente y equilibrado.

Los scripts ayudan a detectar errores de organización, pero no certifican la identificación mineralógica ni los derechos de autor.

## Banco visual y entrenamiento experimental
- `commons-gallery.js`: buscador de candidatos en Wikimedia Commons, con metadatos de autoría/licencia y exportación CSV para revisión. Los candidatos no se marcan como verificados.
- `ml/train.py`: pipeline experimental de transfer learning con MobileNetV2; requiere imágenes locales revisadas y particionadas.
- `requirements-ml.txt`: dependencias para el entrenamiento.
- `ml/README.md`: instrucciones y límites del experimento.
- `identificacion-visual.html`, `identificacion-visual.js`: experiencia de identificación por foto.
- `gateway-config.js`: usa el mismo origen del servidor local; no debe contener secretos.
- `gateway/main.py`: sirve la web, valida y guarda temporalmente imágenes, gestiona la cola SQLite y ejecuta tareas con Ollama.

La API de Commons expone metadatos de cada archivo, pero la licencia debe comprobarse en su página original; los archivos pueden tener condiciones distintas. El buscador no descarga ni incorpora imágenes automáticamente al entrenamiento.

## Catálogo/API propia v1
- Endpoint público de solo lectura: `https://pnmonja.github.io/GEOAI/data/minerals.json`.
- Versión del formato: `api_version: v1`; versión inicial del conjunto: `0.1.0-draft`.
- Los registros incluyen identificador, tipo, fórmula, propiedades, descripción, confusiones, estado de revisión y referencias.
- `review_status=pending` significa que la ficha todavía no ha superado una auditoría documental. No debe mostrarse como dato verificado.
- GitHub Pages sirve archivos estáticos: esto es una API de lectura estática, no un servidor dinámico. Para búsquedas avanzadas, autenticación, escritura o límites por usuario hará falta un backend propio.
- No se necesita clave de Mindat y no se realizan peticiones a Mindat desde la aplicación. Las fuentes externas podrán consultarse manualmente para documentar y verificar cada ficha, respetando licencias y atribución.

## Identificación por foto
- La página selecciona NOK IA (rocas/minerales) o MAR AI (plantas) y pide solo una fotografía.
- El navegador previsualiza la foto. El servidor local la guarda solo mientras está en cola, la procesa con Ollama y elimina el archivo al terminar; el resultado queda en SQLite hasta 30 días.
- El navegador puede guardar hasta 50 resultados (sin imágenes) durante 30 días para consultarlos offline en ese dispositivo.
- La cola admite hasta 256 tareas por defecto y devuelve un error controlado al llenarse. Uvicorn puede mantener más de 100 conexiones ligeras; el número de análisis por minuto depende del hardware y de la configuración de Ollama.
- El modelo predeterminado es Gemma 3 4B (visión), descargado una vez con Ollama. Tras instalarlo, el análisis no necesita Internet, pero sí conexión al servidor local.
- La respuesta es una sugerencia visual, no una identificación científica validada. El clasificador experimental local de minerales sigue desactivado sin datos revisados.
