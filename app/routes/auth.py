"""
AsistIA - Rutas de Autenticacion
POST /api/auth/login
POST /api/auth/solicitar-cuenta
POST /api/auth/logout
Soporta cuentas de TEINCO y auto-registro/acceso de cualquier cuenta de Gmail.
"""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import Usuario, Rol, Area, SolicitudCuenta
from app.schemas import LoginRequest, LoginResponse, SolicitudCuentaRequest, SolicitudCuentaResponse
from app.auth_service import (
    hashear_password,
    verificar_password,
    detectar_rol_por_correo,
    crear_token_jwt,
    es_correo_valido,
)

router = APIRouter(prefix="/api/auth", tags=["Autenticacion"])


@router.post("/login", response_model=LoginResponse)
def login(datos: LoginRequest, db: Session = Depends(get_db)):
    """
    Autentica al usuario con correo y contrasena.
    Soporta:
      1. Cuentas institucionales TEINCO (@teinco.edu.co).
      2. Cuentas de Google (@gmail.com): si no existe, la crea dinámicamente como estudiante/usuario.
      3. Detección automática de rol (ADMIN_GENERAL, USUARIO_AREA, ESTUDIANTE).
    """
    correo_limpio = datos.correo.strip().lower()
    clave = datos.contrasena.strip()

    # Buscar usuario en BD
    usuario = db.query(Usuario).filter(
        Usuario.correo.ilike(correo_limpio),
        Usuario.activo == True
    ).first()

    # Si es una cuenta de Gmail (@gmail.com) y no existe aún en BD, permitir acceso y crearla
    if not usuario and correo_limpio.endswith("@gmail.com"):
        rol_est = db.query(Rol).filter(Rol.nombre == "ESTUDIANTE").first()
        if not rol_est:
            rol_est = Rol(nombre="ESTUDIANTE", descripcion="Estudiante")
            db.add(rol_est)
            db.flush()

        nombre_generado = correo_limpio.split("@")[0].replace(".", " ").title()
        usuario = Usuario(
            nombre=nombre_generado,
            correo=correo_limpio,
            contrasena_hash=hashear_password(clave),
            rol_id=rol_est.id,
            area_id=None,
            activo=True,
        )
        db.add(usuario)
        db.commit()
        db.refresh(usuario)

    if not usuario or not verificar_password(clave, usuario.contrasena_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Correo o contraseña incorrectos.",
        )

    # Determinar rol: RN-01 (cédula en correo = ESTUDIANTE)
    rol_detectado = detectar_rol_por_correo(usuario.correo)
    if rol_detectado == "ESTUDIANTE":
        rol_final = "ESTUDIANTE"
    else:
        rol_final = usuario.rol.nombre if usuario.rol else "ESTUDIANTE"

    area_id = usuario.area_id
    area_nombre = usuario.area.nombre if usuario.area else None

    # Generar JWT
    token = crear_token_jwt(
        data={"sub": usuario.correo, "nombre": usuario.nombre},
        rol=rol_final,
        area_id=area_id,
    )

    return LoginResponse(
        token=token,
        rol=rol_final,
        nombre=usuario.nombre,
        correo=usuario.correo,
        area_id=area_id,
        area_nombre=area_nombre,
    )


@router.post("/solicitar-cuenta", response_model=SolicitudCuentaResponse)
def solicitar_cuenta(datos: SolicitudCuentaRequest, db: Session = Depends(get_db)):
    """
    Registra una solicitud de creacion de cuenta para un nuevo usuario del area.
    No requiere autenticacion. El administrador la revisa manualmente.
    """
    nueva_solicitud = SolicitudCuenta(
        nombre=datos.nombre,
        correo=datos.correo,
        area_solicitada=datos.area_solicitada,
        motivo=datos.motivo,
        estado="pendiente",
    )
    db.add(nueva_solicitud)
    db.commit()
    db.refresh(nueva_solicitud)

    return SolicitudCuentaResponse(
        id=nueva_solicitud.id,
        mensaje="Solicitud recibida correctamente. El administrador la revisara pronto.",
    )


@router.post("/logout")
def logout():
    return {"mensaje": "Sesion cerrada correctamente. Elimine el token del cliente."}
