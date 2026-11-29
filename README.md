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
2. [Requisitos previos](#requisitos-previos)
3. [Instalación y configuración](#instalación-y-configuración)
4. [Cómo correr la simulación](#cómo-correr-la-simulación)
5. [Referencias](#referencias)
6. [Licencia](#licencia)

---

## Estructura del repositorio

Todo se corre desde la carpeta principal del repositorio.

* **📂 [city_files](./city_files)**: mapas de la ciudad (2021 a 2025), descritos por `mapDictionary.json`. Por defecto se usa `2025_base.txt`.
* **📂 [traffic_base](./traffic_base)**: modelo de la ciudad en Mesa (Python).
    * `model.py`: la ciudad; lee el mapa, crea los agentes y saca coches nuevos cada 10 steps.
    * `agent.py`: semáforos, calles, edificios y destinos.
    * `car.py`: el coche, con arquitectura de subsunción.
    * `graph.py`: la matriz de estados S con los movimientos permitidos en las calles.
    * `dstar_lite.py`: el algoritmo D* Lite con el que cada coche calcula y repara su ruta.
* **📂 [server](./server)**
    * `city_server.py`: servidor en Flask que conecta el modelo de Mesa con WebGL.
    * `server.py`: vista 2D del modelo con Solara (la del código base).
* **📂 [tests](./tests)**: pruebas del mapa (`test_map.py`), de los coches (`test_cars.py`) y de los semáforos (`test_lights.py`). HECHOS CON AYUDA DE IA PARA REVISAR PROBLEMAS EN EL CÓDIGO
* **📂 [visualizacion](./visualizacion)**: visualización 3D en WebGL.
    * `city.html`, `city.js`: página y código del cliente.
    * **📂 [libs](./visualizacion/libs)**: librerías de matrices, cámara, luces, objetos 3D y carga de modelos OBJ.
    * **📂 [assets](./visualizacion/assets)**: shaders y texturas.

---

## Requisitos previos

Antes de configurar el entorno, asegúrate de tener instalado lo siguiente:

* **Python 3.13+**: [Descargar Python](https://www.python.org/downloads/)
* **Node.js** (trae `npm` y `npx`, se usan para la visualización): [Descargar Node.js](https://nodejs.org/)
* **Git**: [Descargar Git](https://git-scm.com/downloads)

---

## Instalación y configuración

Recomendamos usar un entorno virtual de Python para manejar las dependencias. Así el proyecto queda aislado de otros proyectos de Python en tu sistema.

### 1. Clonar el repositorio

```bash
git clone https://github.com/0Angulo0/city_project.git
cd city_project
```

### 2. Crear el entorno virtual

Crea un entorno virtual llamado `.agents`:

**Windows / macOS / Linux:**

```bash
python -m venv .agents
```

### 3. Activar el entorno

**Windows (PowerShell):**

```powershell
.\.agents\Scripts\Activate
```

**Windows (Símbolo del sistema / CMD):**

```cmd
.\.agents\Scripts\activate.bat
```

**macOS / Linux:**

```bash
source .agents/bin/activate
```

*Sabrás que el entorno está activo cuando veas `(.agents)` al inicio de la línea de comandos.*

### 4. Instalar las dependencias

Con el entorno activo, instala los paquetes necesarios.

**Opción A: Con el archivo de requerimientos (recomendada)**

```bash
pip install -r requirements.txt
```

**Opción B: Instalación manual**

Si prefieres instalar los paquetes a mano, ejecuta:

```bash
pip install -U "mesa[all]"
pip install flask flask_cors
```

### 5. Instalar las dependencias de la visualización

Solo se hace una vez:

```bash
cd visualizacion
npm i
cd ..
```

---

## Cómo correr la simulación

Se necesitan **dos terminales abiertas al mismo tiempo**, las dos en la carpeta principal del repositorio.

**Terminal 1: el servidor (modelo de Mesa)**

Con el entorno `.agents` activo:

```bash
python -m server.city_server
```

Debe aparecer `servidor en http://localhost:8585`. Hay que dejar esta terminal abierta.

> Se corre con `python -m` (y no con `python server/city_server.py`) para que Python encuentre la carpeta `traffic_base`.

Opciones (todas son opcionales):

| Opción | Qué hace | Valor por defecto |
|---|---|---|
| `--puerto` | Puerto del servidor | `8585` |
| `--mapa` | Archivo del mapa | `city_files/2025_base.txt` |
| `--semilla` | Semilla del azar (destinos de los coches) | `42` |
| `--intervaloCoches` | Cada cuántos steps salen coches nuevos de las esquinas | `10` |

Por ejemplo: `python -m server.city_server --mapa city_files/2022_base.txt --semilla 7`. Con `--help` se ven todas.

> Si se cambia el puerto, también hay que cambiarlo en `visualizacion/city.js` (`const servidor`).

**Terminal 2: la página (visualización 3D)**

No necesita el entorno de Python:

```bash
cd visualizacion
npx vite
```

**Abrir en el navegador:** [http://localhost:5173/city.html](http://localhost:5173/city.html)

Al abrir la página la simulación se reinicia desde el step 0. Para pararlo todo, se usa `Ctrl+C` en cada terminal.

**Controles de la página**

* **Flechas:** giran la cámara.
* **W A S D:** mueven la cámara.
* **+ / -:** zoom.
* **Menú de la derecha:** velocidad de la animación (ms por step) y pausa.

Colores: gris = calles, azul = edificios, amarillo = destinos, verde/rojo = semáforos, rosa = coches.

### Pruebas

Con el entorno `.agents` activo, desde la carpeta principal:

```bash
python -m tests.test_map      # el mapa y la matriz de estados
python -m tests.test_cars     # los coches llegan sin chocar (tarda unos 15 s)
python -m tests.test_lights   # nunca hay verdes cruzados en una intersección
```

Cada una termina con `Resultado: TODO BIEN` si pasó.

### Problemas comunes

* **`Not Found` en `http://localhost:8585/`:** el servidor no es una página, solo manda datos. La simulación se ve en `http://localhost:5173/city.html`.
* **La página dice "no se pudo conectar con city_server.py":** falta prender la terminal 1.
* **`Port 8585 is in use` / Vite abre en otro puerto:** ya hay un servidor o un Vite prendido en otra terminal. Hay que cerrarlo con `Ctrl+C`.
* **`ModuleNotFoundError: No module named 'traffic_base'`:** se corrió desde otra carpeta o sin `python -m`.

---

## Referencias

  * **Mesa**: [Documentación oficial](https://mesa.readthedocs.io/en/stable/index.html)
  * **Flask**: [Guía de usuario](https://flask.palletsprojects.com/en/3.0.x/)

---

## Licencia

Este proyecto está bajo la [Licencia MIT](./LICENSE).
