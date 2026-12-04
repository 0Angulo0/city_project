# con base en el código de Octavio Navarro (agents_server.py)
#servidor flask que conecta el modelo de la ciudad (mesa) con la visualización en webgl

import argparse
from flask import Flask, jsonify, request
from flask_cors import CORS
import numpy
import os
import matplotlib
matplotlib.use("Agg") #el servidor no tiene ventana, solo guarda las imágenes
from matplotlib import pyplot

#& importamos los agentes para usar sus funciones
from traffic_base.model import CityModel, MAP_FILE
from traffic_base.agent import Road, Obstacle, Destination
from traffic_base.car import Car

# en docker el puerto y el host llegan como variables de entorno (ver Dockerfile y docker-compose.yml);
# sin docker se usan los de siempre
PUERTO = int(os.environ.get("FLASK_PORT", "8585"))
HOST = os.environ.get("FLASK_HOST", "localhost")
SEMILLA = 42
INTERVALO_COCHES = 10

app = Flask("Ciudad") # se permite que la página de vite le haga peticiones al servidor
CORS(app)

#se llenan en main(); /init vuelve a crear el modelo con los mismos parámetros
configuracion = {}
modelo = None

#& guarda las tres matrices (adyacencia, transiciones y probabilidad) como imágenes en la carpeta matrices
#in: nada. out: JSON con el step en el que se guardaron
@app.route("/matrices")
def matrices():
    os.makedirs("matrices", exist_ok=True)
    lasMatrices = {
        "adyacencia": modelo.estados,
        "transiciones": modelo.transiciones,
        "probabilidad": modelo.matrizProbabilidad(),
    }
    for nombre, matriz in lasMatrices.items():
        #las matrices son muy grandes y casi vacías, así que cada entrada distinta de cero se dibuja como un punto
        filas, columnas = numpy.nonzero(matriz)
        pyplot.figure(figsize=(8, 8))
        puntos = pyplot.scatter(columnas, filas, c=matriz[filas, columnas], s=6, cmap="viridis")
        #el eje y va hacia abajo para que se vea igual que con matshow
        pyplot.xlim(0, matriz.shape[1])
        pyplot.ylim(matriz.shape[0], 0)
        pyplot.gca().set_aspect("equal")
        pyplot.xlabel("celda destino")
        pyplot.ylabel("celda origen")
        pyplot.title(nombre)
        #con la matriz vacía no hay valores para la barra de color
        if len(filas) > 0:
            pyplot.colorbar(puntos)
        pyplot.savefig(f"matrices/{nombre}.png")
        pyplot.close()
    return jsonify({"message": "Matrices guardadas en la carpeta matrices", "currentStep": modelo.steps})

#& lee los parámetros que se escriben al correr el servidor
#in: nada, lee la línea de comandos. out: objeto con los parámetros ya leídos
def leerParametros():
    parser = argparse.ArgumentParser(description="Servidor de la simulación de tráfico")
    parser.add_argument("--puerto", dest="puerto", type=int, default=PUERTO, help="puerto del servidor")
    parser.add_argument("--mapa", dest="mapa", default=MAP_FILE, help="archivo del mapa de la ciudad")
    parser.add_argument("--semilla", dest="semilla", type=int, default=SEMILLA, help="semilla del azar (destinos de los coches)")
    parser.add_argument("--intervaloCoches", dest="intervaloCoches", type=int, default=INTERVALO_COCHES,
                        help="cada cuántos steps salen coches nuevos de las esquinas")
    parametros = parser.parse_args()
    if parametros.intervaloCoches < 1:
        parser.error("--intervaloCoches debe ser 1 o más")
    return parametros

#& crea un modelo nuevo con los parámetros guardados
#in: cada cuántos steps salen coches y cuántos por esquina (si no se dan, los del servidor). out: nada, reemplaza el modelo global
def crearModelo(intervalo=None, cantidad=None):
    global modelo
    parametros = configuracion["parametros"]
    if intervalo is None or intervalo < 1:
        intervalo = parametros.intervaloCoches
    if cantidad is None or cantidad < 1:
        cantidad = 1
    modelo = CityModel(N=0, seed=parametros.semilla, archivoMapa=parametros.mapa,
                       intervaloCoches=intervalo, cochesPorEsquina=cantidad)

#& arma la posición de un agente como la espera webgl
#in: el agente. out: diccionario con su id y su posición (x, y, z)
def posicion(agente):
    x, y = agente.cell.coordinate
    return {"id": str(agente.unique_id), "x": x, "y": 1, "z": y}

#& arma la lista de posiciones de todos los agentes fijos (calles, edificios o destinos)
#in: el tipo de agente. out: lista con la posición de cada uno
def posicionesFijas(tipo):
    return [posicion(agente) for agente in modelo.static_map.values() if isinstance(agente, tipo)]

#& página de inicio.
#in: nada. out: JSON con la lista de direcciones
@app.route("/")
def inicio():
    return jsonify({
        "message": "Servidor de la ciudad corriendo. La visualización se abre con vite, no aquí.",
        "direcciones": ["/init", "/getCars", "/getTrafficLights", "/getRoads",
                        "/getObstacles", "/getDestinations", "/update", "/config", "/matrices"],
    })

#& crea el modelo de nuevo, se llama al abrir la pagina
#in: intervalo y cochesPorEsquina del menú en la url (opcionales). out: JSON con un mensaje y el tamaño del mapa
@app.route("/init", methods=["GET", "POST"])
def iniciarModelo():
    #así la primera salida de coches ya usa lo que dice el menú
    crearModelo(request.args.get("intervalo", type=int), request.args.get("cochesPorEsquina", type=int))
    return jsonify({"message": "Modelo de la ciudad creado", "width": modelo.width, "height": modelo.height})

#& posición, dirección y estado de cada coche
#in: nada. out: JSON con la lista de coches
@app.route("/getCars")
def coches():
    lista = []
    for coche in modelo.agents_by_type.get(Car, []):
        datos = posicion(coche)
        datos["direccion"] = coche.direccion #dirección hacia la que ve para rotar el modelo del coche
        datos["estado"] = coche.estado #"moving", "waiting_car" o "waiting_light"
        lista.append(datos)
    return jsonify({"positions": lista})

#& posición, color y dirección de cada semáforo
#in: nada. out: JSON con la lista de semáforos
@app.route("/getTrafficLights")
def semaforos():
    lista = []
    for semaforo in modelo.traffic_lights:
        datos = posicion(semaforo)
        datos["verde"] = semaforo.state #true = verde, false = rojo
        datos["direccion"] = semaforo.direction
        lista.append(datos)
    return jsonify({"positions": lista})

#& posición y dirección de cada calle 
#in: nada. out: JSON con la lista de calles
@app.route("/getRoads")
def calles():
    lista = []
    for agente in modelo.static_map.values():
        if isinstance(agente, Road):
            datos = posicion(agente)
            datos["direccion"] = agente.direction
            lista.append(datos)
    return jsonify({"positions": lista})

#& posición de cada edificio 
#in: nada. out: JSON con la lista de edificios
@app.route("/getObstacles")
def edificios():
    return jsonify({"positions": posicionesFijas(Obstacle)})

#& dirección de cada destino
#in: nada. out: JSON con la lista de destinos
@app.route("/getDestinations")
def destinos():
    return jsonify({"positions": posicionesFijas(Destination)})

#& avanza la simulación un step 
#in: nada. out: JSON con el step actual, si sigue corriendo y cuántos coches han llegado
@app.route("/update")
def actualizar():
    if modelo.running:
        modelo.step()
    return jsonify({
        "message": f"Modelo en el step {modelo.steps}",
        "currentStep": modelo.steps,
        "running": modelo.running,
        "cochesLlegaron": modelo.cochesLlegaron,
        "cochesEnMapa": len(modelo.agents_by_type.get(Car, [])), #coches vivos ahorita
        "cochesEntrando": modelo.cochesEntrando,
        "cochesTotal": modelo.cochesTotal,
    })

#& cambia en vivo cada cuántos steps salen coches y cuántos suma cada esquina
#in: intervalo y cochesPorEsquina en la url. out: JSON con los valores que quedaron
@app.route("/config")
def configurar():
    intervalo = request.args.get("intervalo", type=int)
    cantidad = request.args.get("cochesPorEsquina", type=int)
    #el intervalo no puede ser menor a 1 porque se usa en un módulo
    if intervalo is not None and intervalo >= 1:
        modelo.intervaloCoches = intervalo
    if cantidad is not None and cantidad >= 1:
        modelo.cochesPorEsquina = cantidad
    return jsonify({"intervaloCoches": modelo.intervaloCoches, "cochesPorEsquina": modelo.cochesPorEsquina})

#& lee los parámetros, crea el modelo y levanta el servidor
#in: nada. out: nada
def main():
    configuracion["parametros"] = leerParametros()
    crearModelo()
    parametros = configuracion["parametros"]
    print(f"Mapa: {parametros.mapa} ({modelo.width} x {modelo.height}), servidor en http://localhost:{parametros.puerto}")
    # en docker HOST es 0.0.0.0 para que se pueda entrar desde afuera del contenedor
    app.run(host=HOST, port=parametros.puerto, debug=False, use_reloader=False) #sin el reloader de flask, porque reiniciaría el servidor y crearía el modelo dos veces

if __name__ == "__main__":
    main()
