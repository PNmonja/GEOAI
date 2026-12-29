# OQTHERA — servidor local

Servidor autoalojado que entrega la web, mantiene una cola SQLite acotada y ejecuta los perfiles NOK IA (rocas/minerales), TURK IA (plantas) y ALEMÁN IA (fósiles) con Ollama en la misma máquina. No requiere una plataforma de alojamiento externa, claves de IA en el navegador ni conexión a Internet durante la inferencia. Las búsquedas opcionales de Mindat siguen requiriendo su token y conexión.

## Requisitos

- Python 3.11 o posterior.
- Ollama instalado en el servidor.
- Un modelo de visión instalado localmente. Configuración inicial: `gemma3:4b` para ambos perfiles.
- Espacio libre para modelos, datos, subidas pendientes y copias.

La primera descarga del modelo necesita Internet. Descárgalo antes de operar offline:

```bash
OLLAMA_HOST=127.0.0.1:11434 ollama serve
# En otra terminal:
OLLAMA_HOST=127.0.0.1:11434 ollama pull gemma3:4b
```

## Arranque local

```bash
cd gateway
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
bash run-local.sh
```

Abre `http://localhost:8000/GEOAI/` en el servidor o `http://IP-DEL-SERVIDOR:8000/GEOAI/` desde la red local. El estado está en `/api/v1/ai/status`; la API administrativa local, en `/docs`.

El servidor escucha en la red local para que se conecten móviles. No lo expongas directamente a Internet: usa el cortafuegos para permitir solo la LAN. Para instalar la PWA en móviles fuera de `localhost`, sirve la web con HTTPS mediante un certificado de confianza para los dispositivos.
`run-local.sh` fija Ollama a `127.0.0.1:11434`; si el puerto ya lo ocupa una instancia externa, el script falla en vez de asumir que esa instancia es privada. En el gateway, Ollama no se configura con un host remoto.

Con HTTPS, configura los certificados en Uvicorn para que la PWA y sus resultados offline estén disponibles en móviles:

```bash
uvicorn main:app --host 0.0.0.0 --port 8443 --workers 1 --limit-concurrency 512 --backlog 1024 \
  --ssl-keyfile /ruta/privada/oqthera.key --ssl-certfile /ruta/privada/oqthera.crt
```

El certificado debe ser válido para el nombre local que usarán los móviles; confía en la autoridad certificadora del servidor desde esos dispositivos.

## Configuración

`gateway/.env.example` documenta las variables. Las principales:

- `OLLAMA_BASE_URL=http://127.0.0.1:11434`: Ollama local; no acepta un servicio remoto.
- `OLLAMA_GEO_MODEL=gemma3:4b`, `OLLAMA_BOTANIC_MODEL=gemma3:4b` y `OLLAMA_FOSSIL_MODEL=gemma3:4b`: modelos por perfil. Puedes usar modelos distintos ya instalados.
- `AI_WORKERS=1`: análisis simultáneos. Auméntalo solo si la memoria/GPU lo soportan.
- `MAX_QUEUED_JOBS=256`: capacidad máxima en disco; llena la cola, el servidor responde con error controlado y no acepta más imágenes.
- `MAX_AI_REQUESTS_PER_WINDOW=120`: solicitudes de imagen por minuto y dirección IP; los clientes que comparten IP también comparten el límite.
- `OQTHERA_DATA_DIR`: directorio local para SQLite y fotografías temporales. Debe estar fuera de la carpeta pública y tener permisos restringidos.
- `ALLOWED_ORIGINS`: orígenes HTTPS exactos permitidos si la web se sirve desde otro origen. La instalación recomendada sirve la web y API desde el mismo origen.

NOK IA, TURK IA y ALEMÁN IA son perfiles de instrucciones, no modelos especializados entrenados por OQTHERA. Por defecto los tres perfiles usan Gemma 3 4B, un modelo general con visión. Los resultados son orientativos y requieren contraste humano.

## Cola, almacenamiento y concurrencia

- El endpoint de imagen transmite el archivo como flujo al disco; valida el tipo y firma, con máximo 8 MB.
- SQLite usa WAL y transacciones para reservar tareas sin superar la capacidad de cola, incluso con solicitudes simultáneas.
- Las imágenes permanecen solo mientras están pendientes/en proceso y se borran al completar o fallar. Un reinicio reencola trabajos que estaban procesándose.
- El resultado y el estado se conservan hasta 30 días; el navegador puede guardar hasta 50 resultados sin imagen para consulta offline.
- Uvicorn puede mantener más de 100 conexiones ligeras, consultar estados y recibir trabajos. La cola evita ejecutar cientos de inferencias al mismo tiempo; el rendimiento real de análisis depende de CPU, RAM, GPU y modelo. Monitoriza `/api/v1/ai/status` para ver cola, tareas por estado, modelos, trabajadores y espacio libre, además de los logs.
- Usa una sola instancia de Ollama al inicio. Varias réplicas o servidores requieren almacenamiento/cola compartidos y no se habilitan automáticamente.

“Más de 100 conectados” no significa 100 análisis terminados en paralelo: el trabajo pesado queda en cola. Prueba carga en el hardware que se vaya a usar y ajusta `AI_WORKERS` y `MAX_QUEUED_JOBS` con margen de disco/RAM.

## Resultados de validación local

En el entorno de desarrollo se comprobaron 150 peticiones HTTP simultáneas a salud, estado y página estática: las 150 respondieron correctamente. La prueba no cargó ni ejecutó una imagen, porque Ollama y el modelo no están instalados aquí; por tanto, no establece rendimiento en inferencia ni valida 100 análisis simultáneos. Las pruebas automatizadas verifican la cota de cola con 150 reservas concurrentes, recuperación de tareas y restauración SQLite.

## Copias de seguridad

La base de datos contiene resultados, no fotos ya procesadas. Las tareas pendientes y sus imágenes no se incluyen en las copias:

```bash
python backup.py
```

Programa el comando con `cron` o el planificador del sistema y guarda copias en otro disco protegido. El script conserva 30 días de copias locales. Para restaurar, detén el servidor y ejecuta `python backup.py restore /ruta/a/la/copia.sqlite3`; valida la copia y reemplaza la base de datos de forma atómica. Haz una copia de la base actual antes de sustituirla y prueba la restauración periódicamente; una copia en el mismo disco no protege contra la pérdida de ese disco.

## Seguridad y operación

- Mantén Ollama en `127.0.0.1`; el gateway rechaza URLs de modelos remotos.
- Ejecuta el servicio con un usuario sin privilegios y limita el puerto 8000 a tu red local.
- El límite por dirección IP es una defensa básica; no sustituye el cortafuegos ni una prueba de carga.
- Las imágenes son datos privados: protege `OQTHERA_DATA_DIR`, sus copias y los logs.
- No uses una identificación visual para determinar toxicidad, comestibilidad, uso medicinal o seguridad.
