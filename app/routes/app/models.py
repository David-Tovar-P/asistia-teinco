"""
AsistIA - Modelos ORM SQLAlchemy
Mapeo relacional de las 6 tablas MySQL del sistema institucional TEINCO.
Compatible al 100% con el diseño arquitectónico de Q2 (modelo_datos_mysql.sql).
"""

from sqlalchemy import (
    Column, Integer, String, Text, DateTime, Enum, ForeignKey, Boolean
)
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from app.database import Base


class Rol(Base):
    __tablename__ = "roles"

    id = Column(Integer, primary_key=True, autoincrement=True)
    nombre = Column(String(50), nullable=False, unique=True)  # ADMIN_GENERAL, USUARIO_AREA, ESTUDIANTE
    descripcion = Column(String(255), nullable=True)
    creado_en = Column(DateTime, server_default=func.now())

    usuarios = relationship("Usuario", back_populates="rol")


class Area(Base):
    __tablename__ = "areas"

    id = Column(Integer, primary_key=True, autoincrement=True)
    nombre = Column(String(100), nullable=False, unique=True)  # Admisiones, Registro y Control, Bienestar, DITA
    codigo_interno = Column(String(20), nullable=True, unique=True)  # ADM, REG, BIE, DIT
    descripcion = Column(Text, nullable=True)
    activa = Column(Boolean, default=True)
    creada_en = Column(DateTime, server_default=func.now())

    usuarios = relationship("Usuario", back_populates="area")
    fuentes = relationship("FuenteConocimiento", back_populates="area")
    consultas = relationship("ConsultaChat", back_populates="area")


class Usuario(Base):
    __tablename__ = "usuarios"

    id = Column(Integer, primary_key=True, autoincrement=True)
    nombre = Column(String(150), nullable=False)
    correo = Column(String(150), nullable=False, unique=True)
    contrasena_hash = Column(String(255), nullable=False)
    rol_id = Column(Integer, ForeignKey("roles.id"), nullable=False)
    area_id = Column(Integer, ForeignKey("areas.id"), nullable=True)  # NULL para ADMIN_GENERAL y ESTUDIANTE
    activo = Column(Boolean, default=True)
    ultimo_acceso = Column(DateTime, nullable=True)
    creado_en = Column(DateTime, server_default=func.now())

    rol = relationship("Rol", back_populates="usuarios")
    area = relationship("Area", back_populates="usuarios")
    consultas = relationship("ConsultaChat", back_populates="usuario")


class FuenteConocimiento(Base):
    __tablename__ = "fuentes_conocimiento"

    id = Column(Integer, primary_key=True, autoincrement=True)
    area_id = Column(Integer, ForeignKey("areas.id"), nullable=False)
    titulo = Column(String(200), nullable=False)
    referencia_normativa = Column(String(150), nullable=True)  # Ej. 'Reglamento Estudiantil Art. 63'
    contenido_resumen = Column(Text, nullable=False)
    estado = Column(
        Enum("verificada", "pendiente", "no_disponible"),
        default="verificada",
        nullable=False
    )
    url_oficial = Column(String(255), nullable=True)
    creada_en = Column(DateTime, server_default=func.now())
    actualizada_en = Column(DateTime, server_default=func.now(), onupdate=func.now())

    area = relationship("Area", back_populates="fuentes")
    consultas = relationship("ConsultaChat", back_populates="fuente")

    # Propiedad de retrocompatibilidad para código que consulte .contenido
    @property
    def contenido(self):
        return self.contenido_resumen


class ConsultaChat(Base):
    __tablename__ = "consultas_chat"

    id = Column(Integer, primary_key=True, autoincrement=True)
    usuario_id = Column(Integer, ForeignKey("usuarios.id"), nullable=True)
    area_id = Column(Integer, ForeignKey("areas.id"), nullable=True)
    fuente_id = Column(Integer, ForeignKey("fuentes_conocimiento.id"), nullable=True)
    pregunta = Column(Text, nullable=False)
    respuesta = Column(Text, nullable=True)
    fuente_utilizada = Column(Boolean, default=False)
    tiempo_respuesta_ms = Column(Integer, nullable=True)
    realizada_en = Column(DateTime, server_default=func.now())

    usuario = relationship("Usuario", back_populates="consultas")
    area = relationship("Area", back_populates="consultas")
    fuente = relationship("FuenteConocimiento", back_populates="consultas")


class SolicitudCuenta(Base):
    __tablename__ = "solicitudes_cuenta"

    id = Column(Integer, primary_key=True, autoincrement=True)
    nombre = Column(String(150), nullable=False)
    correo = Column(String(150), nullable=False)
    area_id = Column(Integer, ForeignKey("areas.id"), nullable=True)
    area_solicitada = Column(String(100), nullable=True)
    motivo = Column(Text, nullable=True)
    estado = Column(
        Enum("pendiente", "aprobada", "rechazada"),
        default="pendiente",
        nullable=False
    )
    solicitada_en = Column(DateTime, server_default=func.now())
