#script de prueba de la fase 3: revisa que en ninguna intersección las dos calles estén en verde al mismo tiempo
#uso (desde la carpeta principal del repo): python -m tests.test_lights

import sys

from traffic_base.model import CityModel

#steps que se simulan (alcanza para varios cambios de color)
STEPS = 210


#& junta en grupos los semáforos que se tocan (de lado o en diagonal); cada grupo es una intersección
#in: la lista de semáforos
#out: la lista de intersecciones, cada una con sus semáforos
def agruparIntersecciones(semaforos):
    grupos = []
    sinGrupo = list(semaforos)
    while sinGrupo:
        grupo = [sinGrupo.pop()]
        indice = 0
        while indice < len(grupo):
            x, y = grupo[indice].cell.coordinate
            for otro in list(sinGrupo):
                ox, oy = otro.cell.coordinate
                if abs(ox - x) <= 1 and abs(oy - y) <= 1:
                    grupo.append(otro)
                    sinGrupo.remove(otro)
            indice += 1
        grupos.append(grupo)
    return grupos


#& simula varios steps y cuenta cuántas veces una intersección tiene verdes cruzados o todo en rojo
#in: nada
#out: 0 si nunca hubo verdes cruzados, 1 si sí hubo
def main():
    modelo = CityModel(N=0)
    intersecciones = agruparIntersecciones(modelo.traffic_lights)
    print(f"{len(modelo.traffic_lights)} semáforos en {len(intersecciones)} intersecciones")

    cruzados = 0
    todoRojo = 0
    for _ in range(STEPS):
        modelo.step()
        for grupo in intersecciones:
            horizontal = [s.state for s in grupo if s.direction in ("Left", "Right")]
            vertical = [s.state for s in grupo if s.direction in ("Up", "Down")]
            if any(horizontal) and any(vertical):
                cruzados += 1
            if not any(horizontal) and not any(vertical):
                todoRojo += 1

    total = STEPS * len(intersecciones)
    print(f"En {STEPS} steps: {cruzados} de {total} veces hubo verdes cruzados, {todoRojo} veces todo en rojo")

    if cruzados == 0:
        print("[OK] Nunca hubo verdes cruzados")
    else:
        print("[X] Hubo verdes cruzados")
    print("\nResultado:", "TODO BIEN" if cruzados == 0 else "falló")
    return 0 if cruzados == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
