"""
AsistIA - Rutas de Areas
GET /api/areas
"""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from typing import List
from app.database import get_db
from app.models import Area
from app.schemas import AreaResponse

router = APIRouter(prefix="/api/areas", tags=["Areas"])


@router.get("", response_model=List[AreaResponse])
def listar_areas(db: Session = Depends(get_db)):
    """
    Retorna todas las areas activas del sistema.
    No requiere autenticacion (acceso publico para la pantalla de seleccion).
    """
    areas = db.query(Area).filter(Area.activa == True).order_by(Area.nombre).all()
    return areas
