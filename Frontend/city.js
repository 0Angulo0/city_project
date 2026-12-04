//* con base en el código de Gilberto Echeverría
'use strict';

import * as twgl from 'twgl-base.js';
import GUI from 'lil-gui';
import { M4 } from './libs/3d-lib';
import { Scene3D } from './libs/scene3d';
import { Object3D } from './libs/object3d';
import { Camera3D } from './libs/camera3d';
import { Light3D } from './libs/light3d';
import { cubeFaceColors } from './libs/shapes';
import { loadObj, loadMtl } from './libs/obj_loader';
import { variantesEdificios } from './edificios';

// shaders de iluminación: phong con el sol más una luz por semáforo
import vsGLSL from './assets/shaders/vs_ciudad.glsl?raw';
import fsGLSL from './assets/shaders/fs_ciudad.glsl?raw';

// cielo (skybox): el shader que solo copia la textura y las 5 imágenes
import vsCieloGLSL from './assets/shaders/vs_flat_texture.glsl?raw';
import fsCieloGLSL from './assets/shaders/fs_flat_texture.glsl?raw';
import cieloFrente from './assets/textures/cielo_frente.png';
import cieloDerecha from './assets/textures/cielo_derecha.png';
import cieloAtras from './assets/textures/cielo_atras.png';
import cieloIzquierda from './assets/textures/cielo_izquierda.png';
import cieloArriba from './assets/textures/cielo_arriba.png';

// modelos 3d (de la clase de gráficas); ?raw los trae como texto para el parser
import cocheObj from './assets/models/car-2024-301.obj?raw';
import cocheMtl from './assets/models/car-2024-301.mtl?raw';
import ruedaObj from './assets/models/wheel.obj?raw';
import semaforoObj from './assets/models/stoplight_1.obj?raw';
import semaforoMtl from './assets/models/stoplight_1.mtl?raw';

// dirección del servidor de la ciudad (city_server.py)
const servidor = "http://localhost:8585/";

// color de cada tipo de cubo (r, g, b, a)
const COLORES = {
  calle: [0.25, 0.25, 0.28, 1],
  destino: [1.0, 0.8, 0.1, 1],
  verde: [0.1, 0.9, 0.2, 1],
  rojo: [0.95, 0.1, 0.1, 1],
};
// los modelos llevan su color en cada vértice (de su .mtl), así que el objeto va en blanco
const BLANCO = [1, 1, 1, 1];

// opciones que se pueden cambiar desde el menú
const opciones = {
  msPorStep: 300, // cuánto tarda cada step en la animación
  pausa: false,
  intervaloCoches: 10, // cada cuántos steps salen coches (más grande = menos coches)
  cochesPorEsquina: 1, // cuántos coches suma cada esquina en cada salida
  stepsPorDia: 200, // cuántos steps tarda el sol en cruzar el cielo
};

// luces de los semáforos
const lucesSemaforos = {
  intensidad: 3.0, // por el color
  constant: 1.0,
  linear: 0.5,
  quadratic: 0.5,
};

// los objetos normales no emiten luz
const NEGRO = [0, 0, 0, 1];

// escala de los modelos
const ESCALA_COCHE = 0.08;
// el semáforo mide 2 de alto; así los focos quedan a 1.4 sobre la calle
const ESCALA_SEMAFORO = 0.7;
// dónde va cada llanta respecto al centro del coche 
const LLANTAS = [
  [3.2, 1.0, 2.3], [3.2, 1.0, -2.3], // delanteras
  [-2.7, 1.0, 2.3], [-2.7, 1.0, -2.3],   //traseras
];
// radio de la llanta 
const RADIO_LLANTA = 1.0 * ESCALA_COCHE;
//los focos más enfrete que el semaforo
const FOCO_VERDE = [0.09, 1.99, 0.1];
const FOCO_ROJO = [-0.15, 1.99, 0.1];

// ángulo del coche según la dirección de su calle;
const ANGULO_DIRECCION = { Right: 0, Up: Math.PI / 2, Left: Math.PI, Down: -Math.PI / 2 };

// cielo: alto de las paredes; la base es el borde del mapa a la altura del suelo (y = 0)
const ALTO_CIELO = 20;
// color del suelo oscuro que se ve donde el cubo no tiene cara de abajo
const SUELO = [0.16, 0.1, 0.18];
// color con el que se tiñen el cielo y las luces según la hora
const CIELO = {
  dia: [1, 1, 1, 1],
  atardecer: [1.0, 0.55, 0.4, 1],
};
// radio del medio círculo que recorre el sol y en qué punto del día arranca (0 = amanecer, 0.5 = mediodía)
const RADIO_SOL = 35;
const FASE_INICIAL = 0.15;
// coordenadas de textura de cada plano del cielo (v = 0 es la parte de arriba de la imagen)
const UV_PARED = [[0, 1], [1, 1], [1, 0], [0, 0]];
const UV_TECHO = [[0, 0], [1, 0], [1, 1], [0, 1]];

const scene = new Scene3D();
let gl = undefined;
let programa = undefined;
// modelos ya preparados para webgl (cubo, coche, rueda, semáforo y variantes de edificio)
const modelos = {};
// la luz general de la ciudad (el sol)
let sol = undefined;

// el cielo: el programa de su shader y sus 5 planos
let programaCielo = undefined;
const cielo = [];
// colores del sol sin el tinte de la hora (el menú cambia estos) y el centro de la ciudad
let solBase = undefined;
let centroCiudad = [0, 0];
// el step actual del servidor, para mover el sol
let stepActual = 0;

// alto del mapa, para voltear el eje z
let altoMapa = 0;
// celdas por donde pasan coches , para saber donde es la banqueta
const celdasCalle = new Set();
// objetos que no se mueven (calles, edificios, destinos)
const fijos = [];
// semáforos que se dibujan y coches
const semaforos = {};
const coches = {};
// para cada semáforo del mapa 
const semaforoDeLuz = {};

let transcurrido = 0;
let antes = 0;
let corriendo = true;



//& pide algo al servidor y regresa la respuesta ya convertida de JSON
//in: la ruta del servidor y si es POST. out: los datos que regresó el server
async function pedir(ruta, post = false) {
  const respuesta = await fetch(servidor + ruta, { method: post ? 'POST' : 'GET' });
  return await respuesta.json();
}

//& convierte una celda de mesa al lugar en el mundo 3d
//in: la x y la z que manda el servidor. out: la x y la z en webgl
function aMundo(x, z) {
  return [x, altoMapa - 1 - z];
}

//& prepara un modelo para webgl a partir de sus arreglos
//in: los arreglos (a_position, a_normal, ...). out: el objeto con el vao listo para dibujarse
function prepararModelo(arrays) {
  const base = new Object3D(-1);
  base.arrays = arrays;
  base.bufferInfo = twgl.createBufferInfoFromArrays(gl, arrays);
  base.vao = twgl.createVAOFromBufferInfo(gl, programa, base.bufferInfo);
  return base;
}

//& prepara el cubo base con sus vértices en blanco, para que mande el color del objeto
//in: nada. out: el modelo del cubo
function crearCubo() {
  const arrays = cubeFaceColors(1);
  arrays.a_color.data = arrays.a_color.data.map(() => 1);
  return prepararModelo(arrays);
}

//& crea un objeto 3d que usa un modelo ya preparado
//in: el id, la posición, el tamaño, el modelo y el color. out: el objeto 3d
function crearObjeto(id, posicion, escala, modelo, color) {
  const objeto = new Object3D(id, posicion, [0, 0, 0], escala, color);
  objeto.bufferInfo = modelo.bufferInfo;
  objeto.vao = modelo.vao;
  return objeto;
}

//& crea un cubo con el color de su tipo
//in: el id, la posición (x, y, z), el tamaño (x, y, z) y el tipo de color. out: el objeto 3d
function crearCuboDe(id, posicion, escala, tipo) {
  return crearObjeto(id, posicion, escala, modelos.cubo, COLORES[tipo]);
}

//& junta los semáforos que están lado a lado y van en la misma dirección (los de los carriles de una misma calle)
//in: la lista de semáforos que manda el servidor. out: la lista de grupos; cada grupo es una lista de semáforos
function agruparSemaforos(luces) {
  const grupos = [];
  const sinGrupo = [...luces];
  while (sinGrupo.length > 0) {
    const grupo = [sinGrupo.pop()];
    // se van agregando los vecinos de cualquier semáforo del grupo (como una bfs)
    for (let i = 0; i < grupo.length; i++) {
      for (let j = sinGrupo.length - 1; j >= 0; j--) {
        const otro = sinGrupo[j];
        const distancia = Math.abs(otro.x - grupo[i].x) + Math.abs(otro.z - grupo[i].z);
        if (distancia == 1 && otro.direccion == grupo[i].direccion) {
          grupo.push(otro);
          sinGrupo.splice(j, 1);
        }
      }
    }
    grupos.push(grupo);
  }
  return grupos;
}

//& escoge hacia qué lado de la calle va el poste: el lado donde ya no hay calle (la banqueta)
//in: el grupo de semáforos (con su posición en el mundo). out: el lado (dx, dz)
function ladoBanqueta(grupo) {
  // los lados de una calle horizontal son +z y -z; los de una vertical, +x y -x
  const horizontal = grupo[0].direccion == "Right" || grupo[0].direccion == "Left";
  const lados = horizontal ? [[0, 1], [0, -1]] : [[1, 0], [-1, 0]];
  for (const s of grupo) {
    for (const [dx, dz] of lados) {
      if (!celdasCalle.has(`${s.mx + dx},${s.mz + dz}`)) {
        return [dx, dz];
      }
    }
  }
  return lados[0];
}

//& pide al servidor las cosas que no se mueven y las agrega a la escena
//in: nada. out: nada
async function cargarFijos() {
  const calles = await pedir("getRoads");
  for (const c of calles.positions) {
    const [x, z] = aMundo(c.x, c.z);
    celdasCalle.add(`${x},${z}`);
    fijos.push(crearCuboDe(c.id, [x, 0, z], [0.5, 0.05, 0.5], "calle"));
  }

  // cada celda de edificio toma una variante (pisos, color, tinaco) según su id,
  // así la ciudad se ve variada pero siempre igual cada vez que se abre
  const edificios = await pedir("getObstacles");
  for (const e of edificios.positions) {
    const [x, z] = aMundo(e.x, e.z);
    const variante = modelos.edificios[(Number(e.id) * 7) % modelos.edificios.length];
    fijos.push(crearObjeto(e.id, [x, 0, z], [1, 1, 1], variante, BLANCO));
  }

  const destinos = await pedir("getDestinations");
  for (const d of destinos.positions) {
    const [x, z] = aMundo(d.x, d.z);
    fijos.push(crearCuboDe(d.id, [x, 0.1, z], [0.5, 0.1, 0.5], "destino"));
  }

  const luces = await pedir("getTrafficLights");
  for (const s of luces.positions) {
    const [x, z] = aMundo(s.x, s.z);
    celdasCalle.add(`${x},${z}`);
  }
  for (const s of luces.positions) {
    const [x, z] = aMundo(s.x, s.z);
    // la celda del semáforo también es calle
    fijos.push(crearCuboDe("piso" + s.id, [x, 0, z], [0.5, 0.05, 0.5], "calle"));
    // su lugar en el mundo, para agruparlos
    [s.mx, s.mz] = [x, z];
  }

  // en el mapa cada carril tiene su semáforo (por ejemplo "SS"), pero se dibuja uno solo por calle:
  // los de un mismo grupo siempre tienen el mismo color, así que basta un modelo y una luz
  const grupos = agruparSemaforos(luces.positions.map(s => ({ ...s, x: s.mx, z: s.mz })));
  for (let g = 0; g < grupos.length; g++) {
    const grupo = grupos[g];
    // centro de la calle: el promedio de las celdas del grupo
    let cx = 0, cz = 0;
    for (const s of grupo) { cx += s.mx; cz += s.mz; }
    cx /= grupo.length;
    cz /= grupo.length;

    // el poste está en la -x del modelo, a 1 unidad (0.7 ya escalado) de los focos;
    // se gira para que el poste apunte a la banqueta y se recorre 0.35 hacia ella,
    // así el poste queda en la banqueta (a 1.05 del centro) y el brazo cruza los carriles
    const [dx, dz] = ladoBanqueta(grupo);
    const anguloPara = { "0,1": Math.PI / 2, "0,-1": -Math.PI / 2, "1,0": Math.PI, "-1,0": 0 };
    const posicion = [cx + dx * 0.35, 0.05, cz + dz * 0.35];
    const semaforo = crearObjeto(g, posicion, [ESCALA_SEMAFORO, ESCALA_SEMAFORO, ESCALA_SEMAFORO], modelos.semaforo, BLANCO);
    semaforo.rotRad.y = anguloPara[`${dx},${dz}`];
    semaforos[g] = semaforo;
    cambiarSemaforo(semaforo, grupo[0].verde);

    // cada semáforo del mapa apunta al modelo de su grupo, para cambiarle el color
    for (const s of grupo) {
      semaforoDeLuz[s.id] = semaforo;
    }
  }
}

//& cambia el color de un semáforo y mueve su luz al foco encendido
//in: el semáforo y si está en verde. out: nada
function cambiarSemaforo(semaforo, verde) {
  semaforo.verde = verde;
  semaforo.posFoco = verde ? FOCO_VERDE : FOCO_ROJO;
  semaforo.colorLuz = verde ? COLORES.verde : COLORES.rojo;
  // la luz puntual sale del foco encendido: su lugar en el mundo es la matriz del semáforo aplicada al foco
  semaforo.posicionLuz = aplicarMatriz(matrizObjeto(semaforo), semaforo.posFoco);
}

//& pide al servidor dónde están los coches y el color de los semáforos
//in: nada. out: nada
async function actualizarAgentes() {
  const luces = await pedir("getTrafficLights");
  for (const s of luces.positions) {
    cambiarSemaforo(semaforoDeLuz[s.id], s.verde);
  }

  const datos = await pedir("getCars");
  const vistos = {};
  for (const c of datos.positions) {
    const [x, z] = aMundo(c.x, c.z);
    vistos[c.id] = true;
    let angulo = ANGULO_DIRECCION[c.direccion];
    if (coches[c.id] == undefined) {
      //coche nuevo: aparece donde está, sin animación
      coches[c.id] = { desde: [x, z], anguloDesde: angulo, angulo: angulo, posicion: [x, z], giro: 0 };
    } else {
      //coche existente, se anima desde donde estaba hasta su celda nueva
      const coche = coches[c.id];
      coche.desde = [coche.hasta[0], coche.hasta[1]];
      coche.anguloDesde = coche.angulo;
      // al dar vuelta se gira por el camino más corto (por ejemplo de 170° a -170° son 20°, no 340°)
      while (angulo - coche.anguloDesde > Math.PI) angulo -= 2 * Math.PI;
      while (angulo - coche.anguloDesde < -Math.PI) angulo += 2 * Math.PI;
    }
    coches[c.id].hasta = [x, z];
    coches[c.id].anguloHasta = angulo;
  }

  // los coches llegaron a su destino y se quitan
  for (const id in coches) {
    if (!vistos[id]) {
      delete coches[id];
    }
  }
}

//& avanza la simulación un step en el servidor y pide los datos nuevos
//in: nada. out: nada
async function avanzar() {
  const resultado = await pedir("update");
  corriendo = resultado.running;
  stepActual = resultado.currentStep;
  await actualizarAgentes();

  //métricas que manda /update
  document.getElementById("mStep").textContent = resultado.currentStep;
  document.getElementById("mEnMapa").textContent = resultado.cochesEnMapa;
  document.getElementById("mEntrando").textContent = resultado.cochesEntrando;
  document.getElementById("mLlegados").textContent = resultado.cochesLlegaron;
  document.getElementById("mTotal").textContent = resultado.cochesTotal;

  //el texto junto al título ya solo avisa si la simulación se detuvo
  document.getElementById("info").textContent = corriendo ? "" : "(la simulación se detuvo)";
}

//& arma la matriz de un objeto: M = T · Ry · S
//in: el objeto. out: su matriz del mundo
function matrizObjeto(objeto) {
  // primero escala, luego gira y al final se mueve a su lugar
  let mundo = M4.identity();
  mundo = M4.multiply(M4.scale(objeto.scaArray), mundo);
  mundo = M4.multiply(M4.rotationY(objeto.rotRad.y), mundo);
  mundo = M4.multiply(M4.translation(objeto.posArray), mundo);
  return mundo;
}

//& aplica una matriz a un punto para saber dónde queda en el mundo un punto de un modelo
//in: la matriz y el punto (x, y, z). out: el punto en el mundo
function aplicarMatriz(m, p) {
  //la traslación está en m[12], m[13], m[14]
  return [
    m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12],
    m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13],
    m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14],
  ];
}

//& dibuja un modelo con una matriz del mundo ya armada y su material
//in: la matriz del mundo, el modelo, el color, el emisivo y la matriz de vista-proyección. out: nada
function dibujarConMatriz(mundo, modelo, color, emisivo, viewProjection) {
  // matriz para las normales: la inversa transpuesta del mundo
  const normales = M4.transpose(M4.inverse(mundo));

  //uniforms de objetos
  twgl.setUniforms(programa, {
    u_world: mundo,
    u_worldInverseTransform: normales,
    u_worldViewProjection: M4.multiply(viewProjection, mundo),
    u_ambientColor: color,
    u_diffuseColor: color,
    u_specularColor: color,
    u_shininess: 100,
    // solo los focos de los semáforos tienen emisivo
    u_emisivo: emisivo,
  });
  gl.bindVertexArray(modelo.vao);
  twgl.drawBufferInfo(gl, modelo.bufferInfo);
}

//& dibuja un objeto con su propia matriz (T · Ry · S)
//in: el objeto y la matriz de vista-proyección. out: nada
function dibujarObjeto(objeto, viewProjection) {
  dibujarConMatriz(matrizObjeto(objeto), objeto, objeto.color, NEGRO, viewProjection);
}

//& dibuja un semáforo y, encima de su foco encendido, un cubito que brilla con su color
//in: el semáforo y la matriz de vista-proyección. out: nada
function dibujarSemaforo(semaforo, viewProjection) {
  const mSemaforo = matrizObjeto(semaforo);
  dibujarConMatriz(mSemaforo, modelos.semaforo, BLANCO, NEGRO, viewProjection);

  // el foco es hijo del semáforo
  let mFoco = M4.multiply(mSemaforo, M4.translation(semaforo.posFoco));
  mFoco = M4.multiply(mFoco, M4.scale([0.06, 0.06, 0.04]));
  dibujarConMatriz(mFoco, modelos.cubo, semaforo.colorLuz, semaforo.colorLuz, viewProjection);
}

//& dibuja un coche con sus 4 llantas usando jerarquía de matrices
//in: el coche y la matriz de vista-proyección. out: nada
function dibujarCoche(coche, viewProjection) {
  // matriz del coche
  let mCoche = M4.identity();
  mCoche = M4.multiply(M4.scale([ESCALA_COCHE, ESCALA_COCHE, ESCALA_COCHE]), mCoche);
  mCoche = M4.multiply(M4.rotationY(coche.angulo), mCoche);
  mCoche = M4.multiply(M4.translation([coche.posicion[0], 0.05, coche.posicion[1]]), mCoche);
  dibujarConMatriz(mCoche, modelos.coche, BLANCO, NEGRO, viewProjection);

  // cada llanta es hija del coche
  for (const lugar of LLANTAS) {
    let mLlanta = M4.multiply(mCoche, M4.translation(lugar));
    mLlanta = M4.multiply(mLlanta, M4.rotationY(Math.PI / 2));
    mLlanta = M4.multiply(mLlanta, M4.rotationX(coche.giro));
    dibujarConMatriz(mLlanta, modelos.rueda, [0.15, 0.15, 0.15, 1], NEGRO, viewProjection);
  }
}

//& mueve un coche a donde va en este cuadro: posición, ángulo y giro de las llantas
//in: el coche y qué tanto del step ya pasó (0 a 1). out: nada
function animarCoche(coche, avance) {
  const anterior = coche.posicion;
  // interpolación lineal entre la celda anterior y la nueva
  coche.posicion = [
    coche.desde[0] + (coche.hasta[0] - coche.desde[0]) * avance,
    coche.desde[1] + (coche.hasta[1] - coche.desde[1]) * avance,
  ];
  //el coche gira poco a poco en lugar de voltearse de golpe
  coche.angulo = coche.anguloDesde + (coche.anguloHasta - coche.anguloDesde) * avance;
  // la llanta gira según lo que avanzó
  const distancia = Math.hypot(coche.posicion[0] - anterior[0], coche.posicion[1] - anterior[1]);
  coche.giro += distancia / RADIO_LLANTA;
}

//& arma la matriz de la cámara y de la perspectiva
//in: nada. out: la matriz de vista-proyección
function vistaProyeccion() {
  const fov = 60 * Math.PI / 180;
  const aspecto = gl.canvas.clientWidth / gl.canvas.clientHeight;
  const proyeccion = M4.perspective(fov, aspecto, 0.1, 200);
  const camara = M4.lookAt(scene.camera.posArray, scene.camera.targetArray, [0, 1, 0]);
  return M4.multiply(proyeccion, M4.inverse(camara));
}

//& crea los 5 planos del cielo (4 paredes y el techo) pegados a la orilla del mapa, cada uno con su textura
//in: el ancho y el alto del mapa. out: nada
function crearCielo(ancho, alto) {
  //la orilla del mapa: cada celda ocupa 1 de ancho alrededor de su posición
  const x0 = -0.5, x1 = ancho - 0.5;
  const z0 = -0.5, z1 = alto - 0.5;
  const B = ALTO_CIELO;

  //la imagen mide 1360 x 1236: si la pared es más baja que la imagen entera, se recorta la parte de arriba en lugar de aplastarla
  const visible = Math.min(1, B / (ancho * 1236 / 1360));
  const vArriba = 1 - visible;
  const uvPared = [[0, 1], [1, 1], [1, vArriba], [0, vArriba]];

  //las paredes nacen en el suelo (y = 0) y suben hasta B, donde está el techo; las esquinas van vistas desde adentro: abajo-izquierda, abajo-derecha, arriba-derecha y arriba-izquierda
  const planos = [
    { textura: cieloFrente, uv: uvPared, esquinas: [[x0, 0, z0], [x1, 0, z0], [x1, B, z0], [x0, B, z0]] },
    { textura: cieloDerecha, uv: uvPared, esquinas: [[x1, 0, z0], [x1, 0, z1], [x1, B, z1], [x1, B, z0]] },
    { textura: cieloAtras, uv: uvPared, esquinas: [[x1, 0, z1], [x0, 0, z1], [x0, B, z1], [x1, B, z1]] },
    { textura: cieloIzquierda, uv: uvPared, esquinas: [[x0, 0, z1], [x0, 0, z0], [x0, B, z0], [x0, B, z1]] },
    { textura: cieloArriba, uv: UV_TECHO, esquinas: [[x0, B, z0], [x1, B, z0], [x1, B, z1], [x0, B, z1]] },
  ];
  for (const plano of planos) {
    const arrays = {
      a_position: { numComponents: 3, data: plano.esquinas.flat() },
      a_texCoord: { numComponents: 2, data: plano.uv.flat() },
      indices: { numComponents: 3, data: [0, 1, 2, 0, 2, 3] },
    };
    const bufferInfo = twgl.createBufferInfoFromArrays(gl, arrays);
    cielo.push({
      bufferInfo: bufferInfo,
      vao: twgl.createVAOFromBufferInfo(gl, programaCielo, bufferInfo),
      textura: twgl.createTexture(gl, { src: plano.textura, min: gl.LINEAR, mag: gl.LINEAR, wrap: gl.CLAMP_TO_EDGE }),
    });
  }
}
//& dibuja el cielo pegado a la orilla del mapa
//in: la matriz de vista-proyección y el color con el que se tiñe el cielo. out: nada
function dibujarCielo(viewProjection, tinte) {
  gl.useProgram(programaCielo.program);
  //el cielo no tapa nada: no escribe en la profundidad; el culling sigue prendido para que las paredes de enfrente (vistas desde afuera) no se dibujen
  gl.depthMask(false);
  for (const plano of cielo) {
    twgl.setUniforms(programaCielo, { u_worldViewProjection: viewProjection, u_texture: plano.textura, u_tinte: tinte });
    gl.bindVertexArray(plano.vao);
    twgl.drawBufferInfo(gl, plano.bufferInfo);
  }
  gl.depthMask(true);
}

//& mezcla dos colores
//in: los colores a y b y qué tanto de b (0 a 1). out: el color mezclado
function mezclar(a, b, t) {
  return a.map((v, i) => v + (b[i] - v) * t);
}

//& escoge el color del cielo según qué tan alto está el sol
//in: la altura del sol (0 en el horizonte, 1 arriba). out: el color (r, g, b, a)
function colorCielo(altura) {
  //cerca del horizonte es atardecer y conforme sube se vuelve blanco (día)
  return mezclar(CIELO.atardecer, CIELO.dia, Math.min(1, altura / 0.4));
}

//& mueve el sol en medio círculo según la hora y tiñe sus luces con el color del cielo
//in: la fase del día (0 = sale el sol, 0.5 = mediodía, 1 = se mete). out: el color del cielo
function actualizarSol(fase) {
  //el ángulo va de 0 a 180 grados (pi): el sol hace medio círculo encima de la ciudad
  //cos mueve el sol de un lado al otro y sin lo sube y lo baja; al terminar vuelve a salir por el mismo lado
  const angulo = fase * Math.PI;
  const altura = Math.sin(angulo);
  sol.position.x = centroCiudad[0] - RADIO_SOL * Math.cos(angulo);
  sol.position.y = RADIO_SOL * altura;
  sol.position.z = centroCiudad[1] + 10;

  const color = colorCielo(altura);
  sol.ambient = solBase.ambient.map((v, i) => v * color[i]);
  sol.diffuse = solBase.diffuse.map((v, i) => v * color[i]);
  sol.specular = solBase.specular.map((v, i) => v * color[i]);
  return color;
}

//& dibuja la escena en cada cuadro y pide un step nuevo cuando pasa el tiempo de un step
//in: nada. out: nada
async function dibujarEscena() {
  const ahora = Date.now();
  transcurrido += ahora - antes;
  antes = ahora;
  // qué tanto del step ya pasó (0 = recién empezó, 1 = ya terminó), para deslizar los coches
  const avance = Math.min(1.0, transcurrido / opciones.msPorStep);

  twgl.resizeCanvasToDisplaySize(gl.canvas);
  gl.viewport(0, 0, gl.canvas.width, gl.canvas.height);
  //el sol se mueve con los steps (fase de 0 a 1 es un día completo) y de ahí sale el color del cielo
  const fase = (FASE_INICIAL + (stepActual + avance) / opciones.stepsPorDia) % 1;
  const colorDelCielo = actualizarSol(fase);
  //el fondo es el suelo oscuro que se ve por donde el cubo no tiene cara de abajo
  gl.clearColor(SUELO[0] * colorDelCielo[0], SUELO[1] * colorDelCielo[1], SUELO[2] * colorDelCielo[2], 1);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.enable(gl.CULL_FACE);
  gl.enable(gl.DEPTH_TEST);

  scene.camera.checkKeys();
  const viewProjection = vistaProyeccion();
  dibujarCielo(viewProjection, colorDelCielo);
  gl.useProgram(programa.program);

  // las luces de los semáforos van en dos arreglos largos;
  // su posición es la del foco encendido (se calcula en cambiarSemaforo)
  let posicionesSemaforos = [];
  let coloresSemaforos = [];
  for (const id in semaforos) {
    const s = semaforos[id];
    posicionesSemaforos = posicionesSemaforos.concat(s.posicionLuz);
    const k = lucesSemaforos.intensidad;
    coloresSemaforos = coloresSemaforos.concat([s.colorLuz[0] * k, s.colorLuz[1] * k, s.colorLuz[2] * k, 1.0]);
  }

  // uniforms de las luces del sol y de los semaforos
  twgl.setUniforms(programa, {
    u_lightWorldPosition: sol.posArray,
    u_viewWorldPosition: scene.camera.posArray,
    u_ambientLight: sol.ambient,
    u_diffuseLight: sol.diffuse,
    u_specularLight: sol.specular,
    u_numSemaforos: posicionesSemaforos.length / 3,
    u_posicionesSemaforos: posicionesSemaforos,
    u_coloresSemaforos: coloresSemaforos,
    u_constant: lucesSemaforos.constant,
    u_linear: lucesSemaforos.linear,
    u_quadratic: lucesSemaforos.quadratic,
  });

  for (const objeto of fijos) {
    dibujarObjeto(objeto, viewProjection);
  }
  for (const id in semaforos) {
    dibujarSemaforo(semaforos[id], viewProjection);
  }
  for (const id in coches) {
    animarCoche(coches[id], avance);
    dibujarCoche(coches[id], viewProjection);
  }

  if (transcurrido >= opciones.msPorStep && corriendo && !opciones.pausa) {
    transcurrido = 0;
    await avanzar();
  }

  requestAnimationFrame(dibujarEscena);
}

//& prepara la cámara apuntando al centro de la ciudad
//in: el ancho y el alto del mapa. out: nada
function prepararCamara(ancho, alto) {
  const camara = new Camera3D(0, 35, 0, 0.9, [0, 0, 10], [ancho / 2, 0, alto / 2]);
  scene.setCamera(camara);
  scene.camera.setupControls();
}

//& crea la luz general (el sol) arriba de la ciudad
//in: el ancho y el alto del mapa. out: nada
function prepararLuz(ancho, alto) {
  sol = new Light3D(
    0,
    [ancho / 2 + 10, 30, alto / 2 + 10], // posición
    [0.35, 0.35, 0.35, 1.0], // ambiental
    [1.0, 1.0, 1.0, 1.0], // difusa
    [0.3, 0.3, 0.3, 1.0], // especular
  );
  scene.addLight(sol);
  //se guardan los colores originales del sol, porque cada cuadro se les aplica el tinte de la hora
  solBase = { ambient: [...sol.ambient], diffuse: [...sol.diffuse], specular: [...sol.specular] };
  centroCiudad = [ancho / 2, alto / 2];
}

//& manda al servidor cada cuántos steps salen coches y cuántos suma cada esquina
//in: nada. out: nada
async function enviarConfig() {
  await pedir(`config?intervalo=${opciones.intervaloCoches}&cochesPorEsquina=${opciones.cochesPorEsquina}`);
}

//& menú para cambiar la velocidad, pausar y mover la luz
//in: nada. out: nada
function prepararMenu() {
  const gui = new GUI();
  gui.add(opciones, 'msPorStep', 0, 1000).step(10).name('ms por step');
  gui.add(opciones, 'pausa').name('pausa');
  
  // controles de los coches: slider o se puede escribir el número
  const carpetaCoches = gui.addFolder('Coches:');
  carpetaCoches.add(opciones, 'intervaloCoches', 1, 50).step(1).name('cada cuántos steps').onFinishChange(enviarConfig);
  carpetaCoches.add(opciones, 'cochesPorEsquina', 1, 10).step(1).name('coches por esquina').onFinishChange(enviarConfig);

  // controles de la luz y de qué tan rápido cruza el sol
  const carpetaLuz = gui.addFolder('Luz:');
  carpetaLuz.add(opciones, 'stepsPorDia', 20, 1000).step(10).name('steps por día');
  carpetaLuz.addColor(solBase, 'ambient');
  carpetaLuz.addColor(solBase, 'diffuse');
  carpetaLuz.addColor(solBase, 'specular');
  carpetaLuz.close();
}

//& prepara todos los modelos: el cubo, los .obj de la clase y las variantes de edificio
//in: nada. out: nada
function prepararModelos() {
  modelos.cubo = crearCubo();
  modelos.coche = prepararModelo(loadObj(cocheObj, loadMtl(cocheMtl)));
  modelos.rueda = prepararModelo(loadObj(ruedaObj));
  modelos.semaforo = prepararModelo(loadObj(semaforoObj, loadMtl(semaforoMtl)));
  modelos.edificios = variantesEdificios().map(prepararModelo);
}


//& arranca todo: webgl, el modelo en el servidor, la escena y el ciclo de dibujo
//in: nada. out: nada
async function main() {
  const canvas = document.querySelector('canvas');
  gl = canvas.getContext('webgl2');
  programa = twgl.createProgramInfo(gl, [vsGLSL, fsGLSL]);

  prepararModelos();

  programaCielo = twgl.createProgramInfo(gl, [vsCieloGLSL, fsCieloGLSL]);


  try {
    //el modelo se crea con los valores del menú, así la primera salida de coches ya los usa
    const mapa = await pedir(`init?intervalo=${opciones.intervaloCoches}&cochesPorEsquina=${opciones.cochesPorEsquina}`, true);
    altoMapa = mapa.height;
    prepararCamara(mapa.width, mapa.height);
    prepararLuz(mapa.width, mapa.height);
    crearCielo(mapa.width, mapa.height);
    await cargarFijos();
    await actualizarAgentes();
  } catch (error) {
    document.getElementById("info").textContent = "no se pudo conectar con city_server.py (¿está corriendo?)";
    console.log(error);
    return;
  }

  prepararMenu();
  antes = Date.now();
  dibujarEscena();
}

main();
