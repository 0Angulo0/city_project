# TC2008B: Modelación de una ciudad

El reto consiste en proponer una solución al problema de movilidad urbana en México, mediante un enfoque que reduzca la congestión vehicular al simular de manera gráfica el tráfico, representando la salida de un sistema multiagentes.

Imagina una solución que implemente una de las siguientes estrategias de ejemplo:

- Controlar y asignar los espacios de estacionamiento disponibles en una zona de la ciudad, evitando así que los autos estén dando vueltas para encontrar estacionamiento.
- Compartir tu vehículo con otras personas. Al aumentar la ocupación de los vehículos, se reduciría el número de vehículos en las calles.
- Tomar las rutas menos congestionadas. Quizás no las más cortas, pero sí las rutas con menos tráfico. Más movilidad, menos consumo, menos contaminación.
- Que los semáforos coordinen sus tiempos y, así, reduzcan la congestión de un cruce. O, quizás, indicar en qué momento un vehículo va a cruzar una intersección para que el semáforo pueda determinar el momento y la duración de la luz verde.

Con base en el código de la clase: https://github.com/octavio-navarro/TC2008B

---

## Hecho por:
- Daniela Angulo
- Uriel Anzures

## 📋 Contenido

1. [Estructura del repositorio](#estructura-del-repositorio)
2. [Correr con Docker (forma rápida)](#correr-con-docker-forma-rápida)
3. [Concurso](#concurso)
4. [Correr sin Docker](#correr-sin-docker)
5. [Referencias](#referencias)
6. [Licencia](#licencia)

---

## Estructura del repositorio

Sigue la plantilla del profe: un `Backend` y un `Frontend`, cada uno con su `Dockerfile`, y un `docker-compose.yml` que levanta los dos.

* **📄 [docker-compose.yml](./docker-compose.yml)**: levanta el backend (puerto 8585) y el frontend (puerto 5173). Aquí se configuran los datos del concurso.
* **📂 [Backend](./Backend)**: modelo de la ciudad en Mesa y servidor en Flask (Python).
    * `Dockerfile`, `requirements.txt`: imagen de Python con las librerías que usa el backend.
    * **📂 [city_files](./Backend/city_files)**: mapas de la ciudad (2021 a 2025), descritos por `mapDictionary.json`. Por defecto se usa `2025_base.txt`.
    * **📂 [traffic_base](./Backend/traffic_base)**: el modelo.
        * `model.py`: la ciudad; lee el mapa, crea los agentes, saca coches de las esquinas y lleva las métricas y la matriz de transiciones.
        * `agent.py`: semáforos, calles, edificios y destinos.
        * `car.py`: el coche, con arquitectura de subsunción.
        * `graph.py`: la matriz de estados S con los movimientos permitidos en las calles.
        * `dstar_lite.py`: el algoritmo D* Lite con el que cada coche calcula y repara su ruta.
    * **📂 [server](./Backend/server)**: `city_server.py`, el servidor que conecta el modelo con WebGL y manda los resultados al concurso.
    * **📂 [tests](./Backend/tests)**: pruebas del mapa (`test_map.py`), de los coches (`test_cars.py`) y de los semáforos (`test_lights.py`). HECHOS CON AYUDA DE IA PARA REVISAR PROBLEMAS EN EL CÓDIGO
* **📂 [Frontend](./Frontend)**: visualización 3D en WebGL (Vite).
    * `Dockerfile`: imagen de Node que sirve la página con Vite.
    * `city.html`, `city.js`, `edificios.js`: página y código del cliente.
    * **📂 [libs](./Frontend/libs)**: librerías de matrices, cámara, luces, objetos 3D y carga de modelos OBJ.
    * **📂 [assets](./Frontend/assets)**: shaders, modelos 3D (de la clase de gráficas) y texturas.

---

## Correr con Docker (forma rápida)

Solo se necesita **Docker** con Docker Compose ([Descargar Docker](https://docs.docker.com/get-docker/)). No hace falta instalar Python ni Node.

Desde la carpeta principal del repositorio:

```bash
docker compose up --build
```

La primera vez tarda unos minutos porque descarga e instala todo. Cuando termine:

* **Abrir en el navegador:** [http://localhost:5173/city.html](http://localhost:5173/city.html)
* El servidor queda en [http://localhost:8585](http://localhost:8585) (solo manda datos, no es una página).

Para pararlo: `Ctrl+C`, y luego `docker compose down`.

**Controles de la página**

* **Flechas:** giran la cámara.
* **W A S D:** mueven la cámara.
* **+ / -:** zoom.
* **Menú de la derecha:** velocidad de la animación, pausa, cada cuántos steps salen coches y cuántos por esquina, y el ciclo de día y noche.

Al abrir (o recargar) la página la simulación se reinicia desde el step 0.

---

## Concurso

Mientras corre la simulación, el backend manda sus resultados a la página del concurso del profe **cada 50 steps** y **una vez más cuando la simulación se detiene**:

| Campo | Qué es |
|---|---|
| `year`, `classroom`, `name` | Año, salón y nombre del equipo |
| `current_cars` | Coches que siguen en el mapa |
| `total_arrived` | Coches que llegaron a su destino |
| `total_spawned` | Coches que se crearon en total |

Todo se configura en `docker-compose.yml`, en `environment` del `backend` (sin tocar el código):

| Variable | Qué es | Valor actual |
|---|---|---|
| `CONCURSO_URL` | Dirección del API del concurso | `http://host.docker.internal:5000/api/` |
| `CONCURSO_ENDPOINT` | `validate_attempt` solo prueba la conexión; `attempt` registra el resultado | `validate_attempt` |
| `CONCURSO_YEAR` | Año | `2025` |
| `CONCURSO_CLASSROOM` | Salón | `0` |
| `CONCURSO_EQUIPO` | Nombre del equipo | `Equipo` |

> Dentro de Docker, `localhost` es el propio contenedor. Por eso, si el concurso corre en la misma computadora se usa `host.docker.internal`. Si corre en otra (la del profe), se pone su dirección, por ejemplo `http://10.0.0.5:5000/api/`.

Para probar la conexión en cualquier momento, abrir [http://localhost:8585/reportar](http://localhost:8585/reportar): manda los números del momento y muestra lo que contestó el concurso. Si el concurso no está prendido, el servidor solo avisa y la simulación sigue.

---

## Correr sin Docker

### Requisitos

* **Python 3.12+**: [Descargar Python](https://www.python.org/downloads/)
* **Node.js 20.19+** (trae `npm` y `npx`): [Descargar Node.js](https://nodejs.org/)
* **Git**: [Descargar Git](https://git-scm.com/downloads)

### Instalación (solo una vez)

```bash
git clone https://github.com/0Angulo0/city_project.git
cd city_project
python -m venv .agents
```

Activar el entorno:

* **Windows (PowerShell):** `.\.agents\Scripts\Activate`
* **Windows (CMD):** `.\.agents\Scripts\activate.bat`
* **macOS / Linux:** `source .agents/bin/activate`

*Sabrás que el entorno está activo cuando veas `(.agents)` al inicio de la línea de comandos.*

```bash
pip install -r Backend/requirements.txt
cd Frontend
npm i
cd ..
```

### Correr

Se necesitan **dos terminales abiertas al mismo tiempo**.

**Terminal 1: el backend** (con el entorno `.agents` activo)

```bash
cd Backend
python -m server.city_server
```

Debe aparecer `servidor en http://localhost:8585`. Hay que dejar esta terminal abierta.

> Se corre desde `Backend` con `python -m` (y no con `python server/city_server.py`) para que Python encuentre `traffic_base` y los mapas de `city_files`.

Opciones (todas son opcionales):

| Opción | Qué hace | Valor por defecto |
|---|---|---|
| `--puerto` | Puerto del servidor | `8585` |
| `--mapa` | Archivo del mapa | `city_files/2025_base.txt` |
| `--semilla` | Semilla del azar (destinos de los coches) | `42` |
| `--intervaloCoches` | Cada cuántos steps salen coches nuevos de las esquinas | `10` |

Por ejemplo: `python -m server.city_server --mapa city_files/2022_base.txt --semilla 7`. Con `--help` se ven todas.

> Si se cambia el puerto, también hay que cambiarlo en `Frontend/city.js` (`const servidor`).

Sin Docker, los datos del concurso se cambian con variables de entorno antes del comando, por ejemplo en Linux/macOS:

```bash
CONCURSO_EQUIPO="Equipo 1" CONCURSO_CLASSROOM=301 python -m server.city_server
```

**Terminal 2: el frontend**

```bash
cd Frontend
npx vite
```

**Abrir en el navegador:** [http://localhost:5173/city.html](http://localhost:5173/city.html)

### Pruebas

Con el entorno `.agents` activo, desde `Backend`:

```bash
python -m tests.test_map      # el mapa y la matriz de estados
python -m tests.test_cars     # los coches llegan sin chocar (tarda unos 15 s)
python -m tests.test_lights   # nunca hay verdes cruzados en una intersección
```

Cada una termina con `Resultado: TODO BIEN` si pasó.

### Problemas comunes

* **`Not Found` en `http://localhost:8585/`:** el servidor no es una página, solo manda datos. La simulación se ve en `http://localhost:5173/city.html`.
* **La página dice "no se pudo conectar con city_server.py":** falta prender el backend.
* **`Port 8585 is in use` / Vite abre en otro puerto:** ya hay un servidor o un Vite prendido (o los contenedores de Docker). Hay que cerrarlo con `Ctrl+C` o `docker compose down`.
* **`ModuleNotFoundError: No module named 'traffic_base'`:** se corrió desde otra carpeta que no es `Backend`, o sin `python -m`.
* **`Concurso: no se pudo conectar`:** la página del concurso no está prendida o `CONCURSO_URL` está mal. La simulación sigue funcionando.

---

## Referencias

  * **Mesa**: [Documentación oficial](https://mesa.readthedocs.io/en/stable/index.html)
  * **Flask**: [Guía de usuario](https://flask.palletsprojects.com/en/3.0.x/)

---

## Licencia

Este proyecto está bajo la [Licencia MIT](./LICENSE).
