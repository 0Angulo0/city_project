#version 300 es
// fragment shader de phong
// color final = luz ambiental + difusa + especular
precision highp float;

in vec3 v_normal;
in vec3 v_surfaceToLight;
in vec3 v_surfaceToView;

// uniforms de la escena (la luz)
uniform vec4 u_ambientLight;
uniform vec4 u_diffuseLight;
uniform vec4 u_specularLight;

// uniforms de cada objeto (su material)
uniform vec4 u_ambientColor;
uniform vec4 u_diffuseColor;
uniform vec4 u_specularColor;
uniform float u_shininess;

out vec4 outColor;

void main() {
    // se normalizan porque la gpu los interpola entre vértices y pierden su largo de 1
    vec3 normal = normalize(v_normal);
    vec3 surfToLightDirection = normalize(v_surfaceToLight);
    vec3 surfToViewDirection = normalize(v_surfaceToView);

    // ambiental: la luz que llega sin importar hacia dónde vea la cara
    vec4 ambientColor = u_ambientLight * u_ambientColor;

    // difusa (ley de lambert): más luz entre más de frente vea la cara a la luz;
    // si la cara le da la espalda a la luz, no recibe nada
    float lambert = max(dot(normal, surfToLightDirection), 0.0);
    vec4 diffuseColor = lambert * u_diffuseLight * u_diffuseColor;

    // especular: el brillo que rebota directo hacia la cámara
    vec3 reflectionVector = reflect(-surfToLightDirection, normal);
    float specular = 0.0;
    if (lambert > 0.0) {
        specular = pow(max(dot(surfToViewDirection, reflectionVector), 0.0), u_shininess);
    }
    vec4 specularColor = specular * u_specularLight * u_specularColor;

    // las tres partes se suman
    outColor = ambientColor + diffuseColor + specularColor;
}
