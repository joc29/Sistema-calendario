# Sistema Calendario (FastAPI + PostgreSQL)

Base minima con FastAPI y PostgreSQL.

## Opcion recomendada: Docker (API + DB)

Requisitos:

- Docker Desktop

Levantar servicios:

```powershell
docker compose up --build -d
```

Ver estado:

```powershell
docker compose ps
```

Conexion a la DB (para pgAdmin/psql):

- Host: `127.0.0.1`
- Puerto: `5435`
- DB: `calendario`
- Usuario: `calendario_user`
- Password: `calendario_pass`

Endpoints:

- `http://127.0.0.1:8001/health`
- `http://127.0.0.1:8001/db-check`
- `http://127.0.0.1:8001/docs`

Parar servicios:

```powershell
docker compose down
```

## Opcion local sin Docker

1. Copia variables de entorno:
   - `Copy-Item .env.example .env`
2. Ajusta `DATABASE_URL` segun tu PostgreSQL local
3. Ejecuta:

```powershell
py -m uvicorn app.main:app --reload
```
