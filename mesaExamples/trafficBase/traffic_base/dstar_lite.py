#d* lite para que cada coche encuentre su camino en la matriz de estados S
#! idea y fomulas sacadas de Koenig, S., & Likhachev, M. (2002). D* Lite. Proceedings of the Eighteenth National Conference 
#! on Artificial Intelligence (AAAI-02), 476–483.


from .graph import sucesores, predecesores, coordCelda

INFINITO = float("inf")

class DStarLite:

    #& prepara la búsqueda desde el destino y calcula el primer camino
    #in: la matriz S, el tamaño del mapa, la celda donde está el coche y la celda destino. out: nada
    def __init__(self, estados, forma, inicio, meta):
        self.estados = estados
        self.forma = forma
        self.inicio = inicio
        self.meta = meta
        self.km = 0
        #última celda donde se hizo un recálculo, para saber cuánto sumarle a km
        self.ultimoInicio = inicio

        #g y rhs se guardan solo para las celdas que se han tocado; las demás valen infinito
        self.g = {}
        self.rhs = {meta: 0}

        #costo extra de entrar a una celda (lo usa el coche para evitar celdas con tráfico)
        self.costosExtra = {}

        #lista abierta: {celda: llave}; la que tiene la llave más chica va primero
        self.abierta = {meta: self.llave(meta)}

        self.calcularCamino()

    #& regresa la g de una celda (infinito si no se ha calculado)
    #in: la celda. out: su g
    def valorG(self, celda):
        return self.g.get(celda, INFINITO)

    #& regresa la rhs de una celda (infinito si no se ha calculado)
    #in: la celda. out: su rhs
    def valorRhs(self, celda):
        return self.rhs.get(celda, INFINITO)

    #& heurística: distancia de chebyshev entre dos celdas
    #in: las dos celdas. out: la distancia estimada entre ellas
    def heuristica(self, a, b):
        #no es manhattan porque el cambio de carril en diagonal cuesta 1 step;
        #con manhattan la diagonal contaría como 2 y la heurística se pasaría del costo real
        xa, ya = coordCelda(a, self.forma)
        xb, yb = coordCelda(b, self.forma)
        return max(abs(xa - xb), abs(ya - yb))

    #& costo de moverse de una celda a otra
    #in: la celda de origen y la de destino. out: 1 más el costo extra de la celda destino, o infinito si no se puede ir
    def costo(self, u, v):
        if self.estados[u, v] == 0:
            return INFINITO
        return 1 + self.costosExtra.get(v, 0)

    #& calcula la llave con la que una celda se ordena en la lista abierta
    #in: la celda. out: la pareja (prioridad, desempate)
    def llave(self, celda):
        menor = min(self.valorG(celda), self.valorRhs(celda))
        return (menor + self.heuristica(self.inicio, celda) + self.km, menor)

    #& recalcula la rhs de una celda y la mete o la saca de la lista abierta
    #in: la celda. out: nada
    def actualizarNodo(self, u):
        if u != self.meta:
            #rhs = lo mejor que se puede hacer pasando por alguno de sus sucesores
            mejor = INFINITO
            for s in sucesores(self.estados, u):
                mejor = min(mejor, self.costo(u, s) + self.valorG(s))
            self.rhs[u] = mejor

        self.abierta.pop(u, None)
        #si g y rhs no coinciden, la celda es inconsistente y hay que procesarla
        if self.valorG(u) != self.valorRhs(u):
            self.abierta[u] = self.llave(u)

    #& saca de la lista abierta la celda con la llave más chica
    #in: nada. out: la celda y su llave
    def sacarPrimero(self):
        u = min(self.abierta, key=self.abierta.get)
        return u, self.abierta.pop(u)

    #& procesa celdas hasta que el camino desde el inicio del coche quede calculado
    def calcularCamino(self):
        while self.abierta:
            primera = min(self.abierta.values())
            #se para cuando el inicio ya es consistente y nadie en la lista lo puede mejorar
            if primera >= self.llave(self.inicio) and self.valorG(self.inicio) == self.valorRhs(self.inicio):
                break

            u, llaveVieja = self.sacarPrimero()
            llaveNueva = self.llave(u)

            if llaveVieja < llaveNueva:
                #la llave estaba desfasada (km cambió): se vuelve a meter con la llave correcta
                self.abierta[u] = llaveNueva
            elif self.valorG(u) > self.valorRhs(u):
                #el costo bajó: se fija g y se avisa a las celdas que llegan a u
                self.g[u] = self.valorRhs(u)
                for p in predecesores(self.estados, u):
                    self.actualizarNodo(p)
            else:
                #el costo subió (calle con tráfico): se olvida g y se recalcula u y los que llegan a u
                self.g[u] = INFINITO
                self.actualizarNodo(u)
                for p in predecesores(self.estados, u):
                    self.actualizarNodo(p)

    #& elige la siguiente celda del camino desde donde está el coche
    #in: nada. out: la celda a la que conviene moverse, o nada si no hay camino
    def siguienteCelda(self):
        mejor = None
        mejorCosto = INFINITO
        for s in sucesores(self.estados, self.inicio):
            total = self.costo(self.inicio, s) + self.valorG(s)
            if total < mejorCosto:
                mejor = s
                mejorCosto = total
        return mejor

    #& avisa que el coche ya se movió a otra celda
    #in: la celda nueva. out: nada
    def moverInicio(self, celda):
        self.inicio = celda

    #& cambia el costo extra de varias celdas y repara solo la parte del camino afectada
    #in: un diccionario con el nuevo costo extra de cada celda que cambió. out: nada
    def cambiarCostos(self, nuevosCostos):
        #paso del pseudocódigo: "if some edge costs changed"
        self.km += self.heuristica(self.ultimoInicio, self.inicio)
        self.ultimoInicio = self.inicio

        for celda, extra in nuevosCostos.items():
            if extra == 0:
                self.costosExtra.pop(celda, None)
            else:
                self.costosExtra[celda] = extra
            #cambiaron todas las aristas que entran a la celda, así que se actualizan sus predecesores
            for p in predecesores(self.estados, celda):
                self.actualizarNodo(p)

        self.calcularCamino()
