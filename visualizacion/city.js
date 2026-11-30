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

// shaders de iluminación: phong con el sol más una luz por semáforo
import vsGLSL from './assets/shaders/vs_ciudad.glsl?raw';
import fsGLSL from './assets/shaders/fs_ciudad.glsl?raw';

// dirección del servidor de la ciudad (city_server.py)
const servidor = "http://localhost:8585/";

// color de cada tipo de cubo (r, g, b, a)
const COLORES = {
  calle: [0.25, 0.25, 0.28, 1],
  edificio: [0.45, 0.55, 0.7, 1],
  destino: [1.0, 0.8, 0.1, 1],
  verde: [0.1, 0.9, 0.2, 1],
  rojo: [0.95, 0.1, 0.1, 1],
  coche: [0.9, 0.3, 0.6, 1],
};

// opciones que se pueden cambiar desde el menú
const opciones = {
  msPorStep: 300,   // cuánto tarda cada step en la animación
  pausa: false,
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

const scene = new Scene3D();
let gl = undefined;
let programa = undefined;
// los objetos lo comparten y cambian solo su color
let cubo = undefined;
// la luz general de la ciudad (el sol)
let sol = undefined;

// alto del mapa, para voltear el eje z
let altoMapa = 0;
// objetos que no se mueven (calles, edificios, destinos)
const fijos = [];
// semáforos y coches, guardados por id
const semaforos = {};
const coches = {};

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

//& prepara el cubo base para webgl 
//in: nada. out: el objeto con el cubo listo para dibujarse
function crearCubo() {
  const base = new Object3D(-1);
  base.arrays = cubeFaceColors(1);
  base.bufferInfo = twgl.createBufferInfoFromArrays(gl, base.arrays);
  base.vao = twgl.createVAOFromBufferInfo(gl, programa, base.bufferInfo);
  return base;
}

//& crea un cubo con el color de su tipo
//in: el id, la posición (x, y, z), el tamaño (x, y, z) y el tipo de color. out: el objeto 3d
function crearObjeto(id, posicion, escala, tipo) {
  const objeto = new Object3D(id, posicion, [0, 0, 0], escala, COLORES[tipo]);
  objeto.bufferInfo = cubo.bufferInfo;
  objeto.vao = cubo.vao;
  return objeto;
}

//& pide al servidor las cosas que no se mueven y las agrega a la escena
//in: nada. out: nada
async function cargarFijos() {
  const calles = await pedir("getRoads");
  for (const c of calles.positions) {
    const [x, z] = aMundo(c.x, c.z);
    fijos.push(crearObjeto(c.id, [x, 0, z], [0.5, 0.05, 0.5], "calle"));
  }

  const edificios = await pedir("getObstacles");
  for (const e of edificios.positions) {
    const [x, z] = aMundo(e.x, e.z);
    fijos.push(crearObjeto(e.id, [x, 0.75, z], [0.45, 0.75, 0.45], "edificio"));
  }

  const destinos = await pedir("getDestinations");
  for (const d of destinos.positions) {
    const [x, z] = aMundo(d.x, d.z);
    fijos.push(crearObjeto(d.id, [x, 0.1, z], [0.5, 0.1, 0.5], "destino"));
  }

  const luces = await pedir("getTrafficLights");
  for (const s of luces.positions) {
    const [x, z] = aMundo(s.x, s.z);
    // la celda del semáforo también es calle
    fijos.push(crearObjeto("piso" + s.id, [x, 0, z], [0.5, 0.05, 0.5], "calle"));
    // el foco flota arriba de la calle para que los coches pasen debajo;
    // ahí mismo está su luz puntual
    semaforos[s.id] = crearObjeto(s.id, [x, 1.5, z], [0.2, 0.2, 0.2], s.verde ? "verde" : "rojo");
    // el foco brilla con su propio color (emisivo), para que se lea de lejos
    semaforos[s.id].emisivo = semaforos[s.id].color;
  }
}

//& pide al servidor dónde están los coches y el color de los semáforos
//in: nada. out: nada
async function actualizarAgentes() {
  const luces = await pedir("getTrafficLights");
  for (const s of luces.positions) {
    semaforos[s.id].color = s.verde ? COLORES.verde : COLORES.rojo;
    semaforos[s.id].emisivo = semaforos[s.id].color;
  }

  const datos = await pedir("getCars");
  const vistos = {};
  for (const c of datos.positions) {
    const [x, z] = aMundo(c.x, c.z);
    vistos[c.id] = true;
    if (coches[c.id] == undefined) {
      coches[c.id] = crearObjeto(c.id, [x, 0.3, z], [0.4, 0.2, 0.25], "coche"); //cohce nuevo: aparece donde está, sin animación
      coches[c.id].desde = [x, z];
    } else {
      coches[c.id].desde = [coches[c.id].hasta[0], coches[c.id].hasta[1]]; //coche existente: se anima desde donde estaba hasta su celda nueva
    }
    coches[c.id].hasta = [x, z];
    // el cubo es más largo en x; se gira 90 grados si va hacia arriba o abajo del mapa
    coches[c.id].rotRad.y = (c.direccion == "Up" || c.direccion == "Down") ? Math.PI / 2 : 0;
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
  await actualizarAgentes();
  const textoEstado = corriendo ? "" : " (la simulación se detuvo)";
  document.getElementById("info").textContent =
    `step ${resultado.currentStep} · ${Object.keys(coches).length} coches · ${resultado.cochesLlegaron} llegaron${textoEstado}`;
}

//& dibuja un objeto con su matriz de transformación y su material
//in: el objeto y la matriz de vista-proyección. out: nada
function dibujarObjeto(objeto, viewProjection) {
  // matriz del mundo. primero escala, luego gira y al final se mueve a su lugar
  let mundo = M4.identity();
  mundo = M4.multiply(M4.scale(objeto.scaArray), mundo);
  mundo = M4.multiply(M4.rotationY(objeto.rotRad.y), mundo);
  mundo = M4.multiply(M4.translation(objeto.posArray), mundo);

  // matriz para las normales: la inversa transpuesta del mundo
  const normales = M4.transpose(M4.inverse(mundo));

  //uniforms de objetos
  twgl.setUniforms(programa, {
    u_world: mundo,
    u_worldInverseTransform: normales,
    u_worldViewProjection: M4.multiply(viewProjection, mundo),
    u_ambientColor: objeto.color,
    u_diffuseColor: objeto.color,
    u_specularColor: objeto.color,
    u_shininess: objeto.shininess,
    // solo los semáforos tienen emisivo
    u_emisivo: objeto.emisivo || NEGRO,
  });
  gl.bindVertexArray(objeto.vao);
  twgl.drawBufferInfo(gl, objeto.bufferInfo);
}

//& arma la matriz de la cámara y de la perspectiva
//in: nada. out: la matriz de vista-proyección
function vistaProyeccion() {
  const fov = 60 * Math.PI / 180;
  const aspecto = gl.canvas.clientWidth / gl.canvas.clientHeight;
  const proyeccion = M4.perspective(fov, aspecto, 1, 200);
  const camara = M4.lookAt(scene.camera.posArray, scene.camera.targetArray, [0, 1, 0]);
  return M4.multiply(proyeccion, M4.inverse(camara));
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
  gl.clearColor(0.85, 0.92, 1.0, 1);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.enable(gl.CULL_FACE);
  gl.enable(gl.DEPTH_TEST);

  scene.camera.checkKeys();
  const viewProjection = vistaProyeccion();
  gl.useProgram(programa.program);

  // las luces de los semáforos van en dos arreglos largos 
  let posicionesSemaforos = [];
  let coloresSemaforos = [];
  for (const id in semaforos) {
    const s = semaforos[id];
    posicionesSemaforos = posicionesSemaforos.concat(s.posArray);
    const k = lucesSemaforos.intensidad;
    coloresSemaforos = coloresSemaforos.concat([s.color[0] * k, s.color[1] * k, s.color[2] * k, 1.0]);
  }

  // uniforms de las luces del sol y de los semaforos
  twgl.setUniforms(programa, {
    u_lightWorldPosition: sol.posArray,
    u_viewWorldPosition: scene.camera.posArray,
    u_ambientLight: sol.ambient,
    u_diffuseLight: sol.diffuse,
    u_specularLight: sol.specular,
    u_numSemaforos: Object.keys(semaforos).length,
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
    dibujarObjeto(semaforos[id], viewProjection);
  }
  for (const id in coches) {
    const coche = coches[id];
    // interpolación lineal entre la celda anterior y la nueva
    coche.position.x = coche.desde[0] + (coche.hasta[0] - coche.desde[0]) * avance;
    coche.position.z = coche.desde[1] + (coche.hasta[1] - coche.desde[1]) * avance;
    dibujarObjeto(coche, viewProjection);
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
}

//& menú para cambiar la velocidad, pausar y mover la luz
//in: nada. out: nada
function prepararMenu() {
  const gui = new GUI();
  gui.add(opciones, 'msPorStep', 50, 1000).step(10).name('ms por step');
  gui.add(opciones, 'pausa').name('pausa');

  // controles de la luz
  const carpetaLuz = gui.addFolder('Luz:');
  carpetaLuz.add(sol.position, 'x', -20, 60).decimals(1);
  carpetaLuz.add(sol.position, 'y', 1, 60).decimals(1);
  carpetaLuz.add(sol.position, 'z', -20, 60).decimals(1);
  carpetaLuz.addColor(sol, 'ambient');
  carpetaLuz.addColor(sol, 'diffuse');
  carpetaLuz.addColor(sol, 'specular');
  carpetaLuz.close();
}

//& arranca todo: webgl, el modelo en el servidor, la escena y el ciclo de dibujo
//in: nada. out: nada
async function main() {
  const canvas = document.querySelector('canvas');
  gl = canvas.getContext('webgl2');
  programa = twgl.createProgramInfo(gl, [vsGLSL, fsGLSL]);

  cubo = crearCubo();

  try {
    const mapa = await pedir("init", true);
    altoMapa = mapa.height;
    prepararCamara(mapa.width, mapa.height);
    prepararLuz(mapa.width, mapa.height);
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
