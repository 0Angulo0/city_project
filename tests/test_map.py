#script de prueba de la fase 1: lee el mapa, imprime lo que entendió el modelo y valida la matriz de estados S
#uso (desde la carpeta principal del repo): python -m tests.test_map

import sys

from traffic_base.model import CityModel, MAP_FILE
from traffic_base.agent import Road, Traffic_Light, Destination, Obstacle
from traffic_base.graph import numeroCelda, coordCelda, validarGrafo, buscarCallejones

#carácter con el que se imprime cada dirección de calle (igual que en el archivo de mapa)
CARACTER_CALLE = {"Right": ">", "Left": "<", "Up": "^", "Down": "v"}

#los semáforos se imprimen con flechas dobles para ver la dirección que se les dedujo
CARACTER_SEMAFORO = {"Right": "⇒", "Left": "⇐", "Up": "⇑", "Down": "⇓", None: "?"}


#& convierte el agente fijo de una celda en el carácter que se imprime
#in: el agente fijo de una celda
#out: el carácter que lo representa
def caracterCelda(agente):
    if isinstance(agente, Road):
        return CARACTER_CALLE[agente.direction]
    if isinstance(agente, Traffic_Light):
        return CARACTER_SEMAFORO[agente.direction]
    if isinstance(agente, Destination):
        return "D"
    if isinstance(agente, Obstacle):
        return "#"
    return " "


#& imprime el mapa como lo leyó el modelo, de arriba hacia abajo
#in: el modelo
#out: las filas impresas, empezando por la de arriba
def imprimirMapa(modelo):
    filas = []
    for y in range(modelo.height - 1, -1, -1):
        fila = "".join(caracterCelda(modelo.static_map.get((x, y))) for x in range(modelo.width))
        filas.append(fila)
        print(f"{y:3d} {fila}")
    return filas


#& compara el mapa leído contra el archivo original (los semáforos se comparan solo por posición)
#in: las filas impresas y la ruta del archivo de mapa
#out: las diferencias encontradas; vacía si coinciden
def compararConArchivo(filas, archivoMapa):
    with open(archivoMapa) as archivo:
        original = archivo.read().splitlines()

    diferencias = []
    for r, (filaLeida, filaArchivo) in enumerate(zip(filas, original)):
        for c, (leido, enArchivo) in enumerate(zip(filaLeida, filaArchivo)):
            if enArchivo in "Ss":
                bien = leido in CARACTER_SEMAFORO.values()
            else:
                bien = leido == enArchivo
            if not bien:
                diferencias.append(f"fila {r}, columna {c}: archivo '{enArchivo}', leído '{leido}'")
    return diferencias


#& corre todas las revisiones de la fase 1 e imprime el resultado
#in: nada
#out: 0 si todo pasó, 1 si algo falló
def main():
    modelo = CityModel(N=0)
    forma = (modelo.width, modelo.height)
    errores = 0

    print(f"Mapa: {MAP_FILE} ({modelo.width} x {modelo.height})\n")
    filas = imprimirMapa(modelo)

    #conteo de agentes por tipo
    conteo = {}
    for agente in modelo.static_map.values():
        nombre = type(agente).__name__
        conteo[nombre] = conteo.get(nombre, 0) + 1
    print("\nAgentes:", ", ".join(f"{k}: {v}" for k, v in sorted(conteo.items())))
    print(f"Matriz S: {modelo.estados.shape[0]} x {modelo.estados.shape[1]}, "
          f"{int(modelo.estados.sum())} movimientos permitidos")

    #el mapa leído debe coincidir con el archivo
    diferencias = compararConArchivo(filas, MAP_FILE)
    if diferencias:
        errores += 1
        print(f"\n[X] El mapa leído no coincide con el archivo ({len(diferencias)} diferencias):")
        for d in diferencias[:20]:
            print("   ", d)
    else:
        print("\n[OK] El mapa leído coincide con el archivo")

    #todos los semáforos deben tener dirección
    sinDireccion = [s.cell.coordinate for s in modelo.traffic_lights if s.direction is None]
    if sinDireccion:
        errores += 1
        print(f"[X] Semáforos sin dirección: {sinDireccion}")
    else:
        print(f"[OK] Los {len(modelo.traffic_lights)} semáforos tienen dirección")

    #puntos de inicio
    inicios = [celda.coordinate for celda in modelo.start_cells]
    if len(inicios) == 4:
        print(f"[OK] Puntos de inicio (esquinas): {inicios}")
    else:
        errores += 1
        print(f"[X] Solo {len(inicios)} esquinas son calle: {inicios}")

    #la matriz S trabaja con números de celda, así que se convierten las coordenadas
    numInicios = [numeroCelda(c, forma) for c in inicios]
    numDestinos = [numeroCelda(d.cell.coordinate, forma) for d in modelo.destinations]

    #cada inicio debe llegar a cada destino
    faltantes = validarGrafo(modelo.estados, numInicios, numDestinos)
    if faltantes:
        errores += 1
        print(f"[X] {len(faltantes)} pares (inicio, destino) sin camino:")
        for inicio, destino in faltantes:
            print(f"    {coordCelda(inicio, forma)} -> {coordCelda(destino, forma)}")
    else:
        print(f"[OK] Hay camino desde los {len(numInicios)} inicios a los {len(numDestinos)} destinos")

    #aviso (no error): calles desde las que no se llega a ningún destino
    callejones = buscarCallejones(modelo.estados, numDestinos)
    if callejones:
        print(f"[!] {len(callejones)} celdas sin camino a ningún destino: "
              f"{sorted(coordCelda(c, forma) for c in callejones)}")
    else:
        print("[OK] Desde cualquier calle se puede llegar a algún destino")

    print("\nResultado:", "TODO BIEN" if errores == 0 else f"{errores} revisión(es) fallaron")
    return 0 if errores == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
