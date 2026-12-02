"""
AsistIA - Rutas de Fuentes de Conocimiento
GET  /api/fuentes            -> Lista fuentes (admin/usuario area)
PATCH /api/fuentes/{id}      -> Actualiza estado de una fuente
"""

from fastapi import APIRouter, Depends, HTTPException, status, Query
from sqlalchemy.orm import Session
from typing import List, Optional
from app.database import get_db
from app.models import FuenteConocimiento, Area
from app.schemas import FuenteResponse, FuenteUpdateRequest, FuenteCreateRequest
from app.auth_service import require_rol, get_current_user

router = APIRouter(prefix="/api/fuentes", tags=["Fuentes de Conocimiento"])


@router.get("", response_model=List[FuenteResponse])
def listar_fuentes(
    area_id: Optional[int] = Query(None, description="Filtrar por area"),
    estado: Optional[str] = Query(None, description="Filtrar por estado: verificada | pendiente | no_disponible"),
    db: Session = Depends(get_db),
    usuario_actual: dict = Depends(get_current_user),
):
    """
    Lista fuentes de conocimiento. Accesible por ADMIN_GENERAL y USUARIO_AREA.
    USUARIO_AREA solo ve las fuentes de su propia area.
    """
    rol = usuario_actual.get("rol", "")
    area_del_token = usuario_actual.get("area_id")

    if rol not in ("ADMIN_GENERAL", "USUARIO_AREA"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="No tiene permisos para ver fuentes.",
        )

    query = db.query(FuenteConocimiento)

    if rol == "USUARIO_AREA":
        query = query.filter(FuenteConocimiento.area_id == area_del_token)
    elif area_id:
        query = query.filter(FuenteConocimiento.area_id == area_id)

    if estado:
        query = query.filter(FuenteConocimiento.estado == estado)

    fuentes = query.order_by(FuenteConocimiento.creada_en.desc()).all()

    resultado = []
    for f in fuentes:
        area = db.query(Area).filter(Area.id == f.area_id).first()
        resultado.append(FuenteResponse(
            id=f.id,
            titulo=f.titulo,
            referencia_normativa=f.referencia_normativa,
            contenido=f.contenido_resumen,
            contenido_resumen=f.contenido_resumen,
            url_oficial=f.url_oficial,
            area_id=f.area_id,
            area_nombre=area.nombre if area else None,
            estado=f.estado,
            creada_en=f.creada_en,
        ))

    return resultado


@router.patch("/{fuente_id}", response_model=FuenteResponse)
def actualizar_estado_fuente(
    fuente_id: int,
    datos: FuenteUpdateRequest,
    db: Session = Depends(get_db),
    usuario_actual: dict = Depends(get_current_user),
):
    """
    Actualiza el estado de una fuente de conocimiento.
    ADMIN_GENERAL puede cambiar cualquier fuente.
    USUARIO_AREA solo puede cambiar fuentes de su area.
    """
    rol = usuario_actual.get("rol", "")
    area_del_token = usuario_actual.get("area_id")

    if rol not in ("ADMIN_GENERAL", "USUARIO_AREA"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="No tiene permisos para modificar fuentes.",
        )

    fuente = db.query(FuenteConocimiento).filter(
        FuenteConocimiento.id == fuente_id
    ).first()

    if not fuente:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Fuente con id={fuente_id} no encontrada.",
        )

    if rol == "USUARIO_AREA" and fuente.area_id != area_del_token:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Solo puede modificar fuentes de su propia area.",
        )

    fuente.estado = datos.estado
    db.commit()
    db.refresh(fuente)

    area = db.query(Area).filter(Area.id == fuente.area_id).first()

    return FuenteResponse(
        id=fuente.id,
        titulo=fuente.titulo,
        referencia_normativa=fuente.referencia_normativa,
        contenido=fuente.contenido_resumen,
        contenido_resumen=fuente.contenido_resumen,
        url_oficial=fuente.url_oficial,
        area_id=fuente.area_id,
        area_nombre=area.nombre if area else None,
        estado=fuente.estado,
        creada_en=fuente.creada_en,
    )


@router.post("", response_model=FuenteResponse, status_code=status.HTTP_201_CREATED)
def crear_fuente(
    datos: FuenteCreateRequest,
    db: Session = Depends(get_db),
    usuario_actual: dict = Depends(get_current_user),
):
    """
    Crea una nueva fuente normativa institucional.
    Permite registrar normativas desde el panel sin corromper vistas.
    """
    rol = usuario_actual.get("rol", "")
    area_del_token = usuario_actual.get("area_id")

    if rol not in ("ADMIN_GENERAL", "USUARIO_AREA"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="No tiene permisos para crear fuentes.",
        )

    area_final = datos.area_id
    if rol == "USUARIO_AREA":
        area_final = area_del_token

    area_obj = db.query(Area).filter(Area.id == area_final).first()
    if not area_obj:
        raise HTTPException(status_code=404, detail="Area no encontrada.")

    nueva = FuenteConocimiento(
        titulo=datos.titulo,
        referencia_normativa=datos.referencia_normativa,
        contenido=datos.contenido,
        contenido_resumen=datos.contenido_resumen or datos.contenido[:200],
        url_oficial=datos.url_oficial,
        area_id=area_final,
        estado=datos.estado or "verificada",
    )
    db.add(nueva)
    db.commit()
    db.refresh(nueva)

    return FuenteResponse(
        id=nueva.id,
        titulo=nueva.titulo,
        referencia_normativa=nueva.referencia_normativa,
        contenido=nueva.contenido_resumen,
        contenido_resumen=nueva.contenido_resumen,
        url_oficial=nueva.url_oficial,
        area_id=nueva.area_id,
        area_nombre=area_obj.nombre,
        estado=nueva.estado,
        creada_en=nueva.creada_en,
    )
