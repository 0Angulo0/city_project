/*
lee el wavefront obj (.obj) y de sus materiales (.mtl) convierte el texto del archivo en los 
arreglos que webgl ocupa para dibujar 
* con base en el código de Gilberto Echeverría
 */

'use strict';

//& convierte las palabras de una línea en números
//in: las palabras de la línea y cuántos números se quieren. out: la lista de números
function numerosLinea(partes, cuantos) {
    return partes.slice(1, cuantos + 1).map(Number);
}

//& lee el texto de un .obj y arma los arreglos de vértices para webgl
//in: el texto del .obj y los materiales leídos de su .mtl. out: los arreglos para webgl
function loadObj(objString, materiales = {}) {

    // arreglos que se le pasan a webgl
    let arrays = {
        a_position: {
            numComponents: 3,
            data: [ ]
        },
        a_color: {
            numComponents: 4,
            data: [ ]
        },
        a_normal: {
            numComponents: 3,
            data: [ ]
        },
        a_texCoord: {
            numComponents: 2,
            data: [ ]
        }
    };

    // lo que se va leyendo del archivo + lugar de relleno
    const vertices = [[0, 0, 0]];
    const normales = [[0, 0, 0]];
    const texturas = [[0, 0]];

    // color de los triángulos, gris es el default
    let colorActual = [0.6, 0.6, 0.6, 1.0];

    const lineas = objString.split('\n');
    for (const linea of lineas) {
        const partes = linea.trim().split(/\s+/);

        if (partes[0] == 'v') {
            vertices.push(numerosLinea(partes, 3));
        }
        else if (partes[0] == 'vn') {
            normales.push(numerosLinea(partes, 3));
        }
        else if (partes[0] == 'vt') {
            texturas.push(numerosLinea(partes, 2));
        }
        else if (partes[0] == 'usemtl') {
            // los triángulos que siguen toman el color difuso (Kd) de ese material
            const material = materiales[partes[1]];
            if (material && material.Kd) {
                colorActual = [...material.Kd, 1.0];
            }
        }
        else if (partes[0] == 'f') {
            // cada una de las 3 esquinas viene como "vértice/textura/normal"
            for (const esquina of partes.slice(1)) {
                const [v, t, n] = esquina.split('/').map(Number);
                arrays.a_position.data.push(...vertices[v]);
                arrays.a_texCoord.data.push(...texturas[t]);
                arrays.a_normal.data.push(...normales[n]);
                arrays.a_color.data.push(...colorActual);
            }
        }
        // las demás líneas (comentarios #, o, g, s, mtllib) no se ocupan
    }

    return arrays;
}

//& lee el texto de un .mtl y guarda los colores de cada material
//in: el texto del .mtl. out: un objeto {nombre: {Ka, Kd, Ks, Ns}} con cada material
function loadMtl(mtlString) {
    const materiales = {};
    let actual = undefined;

    const lineas = mtlString.split('\n');
    for (const linea of lineas) {
        const partes = linea.trim().split(/\s+/);

        if (partes[0] == 'newmtl') {
            // empieza un material nuevo
            actual = {};
            materiales[partes[1]] = actual;
        }
        else if (actual == undefined) {
            // líneas antes del primer newmtl no son de ningún material
            continue;
        }
        else if (partes[0] == 'Ka') {
            actual.Ka = numerosLinea(partes, 3); // color ambiental
        }
        else if (partes[0] == 'Kd') {
            actual.Kd = numerosLinea(partes, 3); // color difuso
        }
        else if (partes[0] == 'Ks') {
            actual.Ks = numerosLinea(partes, 3); // color especular
        }
        else if (partes[0] == 'Ns') {
            actual.Ns = Number(partes[1]); // brillo (shininess)
        }
    }

    return materiales;
}

export { loadObj, loadMtl };
