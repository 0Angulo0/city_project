//* con base en el código de Gilberto Echeverría

'use strict';

// ancho de un edificio 
const metro = 0.8;
// alto de cada piso
const ALTO_PISO = 0.35;

// colores pastel de fachada
const COLORES_FACHADA = [
  [0.95, 0.55, 0.70, 1], // rosa
  [0.50, 0.75, 0.95, 1], // azul cielo
  [0.55, 0.88, 0.68, 1], // verde menta
  [0.72, 0.58, 0.90, 1], // lila
  [0.95, 0.85, 0.40, 1], // amarillo
  [0.35, 0.80, 0.80, 1], // turquesa
];
// ventanas
const COLOR_VENTANA = [0.98, 0.96, 0.82, 1];
const COLOR_ANTENA = [0.3, 0.3, 0.35, 1];
const COLOR_BANQUETA = [0.72, 0.72, 0.7, 1];

// las 6 caras de un cubo 
const CARAS = [
  { normal: [0, 0, 1],  esquinas: [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]] }, // frente
  { normal: [0, 0, -1], esquinas: [[-1, -1, -1], [-1, 1, -1], [1, 1, -1], [1, -1, -1]] }, // atrás
  { normal: [0, 1, 0],  esquinas: [[-1, 1, -1], [-1, 1, 1], [1, 1, 1], [1, 1, -1]] }, // arriba
  { normal: [0, -1, 0], esquinas: [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]] }, // abajo
  { normal: [1, 0, 0],  esquinas: [[1, -1, -1], [1, 1, -1], [1, 1, 1], [1, -1, 1]] }, // derecha
  { normal: [-1, 0, 0], esquinas: [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]] }, // izquierda
];

//& agrega una caja a los arreglos de un modelo
//in: los arreglos, el centro (x, y, z), el tamaño (ancho, alto, fondo) y el color. out: nada
function agregarCaja(arrays, centro, tamano, color) {
  for (const cara of CARAS) {
    for (const i of [0, 1, 2, 0, 2, 3]) {  // cada cara cuadrada se parte en 2 triángulos
      const e = cara.esquinas[i];
      // la esquina del cubo de lado 2 se escala a la mitad del tamaño y se mueve al centro
      arrays.a_position.data.push(
        centro[0] + e[0] * tamano[0] / 2,
        centro[1] + e[1] * tamano[1] / 2,
        centro[2] + e[2] * tamano[2] / 2,
      );
      arrays.a_normal.data.push(...cara.normal);
      arrays.a_color.data.push(...color);
    }
  }
}

//& agrega un bloque de pisos: una caja con su cuadrícula de ventanas y un techo un poco más oscuro
//in: los arreglos, el ancho del bloque, a qué altura empieza, cuántos pisos tiene y su color. out: la altura donde termina
function agregarBloque(arrays, ancho, yBase, pisos, color) {
  const alto = pisos * ALTO_PISO;
  agregarCaja(arrays, [0, yBase + alto / 2, 0], [ancho, alto, ancho], color);

  // cuadrícula de ventanas
  const afuera = ancho / 2 + 0.01;
  const columnas = ancho >= 0.7 ? [-0.18, 0.18] : [0];
  for (let p = 0; p < pisos; p++) {
    const y = yBase + p * ALTO_PISO + ALTO_PISO * 0.55;
    for (const x of columnas) {
      agregarCaja(arrays, [x, y, afuera], [0.18, 0.16, 0.02], COLOR_VENTANA); // enfrente
      agregarCaja(arrays, [x, y, -afuera], [0.18, 0.16, 0.02], COLOR_VENTANA); // atrás
      agregarCaja(arrays, [afuera, y, x], [0.02, 0.16, 0.18], COLOR_VENTANA); // derecha
      agregarCaja(arrays, [-afuera, y, x], [0.02, 0.16, 0.18], COLOR_VENTANA);// izquierda
    }
  }

  // techo
  const techo = [color[0] * 0.7, color[1] * 0.7, color[2] * 0.7, 1];
  agregarCaja(arrays, [0, yBase + alto, 0], [ancho + 0.04, 0.05, ancho + 0.04], techo);
  return yBase + alto;
}

//& arma un edificio de una de las tres formas
//in: la forma ("bajo", "rascacielos" o "escalonado"), cuántos pisos y el número de su color. out: los arreglos para webgl
function crearEdificio(forma, pisos, numColor) {
  const arrays = {
    a_position: { numComponents: 3, data: [] },
    a_normal:   { numComponents: 3, data: [] },
    a_color:    { numComponents: 4, data: [] },
  };
  const color = COLORES_FACHADA[numColor % COLORES_FACHADA.length];

  // banqueta
  agregarCaja(arrays, [0, 0, 0], [1, 0.1, 1], COLOR_BANQUETA);

  if (forma == "bajo") {
    agregarBloque(arrays, metro, 0, pisos, color);
  }
  else if (forma == "rascacielos") { // más delgado y alto, con una antena y una punta arriba
    const arriba = agregarBloque(arrays, 0.6, 0, pisos, color);
    agregarCaja(arrays, [0, arriba + 0.3, 0], [0.04, 0.6, 0.04], COLOR_ANTENA);
    agregarCaja(arrays, [0, arriba + 0.62, 0], [0.1, 0.1, 0.1], color);
  }
  else if (forma == "escalonado") { // tres bloques, cada uno más chico que el de abajo
    let y = agregarBloque(arrays, metro, 0, pisos, color);
    y = agregarBloque(arrays, 0.6, y, pisos, color);
    agregarBloque(arrays, 0.4, y, 1, color);
  }

  return arrays;
}

//& arma todas las variantes de edificio (formas x pisos x colores)
//in: nada. out: la lista de arreglos, una por variante
function variantesEdificios() {
  const variantes = [];
  for (let numColor = 0; numColor < COLORES_FACHADA.length; numColor++) {
    for (let pisos = 1; pisos <= 3; pisos++) {
      variantes.push(crearEdificio("bajo", pisos, numColor));
    }
    for (let pisos = 5; pisos <= 7; pisos++) {
      variantes.push(crearEdificio("rascacielos", pisos, numColor));
    }
    for (let pisos = 1; pisos <= 2; pisos++) {
      variantes.push(crearEdificio("escalonado", pisos, numColor));
    }
  }
  return variantes;
}

export { variantesEdificios };
