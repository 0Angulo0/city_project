# con base en el código de Gilberto Echeverría (CompetitionSite/post_example.py)
import requests
import json
url = "http://10.49.12.56:5000/api/"

# validate_attempt solo revisa que el mensaje llegue bien; attempt sí lo registra en el concurso
endpoint = "validate_attempt"

# métricas de la simulación en el step 1000 (semilla 42, salen coches cada 10 steps, 1 por esquina)
data = {
    "year" : 2026,
    "classroom" : 322,
    "name" : "Equipo 9",
    "current_cars": 24,
    "total_arrived": 380,
    "total_spawned": 404
}

headers = {
    "Content-Type": "application/json"
}

response = requests.post(url+endpoint, data=json.dumps(data), headers=headers)

print("Request " + "successful" if response.status_code == 200 else "failed", "Status code:", response.status_code)
print("Response:", response.json())
