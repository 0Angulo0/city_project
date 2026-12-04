# con base en el Dockerfile de la clase
# imagen del backend: el modelo de la ciudad (mesa) y el servidor flask en el puerto 8585
FROM python:3.12-slim

WORKDIR /app

# primero solo las librerías, así docker no las reinstala cada vez que cambia el código
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# el código: server/, traffic_base/ y city_files/ (los mapas se leen desde /app/city_files)
COPY . .

EXPOSE 8585

# 0.0.0.0 para que el servidor se pueda usar desde afuera del contenedor
ENV FLASK_HOST=0.0.0.0
ENV FLASK_PORT=8585
ENV FLASK_DEBUG=false
ENV PYTHONUNBUFFERED=1

# se corre con -m desde /app para que python encuentre traffic_base
CMD ["python", "-m", "server.city_server"]
