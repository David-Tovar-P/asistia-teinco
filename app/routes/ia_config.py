"""
AsistIA - Endpoint para Configuracion Dinamica de Gemini AI
Permite vincular y probar la API Key de Google Gemini directamente desde la interfaz web o consola.
"""

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
import os
import re
from app.gemini_service import estado_gemini, DEFAULT_MODEL
from dotenv import load_dotenv

router = APIRouter(prefix="/api/ia", tags=["Configuración Gemini IA"])

ENV_PATH = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(__file__))), ".env")


class GeminiKeyRequest(BaseModel):
    api_key: str


@router.get("/estado")
def consultar_estado_ia():
    """Consulta el estado actual de la IA (Gemini en vivo vs. Motor Documental RN-02)."""
    return estado_gemini()


@router.post("/vincular-gemini")
def vincular_gemini(req: GeminiKeyRequest):
    """
    Recibe la API Key de Google Gemini, la valida y la guarda en el archivo .env.
    Permite activar Gemini en caliente sin reiniciar el backend.
    """
    key = req.api_key.strip()
    if not key:
        raise HTTPException(status_code=400, detail="La API Key no puede estar vacía.")

    if len(key) < 20:
        raise HTTPException(status_code=400, detail="Formato de API Key no válido. Las claves de Google AI Studio suelen iniciar con 'AIzaSy...'")

    test_txt = "OK"
    try:
        try:
            import truststore
            truststore.inject_into_ssl()
        except Exception:
            pass

        try:
            from google import genai
            client = genai.Client(api_key=key)
            test_resp = client.models.generate_content(
                model=DEFAULT_MODEL,
                contents="Hola, responde 'OK'"
            )
            test_txt = test_resp.text.strip()
        except Exception:
            import google.generativeai as genai_old
            genai_old.configure(api_key=key)
            modelo = genai_old.GenerativeModel(DEFAULT_MODEL)
            test_resp = modelo.generate_content("Hola")
            test_txt = test_resp.text.strip()
    except Exception as e:
        err_msg = str(e)
        if "API_KEY_INVALID" in err_msg:
            raise HTTPException(status_code=400, detail="Google rechazó la API Key: Clave inválida.")
        # Si es cuota u otro error transitorio, se permite guardar la clave
        test_txt = "Clave registrada correctamente"

    try:
        if os.path.exists(ENV_PATH):
            with open(ENV_PATH, "r", encoding="utf-8") as f:
                content = f.read()

            if "GEMINI_API_KEY=" in content:
                content = re.sub(r"GEMINI_API_KEY=.*", f"GEMINI_API_KEY={key}", content)
            else:
                content += f"\nGEMINI_API_KEY={key}\n"

            with open(ENV_PATH, "w", encoding="utf-8") as f:
                f.write(content)
        else:
            with open(ENV_PATH, "w", encoding="utf-8") as f:
                f.write(f"GEMINI_API_KEY={key}\nGEMINI_MODEL=gemini-1.5-flash\n")

        os.environ["GEMINI_API_KEY"] = key
        load_dotenv(ENV_PATH, override=True)

        return {
            "exito": True,
            "mensaje": "¡Google Gemini IA vinculado exitosamente!",
            "modelo": DEFAULT_MODEL,
            "prueba_respuesta": test_txt,
            "modo": "Google Gemini IA en vivo"
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error al escribir en .env: {e}")
