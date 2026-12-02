"""
AsistIA - Servicio de Inteligencia Artificial con Google Gemini
Implementa la Regla de Oro de Transparencia (RN-02):
  Gemini SOLO responde fundamentado en fuentes verificadas de TEINCO.
  Cuenta con mecanismo de tolerancia a fallos (RNF-08) para garantizar continuidad total.
"""

import os
from typing import List, Optional, Tuple
from dotenv import load_dotenv

# Inyeccion de certificados raiz de Windows para evitar errores SSL con APIs externas
try:
    import truststore
    truststore.inject_into_ssl()
except Exception:
    pass

load_dotenv()

DEFAULT_MODEL = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite")

MENSAJE_TRANSPARENCIA = (
    "En este momento AsistIA no cuenta con información verificable "
    "sobre esta consulta en las fuentes oficiales de TEINCO. "
    "Para garantizar la veracidad de tu trámite, por favor comunícate directamente "
    "con la División correspondiente o consulta los canales oficiales:\n\n"
    "• Portal Web: https://www.teinco.edu.co\n"
    "• Sede 7 de Agosto: Av. Calle 63 # 22-39, Bogotá D.C.\n"
    "• PBX: 601-7433200 / Móvil: 3013337952\n"
    "• Bienestar Institucional: bienestar@teinco.edu.co\n"
    "• Registro y Control: registroycontrol@campusvirtual.teinco.edu.co\n\n"
    "(Principio de transparencia institucional y cero alucinaciones RN-02)."
)

SYSTEM_PROMPT_TEMPLATE = """Eres AsistIA, el asistente virtual oficial de TEINCO (Corporación Tecnológica Industrial Colombiana).
Tu objetivo es orientar con precisión y calidez a aspirantes, estudiantes y funcionarios sobre trámites, admisiones, bienestar y normativas académicas.

REGLAS INSTITUCIONALES DE OBLIGATORIO CUMPLIMIENTO:
1. SOLO puedes responder utilizando los datos de las FUENTES OFICIALES VERIFICADAS suministradas a continuación.
2. NUNCA inventes fechas, costos, requisitos o artículos que no aparezcan expresamente en las fuentes.
3. Cita siempre la referencia normativa o procedimental que respalda la respuesta (ej. "[Reglamento Estudiantil Art. 63]").
4. Responde con tono profesional, empático, claro y bien estructurado (utiliza viñetas si es oportuno).
5. Si las fuentes suministradas no resuelven con exactitud la pregunta, indícalo respetuosamente e invita al usuario a dirigirse a la dependencia de TEINCO correspondiente.

DATOS INSTITUCIONALES GENERALES:
- Institución: Corporación Tecnológica Industrial Colombiana (TEINCO).
- Modelo académico: Ciclos propedéuticos (Técnico Profesional → Tecnólogo → Profesional Universitario).
- Sedes Bogotá: Sede Principal (7 de Agosto, Av. Calle 63 # 22-39), Sede Avenida Caracas (Av. Caracas Nº 63-85).
- Sedes Mosquera: Sede Mosquera (Cra 5 No. 1 - 26 Centro), Punto de Información (Carrera 3 # 4 - 57).
- PBX Institucional: (601) 743 32 00 | WhatsApp Oficial: +57 301 333 79 56.
- Canales Digitales: coordinacionregistroycontrol@teinco.edu.co | lidercomercial@teinco.edu.co | bienestar@teinco.edu.co.
- Normativa Principal: Acuerdo No. 02-01 del 6 de febrero de 2025 (Reglamento Estudiantil Oficial, GAC-R01 v3).
- Financiación Oficial: Finky (QR/WhatsApp), ICETEX (Gestora Jennifer Acuña Reyes, jacunar@icetex.gov.co), FINCOMERCIO (Gestora Gloria Sánchez, 3015409403).

FUENTES OFICIALES VERIFICADAS SUMINISTRADAS:
{fuentes}

PREGUNTA DEL USUARIO:
{pregunta}

Respuesta oficial fundamentada:"""


def obtener_api_key() -> str:
    """Lee dinamicamente la API Key para detectar cambios en .env sin reiniciar."""
    env_path = os.path.join(os.path.dirname(os.path.dirname(__file__)), ".env")
    load_dotenv(dotenv_path=env_path, override=True)
    return os.getenv("GEMINI_API_KEY", "").strip()


def obtener_cliente_gemini():
    """Inicializa y retorna el cliente Gemini si la API Key esta configurada."""
    api_key = obtener_api_key()
    if not api_key:
        return None, None

    try:
        from google import genai
        client = genai.Client(api_key=api_key)
        return "new", client
    except Exception as e:
        print(f"[AsistIA IA] Error al configurar google.genai: {e}")

    try:
        import google.generativeai as genai
        genai.configure(api_key=api_key)
        modelo = genai.GenerativeModel(DEFAULT_MODEL)
        return "legacy", modelo
    except Exception as e:
        print(f"[AsistIA IA] Error al configurar google.generativeai: {e}")

    return None, None


def estado_gemini() -> dict:
    """Retorna el estado de disponibilidad del motor de IA."""
    api_key = obtener_api_key()
    if not api_key:
        return {
            "activo": False,
            "modelo": DEFAULT_MODEL,
            "modo": "Motor Documental TEINCO (Contingencia RN-02)",
            "mensaje": "Sin GEMINI_API_KEY configurada. Operando con respuestas documentales verificadas.",
        }
    tipo, cliente = obtener_cliente_gemini()
    if cliente:
        return {
            "activo": True,
            "modelo": DEFAULT_MODEL,
            "modo": "Google Gemini IA en vivo",
            "mensaje": f"Conectado a la API de Gemini ({DEFAULT_MODEL}).",
        }
    return {
        "activo": False,
        "modelo": DEFAULT_MODEL,
        "modo": "Motor Documental TEINCO (Fallback)",
        "mensaje": "Error al inicializar cliente de IA. Operando con motor documental local.",
    }


def construir_contexto_fuentes(fuentes: List[dict]) -> str:
    if not fuentes:
        return "(No hay fuentes disponibles para esta consulta)"
    partes = []
    for i, f in enumerate(fuentes, 1):
        ref = f.get("referencia_normativa") or f.get("referencia") or ""
        ref_txt = f" [Referencia: {ref}]" if ref else ""
        area_txt = f" (División: {f.get('area_nombre', 'Institucional')})" if f.get('area_nombre') else ""
        contenido = f.get("contenido_resumen") or f.get("contenido") or f.get("resumen", "")
        partes.append(f"--- FUENTE {i}: {f.get('titulo', 'Documento TEINCO')}{ref_txt}{area_txt} ---\n{contenido}")
    return "\n\n".join(partes)


def rankear_fuentes(pregunta: str, fuentes: List[dict], limite: int = 7) -> List[dict]:
    """Ordena y filtra las fuentes por relevancia léxica con respecto a la pregunta del usuario."""
    if len(fuentes) <= limite:
        return fuentes

    import re
    terminos = set(re.findall(r"\w{3,}", pregunta.lower()))
    stopwords = {"para", "como", "cual", "cuales", "donde", "cuando", "quien", "quienes",
                 "sobre", "entre", "estos", "estas", "este", "esta", "hago", "puedo",
                 "tiene", "tienen", "estan", "estoy", "hacer", "saber", "teinco"}
    keywords = {t for t in terminos if t not in stopwords}

    def puntaje(f):
        t_tit = (f.get("titulo") or "").lower()
        t_ref = (f.get("referencia_normativa") or "").lower()
        t_con = (f.get("contenido_resumen") or f.get("contenido") or "").lower()
        score = 0
        for kw in keywords:
            raiz = kw[:5] if len(kw) >= 5 else kw
            if kw in t_tit or raiz in t_tit:
                score += 6
            elif kw in t_ref or raiz in t_ref:
                score += 5
            elif kw in t_con or raiz in t_con:
                score += 2
        return score

    ordenadas = sorted(fuentes, key=puntaje, reverse=True)
    top = [f for f in ordenadas if puntaje(f) > 0]
    if len(top) < 3:
        return ordenadas[:limite]
    return top[:limite]


def consultar_gemini(
    pregunta: str,
    fuentes_verificadas: List[dict],
) -> dict:
    if not fuentes_verificadas:
        return {
            "respuesta": MENSAJE_TRANSPARENCIA,
            "fuente_utilizada": False,
            "fuente_titulo": None,
            "fuente_id": None,
            "referencia_normativa": None,
            "motor": "Transparencia RN-02",
        }

    # Seleccionar las fuentes más relevantes para la consulta
    fuentes_relevantes = rankear_fuentes(pregunta, fuentes_verificadas, limite=7)
    primera_fuente = fuentes_relevantes[0]
    titulo_fuente = primera_fuente.get("titulo")
    fuente_id = primera_fuente.get("id")
    ref_normativa = primera_fuente.get("referencia_normativa") or primera_fuente.get("referencia")

    tipo_cliente, cliente = obtener_cliente_gemini()

    if not cliente:
        resumenes = []
        for f in fuentes_relevantes:
            t = f.get("titulo")
            ref = f.get("referencia_normativa") or f.get("referencia")
            res = f.get("contenido_resumen") or f.get("contenido") or f.get("resumen", "")
            encabezado = f"📌 **{t}**" + (f" *({ref})*" if ref else "")
            resumenes.append(f"{encabezado}:\n{res}")

        cuerpo = "\n\n".join(resumenes)
        respuesta_final = (
            f"Información oficial verificada de TEINCO:\n\n{cuerpo}\n\n"
            f"*(Respuesta respaldada en la base normativa oficial institucional · RN-02)*"
        )
        return {
            "respuesta": respuesta_final,
            "fuente_utilizada": True,
            "fuente_titulo": titulo_fuente,
            "fuente_id": fuente_id,
            "referencia_normativa": ref_normativa,
            "motor": "Motor Documental TEINCO (RN-02)",
        }

    try:
        contexto = construir_contexto_fuentes(fuentes_relevantes)
        prompt_final = SYSTEM_PROMPT_TEMPLATE.format(
            fuentes=contexto,
            pregunta=pregunta,
        )

        modelos_candidatos = [
            DEFAULT_MODEL,
            "gemini-3.5-flash-lite",
            "gemini-3.5-flash",
            "gemini-3.8-flash",
            "gemini-3.1-flash-lite",
        ]
        modelos_a_probar = []
        for m in modelos_candidatos:
            if m not in modelos_a_probar:
                modelos_a_probar.append(m)

        texto_respuesta = ""
        modelo_exitoso = DEFAULT_MODEL
        ultimo_error = None

        for mod in modelos_a_probar:
            try:
                if tipo_cliente == "new":
                    resp = cliente.models.generate_content(
                        model=mod,
                        contents=prompt_final,
                    )
                    texto_respuesta = resp.text.strip()
                    modelo_exitoso = mod
                    break
                elif tipo_cliente == "legacy":
                    resp = cliente.generate_content(prompt_final)
                    texto_respuesta = resp.text.strip()
                    modelo_exitoso = DEFAULT_MODEL
                    break
            except Exception as ex:
                ultimo_error = ex
                print(f"[AsistIA IA] Fallo con modelo {mod} ({ex}). Probando siguiente modelo...")
                continue

        if not texto_respuesta:
            raise Exception(f"Todos los modelos de Gemini fallaron: {ultimo_error}")

        return {
            "respuesta": texto_respuesta,
            "fuente_utilizada": True,
            "fuente_titulo": titulo_fuente,
            "fuente_id": fuente_id,
            "referencia_normativa": ref_normativa,
            "motor": f"Google Gemini IA ({modelo_exitoso})",
        }

    except Exception as e:
        print(f"[AsistIA IA] Error en llamada a Gemini API ({e}). Activando fallback documental...")
        resumen = primera_fuente.get("contenido_resumen") or primera_fuente.get("contenido") or primera_fuente.get("resumen", "")
        return {
            "respuesta": (
                f"De acuerdo con la normativa oficial de TEINCO "
                f"({ref_normativa or titulo_fuente}):\n\n"
                f"{resumen}\n\n"
                f"*(Respuesta emitida desde repositorio institucional por contingencia de conectividad · RNF-08)*"
            ),
            "fuente_utilizada": True,
            "fuente_titulo": titulo_fuente,
            "fuente_id": fuente_id,
            "referencia_normativa": ref_normativa,
            "motor": "Motor Documental TEINCO (Contingencia RNF-08)",
        }
