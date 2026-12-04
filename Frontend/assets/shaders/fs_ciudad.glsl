#version 300 es
// con base en el código de Gilberto Echeverría
// la fórmula de difusa + especular es la MISMA para todas las luces;
// entre el sol y un semáforo solo cambian tres cosas:
//   - de dónde viene la luz: del sol o de la posición de ese semáforo
//   - de qué color es: blanco el sol, verde o rojo el semáforo según su estado
//   - si se debilita con la distancia: el sol no (ilumina por igual),
//     el semáforo sí (atenuación), así solo ilumina su esquina
//
// color final = ambiental + sol + (cada semáforo, atenuado) + emisivo
precision highp float;

// máximo de semáforos que caben
#define MAX_SEMAFOROS 50

in vec3 v_normal;
in vec3 v_surfaceToLight;
in vec3 v_surfaceToView;
in vec3 v_worldPosition;
//el color final del material es: color del objeto × color del vértice
in vec4 v_color;

// el sol blanco
uniform vec4 u_ambientLight;
uniform vec4 u_diffuseLight;
uniform vec4 u_specularLight;

// semaforos
uniform int u_numSemaforos; //cuantos hay
uniform vec3 u_posicionesSemaforos[MAX_SEMAFOROS];  //posicion
uniform vec4 u_coloresSemaforos[MAX_SEMAFOROS];  //color

// atenuación: la luz de un semáforo se debilita con la distancia d
// intensidad = 1 / (constante + lineal * d + cuadratica * d^2)
uniform float u_constant;
uniform float u_linear;
uniform float u_quadratic;

// material del objeto
uniform vec4 u_ambientColor;
uniform vec4 u_diffuseColor;
uniform vec4 u_specularColor;
uniform float u_shininess;
// color que el objeto emite por sí mismo (el foco del semáforo); negro para todo lo demás
uniform vec4 u_emisivo;

out vec4 outColor;

// parte difusa + especular 
vec4 difusaEspecular(vec3 normal, vec3 haciaLuz, vec3 haciaCamara, vec4 colorDifuso, vec4 colorEspecular) {
    // difusa: brilla más de frente
    float lambert = max(dot(normal, haciaLuz), 0.0);
    vec4 difusa = lambert * colorDifuso * u_diffuseColor * v_color;

    // especular: el brillo que rebota directo a la cámara
    vec3 reflejo = reflect(-haciaLuz, normal);
    float especular = 0.0;
    if (lambert > 0.0) {
        especular = pow(max(dot(haciaCamara, reflejo), 0.0), u_shininess);
    }
    return difusa + especular * colorEspecular * u_specularColor * v_color;
}

void main() {
    // se normalizan porque la gpu los interpola entre vértices
    vec3 normal = normalize(v_normal);
    vec3 haciaCamara = normalize(v_surfaceToView);
    vec3 haciaSol = normalize(v_surfaceToLight);

    // 1. ambiental: la luz que llega a todas las caras por igual
    vec4 color = u_ambientLight * u_ambientColor * v_color;

    // 2. el sol blanco, sin atenuación
    color += difusaEspecular(normal, haciaSol, haciaCamara, u_diffuseLight, u_specularLight);

    // 3. cada semáforo: la misma función, pero con su posición, su color y atenuada
    for (int i = 0; i < u_numSemaforos; i++) {
        vec3 haciaSemaforo = u_posicionesSemaforos[i] - v_worldPosition;
        float d = length(haciaSemaforo);
        float atenuacion = 1.0 / (u_constant + u_linear * d + u_quadratic * d * d);
        color += atenuacion * difusaEspecular(normal, normalize(haciaSemaforo), haciaCamara,
                                              u_coloresSemaforos[i], u_coloresSemaforos[i]);
    }

    // 4. el foco brilla por sí solo 
    color += u_emisivo;

    outColor = vec4(color.rgb, 1.0);
}
