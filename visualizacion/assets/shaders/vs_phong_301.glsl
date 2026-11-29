#version 300 es
// vertex shader de phong 
// calcula la posición de cada vértice y los vectores que ocupa la iluminación
in vec4 a_position;
in vec3 a_normal;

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

void main() {
    // posición del vértice en pantalla
    gl_Position = u_worldViewProjection * a_position;

    // la normal se transforma con la inversa transpuesta del mundo,
    // así sigue perpendicular a la cara aunque el objeto esté escalado
    v_normal = mat3(u_worldInverseTransform) * a_normal;

    // posición del vértice en el mundo
    vec3 surfaceWorldPosition = (u_world * a_position).xyz;

    // dirección de la superficie hacia la luz y hacia la cámara
    v_surfaceToLight = u_lightWorldPosition - surfaceWorldPosition;
    v_surfaceToView = u_viewWorldPosition - surfaceWorldPosition;
}
