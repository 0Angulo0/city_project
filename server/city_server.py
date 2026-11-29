#servidor flask que conecta el modelo de la ciudad (mesa) con la visualización en webgl
#basado en agents_server.py del profe, pero con CityModel
#uso (desde la carpeta principal del repo): python -m server.city_server [--puerto 8585] [--mapa city_files/2025_base.txt] [--semilla 42] [--intervaloCoches 10]
#
#conversión de coordenadas: la celda (x, y) de mesa se manda como (x, 1, y) en webgl,
#porque en webgl la "y" es la altura y el piso es el plano x-z

import argparse
from flask import Flask, jsonify
from flask_cors import CORS

from traffic_base.model import CityModel, MAP_FILE
from traffic_base.agent import Road, Obstacle, Destination
from traffic_base.car import Car

PUERTO = 8585
SEMILLA = 42
INTERVALO_COCHES = 10

app = Flask("Ciudad")
#se permite que la página de vite (otro puerto) le haga peticiones al servidor
CORS(app)

#se llenan en main(); /init vuelve a crear el modelo con los mismos parámetros
configuracion = {}
modelo = None


#& lee los parámetros que se escriben al correr el servidor
#in: nada (lee la línea de comandos)
#out: objeto con los parámetros ya leídos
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
#in: nada
#out: nada, reemplaza el modelo global
def crearModelo():
    global modelo
    parametros = configuracion["parametros"]
    modelo = CityModel(N=0, seed=parametros.semilla, archivoMapa=parametros.mapa,
                       intervaloCoches=parametros.intervaloCoches)


#& arma la posición de un agente como la espera webgl
#in: el agente
#out: diccionario con su id y su posición (x, y, z)
def posicion(agente):
    x, y = agente.cell.coordinate
    return {"id": str(agente.unique_id), "x": x, "y": 1, "z": y}


#& arma la lista de posiciones de todos los agentes fijos de un tipo (calles, edificios o destinos)
#in: el tipo de agente
#out: lista con la posición de cada uno
def posicionesFijas(tipo):
    return [posicion(agente) for agente in modelo.static_map.values() if isinstance(agente, tipo)]


#& página de inicio: el servidor es una api, así que solo dice qué direcciones hay
#in: nada
#out: JSON con la lista de direcciones
@app.route("/")
def inicio():
    return jsonify({
        "message": "Servidor de la ciudad corriendo. La visualización se abre con vite, no aquí.",
        "direcciones": ["/init", "/getCars", "/getTrafficLights", "/getRoads",
                        "/getObstacles", "/getDestinations", "/update"],
    })


#& crea el modelo de nuevo (se llama al abrir la página)
#in: nada
#out: JSON con un mensaje y el tamaño del mapa
@app.route("/init", methods=["GET", "POST"])
def iniciarModelo():
    crearModelo()
    return jsonify({"message": "Modelo de la ciudad creado", "width": modelo.width, "height": modelo.height})


#& posición, dirección y estado de cada coche
#in: nada
#out: JSON con la lista de coches
@app.route("/getCars")
def coches():
    lista = []
    for coche in modelo.agents_by_type.get(Car, []):
        datos = posicion(coche)
        #dirección hacia la que ve ("Right", "Left", "Up" o "Down"), para rotar el modelo del coche
        datos["direccion"] = coche.direccion
        #"moving", "waiting_car" o "waiting_light"
        datos["estado"] = coche.estado
        lista.append(datos)
    return jsonify({"positions": lista})


#& posición, color y dirección de cada semáforo
#in: nada
#out: JSON con la lista de semáforos
@app.route("/getTrafficLights")
def semaforos():
    lista = []
    for semaforo in modelo.traffic_lights:
        datos = posicion(semaforo)
        #verdadero si está en verde, falso si está en rojo
        datos["verde"] = semaforo.state
        datos["direccion"] = semaforo.direction
        lista.append(datos)
    return jsonify({"positions": lista})


#& posición y dirección de cada calle (no cambian, se piden una vez)
#in: nada
#out: JSON con la lista de calles
@app.route("/getRoads")
def calles():
    lista = []
    for agente in modelo.static_map.values():
        if isinstance(agente, Road):
            datos = posicion(agente)
            datos["direccion"] = agente.direction
            lista.append(datos)
    return jsonify({"positions": lista})


#& posición de cada edificio (no cambian, se piden una vez)
#in: nada
#out: JSON con la lista de edificios
@app.route("/getObstacles")
def edificios():
    return jsonify({"positions": posicionesFijas(Obstacle)})


#& posición de cada destino (no cambian, se piden una vez)
#in: nada
#out: JSON con la lista de destinos
@app.route("/getDestinations")
def destinos():
    return jsonify({"positions": posicionesFijas(Destination)})


#& avanza la simulación un step (si todavía no se detuvo)
#in: nada
#out: JSON con el step actual, si sigue corriendo y cuántos coches han llegado
@app.route("/update")
def actualizar():
    if modelo.running:
        modelo.step()
    return jsonify({
        "message": f"Modelo en el step {modelo.steps}",
        "currentStep": modelo.steps,
        "running": modelo.running,
        "cochesLlegaron": modelo.cochesLlegaron,
    })


#& lee los parámetros, crea el modelo y levanta el servidor
#in: nada
#out: nada
def main():
    configuracion["parametros"] = leerParametros()
    crearModelo()
    parametros = configuracion["parametros"]
    print(f"Mapa: {parametros.mapa} ({modelo.width} x {modelo.height}), servidor en http://localhost:{parametros.puerto}")
    #sin el reloader de flask, porque reiniciaría el servidor y crearía el modelo dos veces
    app.run(host="localhost", port=parametros.puerto, debug=False, use_reloader=False)


if __name__ == "__main__":
    main()
