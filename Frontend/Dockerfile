# imagen del frontend: la visualización en webgl servida con vite en el puerto 5173
# vite 7 necesita node 20.19 o más nuevo
FROM node:22-slim

WORKDIR /app

# primero solo las dependencias, así docker no las reinstala cada vez que cambia el código
COPY package.json package-lock.json ./
RUN npm ci

COPY . .

EXPOSE 5173

# --host 0.0.0.0 para que la página se pueda abrir desde afuera del contenedor
# la página es http://localhost:5173/city.html
CMD ["npx", "vite", "--host", "0.0.0.0", "--port", "5173"]
