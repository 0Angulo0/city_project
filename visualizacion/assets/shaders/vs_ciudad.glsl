#version 300 es
// con base en el código de Gilberto Echeverría
// vertex shader del sol y semaforo
in vec4 a_position;
in vec3 a_normal;
// color de cada vértice
in vec4 a_color;

// uniforms de la escena
uniform vec3 u_lightWorldPosition;
uniform vec3 u_viewWorldPosition;

// uniforms de cada objeto
uniform mat4 u_world;
uniform mat4 u_worldInverseTransform;
uniform mat4 u_worldViewProjection;

out vec3 v_normal;
out vec3 v_surfaceToLight;
out vec3 v_surfaceToView;
out vec3 v_worldPosition;
out vec4 v_color;

void main() {
    // 0. el color del vértice pasa tal cual al fragment shader
    v_color = a_color;

    // 1. posición del vértice en pantalla
    gl_Position = u_worldViewProjection * a_position;

    // 2. la normal se transforma con la inversa transpuesta del mundo,
    //    así sigue perpendicular a la cara aunque el objeto esté escalado
    v_normal = mat3(u_worldInverseTransform) * a_normal;

    // 3. posición del vértice en el mundo
    v_worldPosition = (u_world * a_position).xyz;

    // 4. dirección hacia el sol y hacia la cámara
    v_surfaceToLight = u_lightWorldPosition - v_worldPosition;
    v_surfaceToView = u_viewWorldPosition - v_worldPosition;
}
