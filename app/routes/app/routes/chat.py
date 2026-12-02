"""
AsistIA - Rutas de Chat con IA
POST /api/chat/consulta
Permite acceso tanto a usuarios autenticados (estudiantes/funcionarios)
como a usuarios publicos / aspirantes (acceso libre sin login).
"""

import time
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import FuenteConocimiento, ConsultaChat, Area, Usuario
from app.schemas import ChatRequest, ChatResponse
from app.auth_service import get_optional_current_user
from app.gemini_service import consultar_gemini

router = APIRouter(prefix="/api/chat", tags=["Chat IA"])


@router.post("/consulta", response_model=ChatResponse)
def consulta_chat(
    datos: ChatRequest,
    db: Session = Depends(get_db),
    usuario_actual: Optional[dict] = Depends(get_optional_current_user),
):
    """
    Recibe la pregunta del usuario, busca fuentes verificadas del area
    y consulta a Google Gemini. Aplica Regla de Oro de Transparencia (RN-02).
    Registra la consulta en la base de datos con tiempo de respuesta y trazabilidad.
    """
    inicio = time.time()
    usuario_obj = None

    if usuario_actual:
        correo = usuario_actual.get("sub")
        usuario_obj = db.query(Usuario).filter(Usuario.correo == correo).first()

    # Obtener fuentes verificadas
    query_fuentes = db.query(FuenteConocimiento).filter(
        FuenteConocimiento.estado == "verificada"
    )

    if datos.area_id:
        area = db.query(Area).filter(
            Area.id == datos.area_id,
            Area.activa == True
        ).first()
        if not area:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Area con id={datos.area_id} no encontrada o inactiva.",
            )
        query_fuentes = query_fuentes.filter(
            FuenteConocimiento.area_id == datos.area_id
        )

    fuentes_db = query_fuentes.all()

    # Preparar dict para el servicio de IA
    fuentes_para_gemini = [
        {
            "id": f.id,
            "titulo": f.titulo,
            "referencia_normativa": f.referencia_normativa,
            "contenido_resumen": f.contenido_resumen,
            "contenido": f.contenido_resumen,
            "area_id": f.area_id,
        }
        for f in fuentes_db
    ]

    # Ejecutar consulta
    resultado = consultar_gemini(datos.pregunta, fuentes_para_gemini)
    tiempo_ms = int((time.time() - inicio) * 1000)

    # Registrar en base de datos
    nueva_consulta = ConsultaChat(
        usuario_id=usuario_obj.id if usuario_obj else None,
        area_id=datos.area_id,
        fuente_id=resultado.get("fuente_id"),
        pregunta=datos.pregunta,
        respuesta=resultado["respuesta"],
        fuente_utilizada=resultado["fuente_utilizada"],
        tiempo_respuesta_ms=tiempo_ms,
    )
    db.add(nueva_consulta)
    db.commit()

    return ChatResponse(
        respuesta=resultado["respuesta"],
        fuente_utilizada=resultado["fuente_utilizada"],
        fuente_titulo=resultado.get("fuente_titulo"),
        referencia_normativa=resultado.get("referencia_normativa"),
        motor=resultado.get("motor"),
        tiempo_ms=tiempo_ms,
    )
