
#* con base en el código base de la clase 
from mesa import Model
from mesa.discrete_space import OrthogonalMooreGrid
from .agent import *
from .car import Car
from .graph import matrizEstados, inferirDireccionSemaforo
import json
import numpy

# mapa que se usa en la simulación
MAP_FILE = "city_files/2025_base.txt"


class CityModel(Model):

    #& crea el modelo de la ciudad a partir del mapa y construye el grafo de calles
    #in: número de agentes, semilla aleatoria, el archivo del mapa y cada cuántos steps salen coches. out: nada
    def __init__(self, N, seed=42, archivoMapa=MAP_FILE, intervaloCoches=10, cochesPorEsquina=1):

        super().__init__(seed=seed)

        #el diccionario traduce cada carácter del mapa al agente que le corresponde
        with open("city_files/mapDictionary.json") as dictFile:
            dataDictionary = json.load(dictFile)

        self.num_agents = N
        self.traffic_lights = []
        self.destinations = []

        #mapa estático, lo usa el grafo para saber qué hay en cada celda
        self.static_map = {}

        #cada carácter del archivo de mapa representa un agente
        with open(archivoMapa) as baseFile:
            # splitlines separa las filas sin dejarles el \n al final
            lines = baseFile.read().splitlines()
            self.width = len(lines[0])
            self.height = len(lines)

            self.grid = OrthogonalMooreGrid(
                [self.width, self.height], capacity=100, torus=False, random=self.random
            )

            #recorre cada carácter del mapa y crea el agente correspondiente
            for r, row in enumerate(lines):
                for c, col in enumerate(row):

                    #la fila 0 del archivo es la de arriba, pero en mesa crece hacia arriba
                    coord = (c, self.height - r - 1)
                    cell = self.grid[coord]

                    if col in ["v", "^", ">", "<"]:
                        agent = Road(self, cell, dataDictionary[col])

                    elif col in ["S", "s"]:
                        agent = Traffic_Light(
                            self,
                            cell,
                            False if col == "S" else True,
                            int(dataDictionary[col]),
                        )
                        self.traffic_lights.append(agent)

                    elif col == "#":
                        agent = Obstacle(self, cell)

                    elif col == "D":
                        agent = Destination(self, cell)
                        self.destinations.append(agent)

                    self.static_map[coord] = agent

        #! el mapa no trae la dirección de los semáforos, se deduce de sus calles vecinas
        for light in self.traffic_lights:
            light.direction = inferirDireccionSemaforo(self.static_map, light.cell.coordinate)

        #los puntos de inicio son las 4 esquinas del mapa 
        corners = [
            (0, 0),
            (self.width - 1, 0),
            (0, self.height - 1),
            (self.width - 1, self.height - 1),
        ]
        self.start_cells = [
            self.grid[coord] for coord in corners
            if isinstance(self.static_map.get(coord), (Road, Traffic_Light))
        ]

        #matriz de estados S
        self.estados = matrizEstados(self.static_map, (self.width, self.height))
        
        #matriz de transiciones T: T[a, b] cuenta cuántas veces un coche se movió de la celda a a la b
        totalCeldas = self.width * self.height
        self.transiciones = numpy.zeros((totalCeldas, totalCeldas), dtype=numpy.int32)

        #coches que ya llegaron a su destino
        self.cochesLlegaron = 0
        #coches creados en total desde que empezó la simulación
        self.cochesTotal = 0
        #coches que entraron al mapa en este step
        self.cochesEntrando = 0

        self.running = True
        #cuántos steps seguidos llevan las 4 esquinas tapadas por coches atorados
        self.stepsAtorados = 0

        #cuántos coches suma cada esquina en cada salida
        self.cochesPorEsquina = cochesPorEsquina
        #coches que esperan para salir en cada esquina (misma posición que start_cells)
        self.pendientes = [0] * len(self.start_cells)

        #los primeros coches salen desde el inicio para que el mapa no arranque vacío
        self.intervaloCoches = intervaloCoches
        if self.intervaloCoches > 0:
            self.crearCochesEnInicios()

    #& crea un coche en una celda con un destino, sin destino elige uno al azar
    #in: la celda donde aparece el coche y su destino (opcional)
    #out: el coche creado
    def crearCoche(self, celda, destino=None):
        if destino is None:
            destino = self.random.choice(self.destinations)
        coche = Car(self, celda, destino)
        #cada coche creado se suma al total
        self.cochesTotal += 1
        return coche

    #& en una salida cada esquina suma sus coches a la fila y luego se sueltan los que se puedan
    #in: nada
    #out: cuántos coches se crearon
    def crearCochesEnInicios(self):
        for i in range(len(self.pendientes)):
            self.pendientes[i] += self.cochesPorEsquina

        creados = self.liberarCoches()
        return creados

    #& suelta un coche de la fila de cada esquina que tenga espera y su celda libre
    #in: nada
    #out: cuántos coches se crearon
    def liberarCoches(self):
        creados = 0
        for i, celda in enumerate(self.start_cells):
            if self.pendientes[i] > 0 and not any(isinstance(agente, Car) for agente in celda.agents):
                self.crearCoche(celda)
                self.pendientes[i] -= 1
                creados += 1

        #cuántos coches entraron en este step
        self.cochesEntrando += creados
        return creados
    
    #& condición de paro: ya no se pueden agregar más coches. Pasa cuando las 4 esquinas tienen un coche
    #  que no se movió; si siguen así 20 steps seguidos es un atasco y no solo una espera
    #in: nada
    #out: nada, pone running en False si hay atasco
    def revisarAtasco(self):
        tapadas = 0
        for celda in self.start_cells:
            for agente in celda.agents:
                if isinstance(agente, Car) and agente.estado != "moving":
                    tapadas += 1
        if tapadas == len(self.start_cells):
            self.stepsAtorados += 1
        else:
            self.stepsAtorados = 0
        if self.stepsAtorados >= 20:
            self.running = False

    #& arma la matriz de probabilidad P: la matriz de transiciones T dividida entre la suma de cada renglón
    #in: nada
    #out: matriz donde P[a, b] es la probabilidad de que un coche que sale de la celda a vaya a la b
    def matrizProbabilidad(self):
        totales = self.transiciones.sum(axis=1, keepdims=True)
        #si un renglón suma 0 (ningún coche pasó por esa celda) se divide entre 1 para no tener 0/0
        return self.transiciones / numpy.where(totales == 0, 1, totales)
    
    #& avanza el modelo un step
    #in: nada
    #out: nada
    def step(self):
        #si en este step no entra ningún coche, entrando queda en 0
        self.cochesEntrando = 0
        self.agents.shuffle_do("step")

        #cada intervaloCoches steps las esquinas suman coches a su fila (mesa ya sumó 1 a self.steps antes de llamar a step)
        if self.intervaloCoches > 0 and self.steps % self.intervaloCoches == 0:
            self.crearCochesEnInicios()
        else:
            #los coches que quedaron esperando salen en cuanto se libera su esquina
            self.liberarCoches()

        self.revisarAtasco()

        import requests
        import json
        
        url = "http://10.49.12.56:5000/api/"
        endpoint = "attempt"

        data = {
            "year" : 2026,
            "classroom" : 322,
            "name" : "saltadilla",
            "current_cars": len(self.agents_by_type.get(Car, [])), #coches en el mapa ahorita
            "total_arrived": self.cochesLlegaron, #coches que ya llegaron a su destino
            "total_spawned": self.cochesTotal #coches creados en total
        }

        headers = {
            "Content-Type": "application/json"
        }

        response = requests.post(url+endpoint, data=json.dumps(data), headers=headers)

        print("Request " + "successful" if response.status_code == 200 else "failed", "Status code:", response.status_code)
        print("Response:", response.json())
    
