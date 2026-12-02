"""
AsistIA - Rutas de Reportes
GET /api/reportes/general       -> Solo ADMIN_GENERAL
GET /api/reportes/area/{area_id} -> ADMIN_GENERAL o USUARIO_AREA (su propia area)
"""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from sqlalchemy import func
from typing import List
from app.database import get_db
from app.models import ConsultaChat, Area
from app.schemas import ReporteGeneralResponse, ReporteAreaResponse, DistribucionArea
from app.auth_service import require_rol, get_current_user

router = APIRouter(prefix="/api/reportes", tags=["Reportes"])


@router.get("/general", response_model=ReporteGeneralResponse)
def reporte_general(
    db: Session = Depends(get_db),
    usuario_actual: dict = Depends(require_rol("ADMIN_GENERAL")),
):
    """
    Reporte global del sistema. Solo accesible por ADMIN_GENERAL.
    Incluye: total consultas, % con fuente, distribucion por area, top 5 preguntas.
    """
    total = db.query(func.count(ConsultaChat.id)).scalar() or 0
    con_fuente = db.query(func.count(ConsultaChat.id)).filter(
        ConsultaChat.fuente_utilizada == True
    ).scalar() or 0
    sin_area = db.query(func.count(ConsultaChat.id)).filter(
        ConsultaChat.area_id == None
    ).scalar() or 0

    pct_con_fuente = round((con_fuente / total * 100), 1) if total > 0 else 0.0
    pct_sin_clasificar = round((sin_area / total * 100), 1) if total > 0 else 0.0

    # Distribucion por area
    distribucion_raw = (
        db.query(Area.nombre, func.count(ConsultaChat.id))
        .outerjoin(ConsultaChat, ConsultaChat.area_id == Area.id)
        .group_by(Area.id, Area.nombre)
        .all()
    )
    distribucion = [
        DistribucionArea(area=nombre, total=cnt)
        for nombre, cnt in distribucion_raw
    ]

    # Top 5 preguntas mas frecuentes
    top_preguntas_raw = (
        db.query(ConsultaChat.pregunta, func.count(ConsultaChat.id).label("frecuencia"))
        .group_by(ConsultaChat.pregunta)
        .order_by(func.count(ConsultaChat.id).desc())
        .limit(5)
        .all()
    )
    top_preguntas = [p for p, _ in top_preguntas_raw]

    return ReporteGeneralResponse(
        total_consultas=total,
        porcentaje_con_fuente=pct_con_fuente,
        porcentaje_sin_clasificar=pct_sin_clasificar,
        distribucion_por_area=distribucion,
        top_5_preguntas=top_preguntas,
    )


@router.get("/area/{area_id}", response_model=ReporteAreaResponse)
def reporte_por_area(
    area_id: int,
    db: Session = Depends(get_db),
    usuario_actual: dict = Depends(get_current_user),
):
    """
    Reporte filtrado por area.
    ADMIN_GENERAL puede ver cualquier area.
    USUARIO_AREA solo puede ver su propia area.
    """
    rol = usuario_actual.get("rol", "")
    area_del_token = usuario_actual.get("area_id")

    if rol not in ("ADMIN_GENERAL", "USUARIO_AREA"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="No tiene permisos para acceder a reportes.",
        )

    if rol == "USUARIO_AREA" and area_del_token != area_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Solo puede consultar el reporte de su propia area.",
        )

    area = db.query(Area).filter(Area.id == area_id).first()
    if not area:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Area {area_id} no encontrada.",
        )

    total = db.query(func.count(ConsultaChat.id)).filter(
        ConsultaChat.area_id == area_id
    ).scalar() or 0

    con_fuente = db.query(func.count(ConsultaChat.id)).filter(
        ConsultaChat.area_id == area_id,
        ConsultaChat.fuente_utilizada == True,
    ).scalar() or 0

    pct_con_fuente = round((con_fuente / total * 100), 1) if total > 0 else 0.0

    top_preguntas_raw = (
        db.query(ConsultaChat.pregunta, func.count(ConsultaChat.id).label("frecuencia"))
        .filter(ConsultaChat.area_id == area_id)
        .group_by(ConsultaChat.pregunta)
        .order_by(func.count(ConsultaChat.id).desc())
        .limit(5)
        .all()
    )
    top_preguntas = [p for p, _ in top_preguntas_raw]

    return ReporteAreaResponse(
        area_id=area_id,
        area_nombre=area.nombre,
        total_consultas=total,
        porcentaje_con_fuente=pct_con_fuente,
        top_5_preguntas=top_preguntas,
    )
