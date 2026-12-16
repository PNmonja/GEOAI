# OQTHERA — ampliación de Botánica y Paleontología

## Botánica
- Registro general: morfología, anatomía, fisiología, reproducción, sistemática, ecología, biogeografía, conservación, paleobotánica y trabajo de campo.
- Ficha JSON local para observaciones. No se transmite a un servidor.
- Identificación visual conectada a Pl@ntNet API v2. La API requiere una clave de desarrollador; se solicita en la interfaz y se mantiene solo en memoria del formulario, sin persistencia local.
- El resultado muestra hasta cinco candidatos y su puntuación original. No se transforma la puntuación en probabilidad ni se presenta como certeza.
- La integración directa desde el navegador expone la clave durante la sesión al propio navegador y puede estar limitada por CORS/cuotas del proveedor. Para uso público se recomienda proxy backend con secreto en variables de entorno, límites de uso y política de privacidad.

## Paleontología
- Archivo general: tipos de fósiles, tafonomía, tiempo geológico, paleobiología, paleoecología, diversidad, estratigrafía, métodos, patrimonio, ficha y control de calidad.
- La guía no crea registros de ejemplares ni asigna taxones/edades sin evidencias.
- Protección: no extraer, excavar, manipular ni publicar coordenadas sensibles.

## Límites
- El contenido es educativo y debe revisarse con fuentes científicas y especialistas.
- La identificación botánica automática no sirve para decidir comestibilidad, toxicidad o uso medicinal.
- Las fichas descargadas permanecen en el dispositivo; no existe sincronización central en esta entrega.
