"""
AsistIA - Configuracion de base de datos Dual (MySQL con Fallback automatico a SQLite)
Permite funcionamiento en entornos con MySQL 8.0 y en maquinas escolares/locales sin MySQL.
"""

import os
from sqlalchemy import create_engine
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import sessionmaker
from dotenv import load_dotenv

load_dotenv()

DB_HOST = os.getenv("DB_HOST", "localhost")
DB_PORT = os.getenv("DB_PORT", "3306")
DB_NAME = os.getenv("DB_NAME", "asistia_teinco")
DB_USER = os.getenv("DB_USER", "root")
DB_PASSWORD = os.getenv("DB_PASSWORD", "")
DB_FORCE_SQLITE = os.getenv("DB_FORCE_SQLITE", "false").lower() in ("true", "1", "yes")

SQLITE_PATH = os.path.join(os.path.dirname(os.path.dirname(__file__)), "asistia_teinco.db")
SQLITE_URL = f"sqlite:///{SQLITE_PATH}"
MYSQL_URL = f"mysql+pymysql://{DB_USER}:{DB_PASSWORD}@{DB_HOST}:{DB_PORT}/{DB_NAME}?charset=utf8mb4"

engine = None
TIPO_BD = "SQLite"

if not DB_FORCE_SQLITE:
    try:
        mysql_engine = create_engine(
            MYSQL_URL,
            echo=False,
            pool_pre_ping=True,
            pool_recycle=3600,
            connect_args={"connect_timeout": 1},
        )
        with mysql_engine.connect() as conn:
            pass
        engine = mysql_engine
        TIPO_BD = "MySQL 8.0"
        print(f"[AsistIA BD] Conectado exitosamente a MySQL: {DB_HOST}:{DB_PORT}/{DB_NAME}")
    except Exception as e:
        print(f"[AsistIA BD] MySQL no disponible ({e}). Activando fallback automatico a SQLite...")
        engine = None

if engine is None:
    engine = create_engine(
        SQLITE_URL,
        echo=False,
        connect_args={"check_same_thread": False},
    )
    TIPO_BD = "SQLite 3"
    print(f"[AsistIA BD] Base de datos activa: SQLite 3 ({SQLITE_PATH})")

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


def get_db():
    """Dependencia FastAPI para sesion de base de datos."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
