"""
AsistIA - Esquemas Pydantic v2
Validacion de datos de entrada y salida de la API
"""

from pydantic import BaseModel, EmailStr, field_validator
from typing import Optional, List
from datetime import datetime


# ─── Autenticacion ────────────────────────────────────────────────────────────

class LoginRequest(BaseModel):
    correo: str
    contrasena: str


class LoginResponse(BaseModel):
    token: str
    rol: str
    nombre: str
    correo: Optional[str] = None
    area_id: Optional[int] = None
    area_nombre: Optional[str] = None


class SolicitudCuentaRequest(BaseModel):
    nombre: str
    correo: str
    area_solicitada: Optional[str] = None
    motivo: Optional[str] = None


class SolicitudCuentaResponse(BaseModel):
    id: int
    mensaje: str


# ─── Areas ────────────────────────────────────────────────────────────────────

class AreaResponse(BaseModel):
    id: int
    nombre: str
    codigo_interno: Optional[str] = None
    descripcion: Optional[str] = None

    class Config:
        from_attributes = True


# ─── Chat ─────────────────────────────────────────────────────────────────────

class ChatRequest(BaseModel):
    pregunta: str
    area_id: Optional[int] = None


class ChatResponse(BaseModel):
    respuesta: str
    fuente_utilizada: bool
    fuente_titulo: Optional[str] = None
    referencia_normativa: Optional[str] = None
    motor: Optional[str] = None
    tiempo_ms: Optional[int] = None


# ─── Fuentes de Conocimiento ──────────────────────────────────────────────────

class FuenteCreateRequest(BaseModel):
    titulo: str
    referencia_normativa: Optional[str] = None
    contenido: str
    contenido_resumen: Optional[str] = None
    url_oficial: Optional[str] = None
    area_id: int
    estado: Optional[str] = "verificada"


class FuenteResponse(BaseModel):
    id: int
    titulo: str
    referencia_normativa: Optional[str] = None
    contenido: Optional[str] = None
    contenido_resumen: Optional[str] = None
    url_oficial: Optional[str] = None
    area_id: int
    area_nombre: Optional[str] = None
    estado: str
    creada_en: Optional[datetime] = None

    class Config:
        from_attributes = True


class FuenteUpdateRequest(BaseModel):
    estado: str

    @field_validator("estado")
    @classmethod
    def validar_estado(cls, v: str) -> str:
        permitidos = {"verificada", "pendiente", "no_disponible"}
        if v not in permitidos:
            raise ValueError(f"Estado debe ser uno de: {permitidos}")
        return v


# ─── Reportes ─────────────────────────────────────────────────────────────────

class DistribucionArea(BaseModel):
    area: str
    total: int


class ReporteGeneralResponse(BaseModel):
    total_consultas: int
    porcentaje_con_fuente: float
    porcentaje_sin_clasificar: float
    distribucion_por_area: List[DistribucionArea]
    top_5_preguntas: List[str]


class ReporteAreaResponse(BaseModel):
    area_id: int
    area_nombre: str
    total_consultas: int
    porcentaje_con_fuente: float
    top_5_preguntas: List[str]
