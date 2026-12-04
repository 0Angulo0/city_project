#script de prueba de la fase 2: revisa que los coches lleguen a su destino con d* lite
#respetando los sentidos de las calles y sin que dos coches queden en la misma celda
#uso (desde la carpeta Backend): python -m tests.test_cars

import sys

from traffic_base.model import CityModel
from traffic_base.car import Car
from traffic_base.graph import numeroCelda, sucesores

#steps máximos que se espera a que un coche llegue antes de darlo por perdido
MAX_STEPS_UN_COCHE = 300
#steps que dura la prueba con muchos coches
STEPS_MUCHOS = 300
#steps máximos de la prueba con coches automáticos (cada 10 steps)
STEPS_AUTOMATICOS = 1000


#& calcula con BFS cuántos movimientos tiene el camino más corto entre dos celdas
#in: la matriz S, la celda de inicio y la celda destino
#out: el número de movimientos del camino más corto, o nada si no hay camino
def distanciaMinima(estados, inicio, meta):
    distancia = {inicio: 0}
    cola = [inicio]
    indice = 0
    while indice < len(cola):
        actual = cola[indice]
        indice += 1
        if actual == meta:
            return distancia[actual]
        for vecino in sucesores(estados, actual):
            if vecino not in distancia:
                distancia[vecino] = distancia[actual] + 1
                cola.append(vecino)
    return None


#& guarda en qué celda está cada coche antes de un step
#in: el modelo
#out: un diccionario con la celda (número) de cada coche
def posicionesCoches(modelo):
    forma = (modelo.width, modelo.height)
    return {coche: numeroCelda(coche.cell.coordinate, forma) for coche in modelo.agents_by_type.get(Car, [])}


#& revisa que los coches que se movieron en un step lo hicieron por un movimiento permitido de S
#in: el modelo y las posiciones de los coches antes del step
#out: la lista de movimientos prohibidos que se encontraron
def movimientosInvalidos(modelo, antes):
    forma = (modelo.width, modelo.height)
    invalidos = []
    for coche, celdaAntes in antes.items():
        #los coches que llegaron ya no tienen celda
        if coche.cell is None:
            continue
        celdaAhora = numeroCelda(coche.cell.coordinate, forma)
        if celdaAhora != celdaAntes and modelo.estados[celdaAntes, celdaAhora] == 0:
            invalidos.append((coche.unique_id, celdaAntes, celdaAhora))
    return invalidos


#& revisa que no haya dos coches en la misma celda
#in: el modelo
#out: las coordenadas de las celdas que tienen más de un coche
def celdasConChoque(modelo):
    ocupadas = {}
    for coche in modelo.agents_by_type.get(Car, []):
        coord = coche.cell.coordinate
        ocupadas[coord] = ocupadas.get(coord, 0) + 1
    return [coord for coord, cuantos in ocupadas.items() if cuantos > 1]


#& prueba 1: un solo coche desde cada esquina hacia cada destino
#in: nada
#out: el número de errores encontrados
def pruebaUnCoche():
    modelo = CityModel(N=0, intervaloCoches=0)
    forma = (modelo.width, modelo.height)
    errores = 0
    noOptimos = 0
    total = 0

    for inicio in modelo.start_cells:
        for destino in modelo.destinations:
            total += 1
            coche = modelo.crearCoche(inicio, destino)
            numInicio = numeroCelda(inicio.coordinate, forma)
            numMeta = numeroCelda(destino.cell.coordinate, forma)
            minimo = distanciaMinima(modelo.estados, numInicio, numMeta)

            movimientos = 0
            llegadasAntes = modelo.cochesLlegaron
            for _ in range(MAX_STEPS_UN_COCHE):
                antes = posicionesCoches(modelo)
                modelo.step()
                invalidos = movimientosInvalidos(modelo, antes)
                if invalidos:
                    errores += 1
                    print(f"[X] {inicio.coordinate} -> {destino.cell.coordinate}: movimiento prohibido {invalidos}")
                if coche.cell is not None and numeroCelda(coche.cell.coordinate, forma) != antes[coche]:
                    movimientos += 1
                if modelo.cochesLlegaron > llegadasAntes:
                    break

            if modelo.cochesLlegaron == llegadasAntes:
                errores += 1
                print(f"[X] {inicio.coordinate} -> {destino.cell.coordinate}: no llegó en {MAX_STEPS_UN_COCHE} steps")
            elif movimientos != minimo:
                #no es error, pero d* lite debería dar el camino más corto
                noOptimos += 1
                print(f"[!] {inicio.coordinate} -> {destino.cell.coordinate}: {movimientos} movimientos, el mínimo es {minimo}")

    if errores == 0:
        print(f"[OK] Un coche solo: los {total} viajes (4 esquinas x {len(modelo.destinations)} destinos) llegaron sin movimientos prohibidos")
    if noOptimos == 0:
        print("[OK] Todos los viajes usaron el camino más corto")
    return errores


#& prueba 2: muchos coches a la vez, saliendo de las esquinas libres en cada step
#in: nada
#out: el número de errores encontrados
def pruebaMuchosCoches():
    modelo = CityModel(N=0, intervaloCoches=0)
    errores = 0
    creados = 0
    maximoActivos = 0

    for paso in range(STEPS_MUCHOS):
        #en cada step sale un coche de cada esquina que esté libre
        for inicio in modelo.start_cells:
            if not any(isinstance(a, Car) for a in inicio.agents):
                modelo.crearCoche(inicio)
                creados += 1

        antes = posicionesCoches(modelo)
        modelo.step()

        invalidos = movimientosInvalidos(modelo, antes)
        if invalidos:
            errores += 1
            print(f"[X] step {paso}: movimientos prohibidos {invalidos}")

        choques = celdasConChoque(modelo)
        if choques:
            errores += 1
            print(f"[X] step {paso}: dos coches en la misma celda {choques}")

        maximoActivos = max(maximoActivos, len(modelo.agents_by_type.get(Car, [])))

    coches = list(modelo.agents_by_type.get(Car, []))
    atorados = sum(1 for c in coches if c.estado != "moving")
    print(f"\nMuchos coches ({STEPS_MUCHOS} steps): {creados} creados, {modelo.cochesLlegaron} llegaron, "
          f"{len(coches)} siguen en el mapa (máximo {maximoActivos} a la vez), {atorados} esperando al final")
    if errores == 0:
        print("[OK] Ningún step tuvo dos coches en la misma celda ni movimientos prohibidos")
    return errores


#& prueba 3: el modelo crea solo los coches cada 10 steps y se detiene si las esquinas siguen atoradas 20 steps
#in: nada
#out: el número de errores encontrados
def pruebaCochesAutomaticos():
    modelo = CityModel(N=0)
    errores = 0

    #al crear el modelo ya sale un coche en cada esquina
    iniciales = len(modelo.agents_by_type.get(Car, []))
    if iniciales != len(modelo.start_cells):
        errores += 1
        print(f"[X] Al inicio hay {iniciales} coches, debería haber {len(modelo.start_cells)}")

    for _ in range(STEPS_AUTOMATICOS):
        if not modelo.running:
            break
        antes = posicionesCoches(modelo)
        modelo.step()
        #los coches nuevos solo pueden salir en los steps que son múltiplos de 10
        nuevos = [c for c in modelo.agents_by_type.get(Car, []) if c not in antes]
        if nuevos and modelo.steps % 10 != 0:
            errores += 1
            print(f"[X] step {modelo.steps}: salieron coches fuera de su turno")
        if movimientosInvalidos(modelo, antes) or celdasConChoque(modelo):
            errores += 1
            print(f"[X] step {modelo.steps}: choque o movimiento prohibido")

    activos = len(modelo.agents_by_type.get(Car, []))
    estado = "sigue corriendo" if modelo.running else f"se detuvo en el step {modelo.steps}"
    print(f"\nCoches automáticos ({modelo.steps} steps): {modelo.cochesLlegaron} llegaron, {activos} en el mapa, {estado}")

    #condición de paro: con un coche atorado en cada esquina, se detiene a los 20 steps, no antes
    modelo = CityModel(N=0, intervaloCoches=0)
    for inicio in modelo.start_cells:
        coche = modelo.crearCoche(inicio)
        coche.estado = "waiting_car"
    for i in range(20):
        if not modelo.running:
            errores += 1
            print(f"[X] Se detuvo con solo {i} steps de atasco")
            break
        modelo.revisarAtasco()
    if modelo.running:
        errores += 1
        print("[X] Con las 4 esquinas atoradas 20 steps la simulación no se detuvo")

    if errores == 0:
        print("[OK] Los coches salen cada 10 steps y la simulación se detiene si las esquinas siguen atoradas 20 steps")
    return errores


#& corre las pruebas de la fase 2 e imprime el resultado
#in: nada
#out: 0 si todo pasó, 1 si algo falló
def main():
    errores = pruebaUnCoche() + pruebaMuchosCoches() + pruebaCochesAutomaticos()
    print("\nResultado:", "TODO BIEN" if errores == 0 else f"{errores} error(es)")
    return 0 if errores == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
