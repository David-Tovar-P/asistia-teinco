"""
AsistIA - Punto de Entrada Principal FastAPI
Configura la app, CORS, routers, evento de startup y montaje de Frontend estatico.
"""

import os
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from app.database import engine, Base, TIPO_BD
from app.routes import auth, chat, areas, reportes, fuentes, ia_config

# ─── Crear aplicacion FastAPI ─────────────────────────────────────────────────
app = FastAPI(
    title="AsistIA - API Backend Institucional",
    description=(
        "Sistema de asistente conversacional para la comunidad académica de TEINCO. "
        "Gestiona autenticación RBAC, consultas de IA con Google Gemini, "
        "repositorio de fuentes verificadas y módulo administrativo de reportes."
    ),
    version="1.0.0",
    contact={
        "name": "David Alejandro Tovar Polania",
        "email": "administracion@teinco.edu.co",
    },
)

# ─── CORS (permitir cualquier cliente local o frontend web) ───────────────────
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_origin_regex=".*",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ─── Incluir Routers ──────────────────────────────────────────────────────────
app.include_router(auth.router)
app.include_router(chat.router)
app.include_router(areas.router)
app.include_router(reportes.router)
app.include_router(fuentes.router)
app.include_router(ia_config.router)


# ─── Evento de Startup ────────────────────────────────────────────────────────
@app.on_event("startup")
async def startup_event():
    """
    Al iniciar el servidor:
    1. Crea todas las tablas si no existen.
    2. Siembra datos iniciales institucionales.
    """
    Base.metadata.create_all(bind=engine)
    try:
        from seed_data import sembrar
        sembrar()
    except Exception as e:
        print(f"[AsistIA] Advertencia en siembra inicial: {e}")


# ─── Rutas de estado y healthcheck ───────────────────────────────────────────
@app.get("/health")
@app.get("/api/estado-servidor")
def estado_servidor():
    return {
        "sistema": "AsistIA",
        "version": "1.0.0",
        "institucion": "TEINCO - Institución de Educación Superior",
        "estado": "operativo",
        "documentacion": "/docs",
    }


# ─── Servir Frontend Directamente desde FastAPI (Evita bloqueos de origen) ───
FRONTEND_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "frontend"))
if not os.path.exists(FRONTEND_DIR):
    FRONTEND_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "Q5_Frontend_Conectado"))
if os.path.exists(FRONTEND_DIR):
    app.mount("/", StaticFiles(directory=FRONTEND_DIR, html=True), name="frontend")
    print(f"[AsistIA Frontend] Frontend servido en http://127.0.0.1:8000 desde {FRONTEND_DIR}")


# ─── Punto de entrada directo ─────────────────────────────────────────────────
if __name__ == "__main__":
    import uvicorn

    host = os.getenv("APP_HOST", "127.0.0.1")
    port = int(os.getenv("APP_PORT", "8000"))
    uvicorn.run("app.main:app", host=host, port=port, reload=True)
