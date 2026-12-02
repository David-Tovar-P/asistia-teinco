"""
AsistIA - Servicio de Autenticacion y Seguridad (Native bcrypt & JWT)
Soporta cuentas institucionales TEINCO y cuentas personales de Google (@gmail.com).
"""

import os
import jwt
import bcrypt
from typing import Optional
from datetime import datetime, timedelta, timezone
from fastapi import HTTPException, Depends, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from dotenv import load_dotenv

load_dotenv()

JWT_SECRET_KEY = os.getenv("JWT_SECRET_KEY", "asistia_clave_secreta_cambiar_en_produccion_2026")
JWT_ALGORITHM = os.getenv("JWT_ALGORITHM", "HS256")
JWT_EXPIRE_MINUTES = int(os.getenv("JWT_EXPIRE_MINUTES", "480"))

bearer_scheme = HTTPBearer()

DOMINIOS_PERMITIDOS = ("@teinco.edu.co", "@campusvirtual.teinco.edu.co", "@gmail.com")


def es_correo_valido(correo: str) -> bool:
    """Verifica si el correo pertenece a los dominios autorizados de TEINCO o Google Gmail."""
    if not correo or "@" not in correo:
        return False
    c = correo.lower().strip()
    return any(c.endswith(dom) for dom in DOMINIOS_PERMITIDOS)


def hashear_password(password: str) -> str:
    """Genera hash bcrypt nativo (compatible con Python 3.12 y 3.13)."""
    pwd_bytes = password.encode("utf-8")[:72]
    salt = bcrypt.gensalt(rounds=12)
    return bcrypt.hashpw(pwd_bytes, salt).decode("utf-8")


def verificar_password(contrasena_plana: str, contrasena_hash: str) -> bool:
    """Verifica contrasena plana contra hash bcrypt."""
    try:
        pwd_bytes = contrasena_plana.encode("utf-8")[:72]
        hash_bytes = contrasena_hash.encode("utf-8")
        return bcrypt.checkpw(pwd_bytes, hash_bytes)
    except Exception:
        return False


def detectar_rol_por_correo(correo: str) -> Optional[str]:
    """
    Regla de Negocio (RN-01):
    Si el prefijo del correo es solo digitos -> ESTUDIANTE.
    Si el correo es de Gmail (@gmail.com), se autoriza en la plataforma.
    """
    if not correo or "@" not in correo:
        return None
    prefijo = correo.split("@")[0].strip()
    if prefijo.isdigit():
        return "ESTUDIANTE"
    return None


def crear_token_jwt(data: dict, rol: str, area_id: int = None) -> str:
    payload = data.copy()
    payload.update({
        "rol": rol,
        "area_id": area_id,
        "exp": datetime.now(timezone.utc) + timedelta(minutes=JWT_EXPIRE_MINUTES),
        "iat": datetime.now(timezone.utc),
    })
    return jwt.encode(payload, JWT_SECRET_KEY, algorithm=JWT_ALGORITHM)


def verificar_token_jwt(token: str) -> dict:
    try:
        return jwt.decode(token, JWT_SECRET_KEY, algorithms=[JWT_ALGORITHM])
    except jwt.ExpiredSignatureError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token expirado. Inicie sesion nuevamente.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    except jwt.InvalidTokenError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token invalido.",
            headers={"WWW-Authenticate": "Bearer"},
        )


def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(bearer_scheme),
) -> dict:
    return verificar_token_jwt(credentials.credentials)


optional_bearer_scheme = HTTPBearer(auto_error=False)


def get_optional_current_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(optional_bearer_scheme),
) -> Optional[dict]:
    if not credentials or not credentials.credentials:
        return None
    try:
        return verificar_token_jwt(credentials.credentials)
    except Exception:
        return None


def require_rol(*roles_permitidos: str):
    def verificar(usuario_actual: dict = Depends(get_current_user)):
        rol_usuario = usuario_actual.get("rol", "")
        if rol_usuario not in roles_permitidos:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Acceso denegado. Se requiere uno de los roles: {list(roles_permitidos)}",
            )
        return usuario_actual
    return verificar
