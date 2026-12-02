"""
AsistIA - Script de Siembra de Datos Institucionales (TEINCO)
Puebla la base de datos MySQL con roles, dependencias oficiales,
fuentes verificadas con referencias normativas y credenciales solicitadas.

Cuentas principales:
  - Administrador: administracion@teinco.edu.co  | Clave: 987654321
  - Estudiante:    1010101011@teinco.edu.co     | Clave: 123456789
"""

import os
import sys
sys.path.insert(0, os.path.dirname(__file__))

from dotenv import load_dotenv
load_dotenv()

from app.database import SessionLocal, engine, Base
from app.models import Rol, Area, Usuario, FuenteConocimiento
from app.auth_service import hashear_password


def sembrar():
    # Crear tablas si no existen
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()

    try:
        print("[AsistIA] Verificando e insertando datos institucionales TEINCO...")

        # ── 1. ROLES (RBAC) ───────────────────────────────────────────────────
        roles_data = [
            ("ADMIN_GENERAL", "Administrador con acceso total al dashboard, fuentes y auditoría"),
            ("USUARIO_AREA", "Funcionario o coordinador de una división específica"),
            ("ESTUDIANTE", "Estudiante de TEINCO identificado por cédula en correo"),
        ]

        roles_dict = {}
        for nombre, desc in roles_data:
            rol = db.query(Rol).filter(Rol.nombre == nombre).first()
            if not rol:
                rol = Rol(nombre=nombre, descripcion=desc)
                db.add(rol)
                db.flush()
            roles_dict[nombre] = rol

        # ── 2. ÁREAS INSTITUCIONALES OFICIALES TEINCO ─────────────────────────
        areas_data = [
            ("Admisiones", "ADM", "Orientación a aspirantes, inscripciones, homologaciones y liquidación."),
            ("Registro y Control", "REG", "Certificados de notas, matrículas, transferencias internas y reglamento estudiantil."),
            ("Bienestar", "BIE", "Apoyo socioeconómico, becas, acompañamiento psicosocial, salud y deportes."),
            ("DITA", "DIT", "División de Investigación de Tecnología Aplicada, semilleros y proyectos formativos."),
        ]

        areas_dict = {}
        for nombre, codigo, desc in areas_data:
            area = db.query(Area).filter(Area.nombre == nombre).first()
            if not area:
                area = Area(nombre=nombre, codigo_interno=codigo, descripcion=desc, activa=True)
                db.add(area)
                db.flush()
            else:
                area.codigo_interno = codigo
                area.descripcion = desc
            areas_dict[nombre] = area

        db.commit()

        # ── 3. USUARIOS (Con contraseñas solicitadas con bcrypt) ───────────────
        usuarios_data = [
            # Administrador principal solicitado
            {
                "correo": "administracion@teinco.edu.co",
                "nombre": "Administración TEINCO",
                "clave": "987654321",
                "rol": roles_dict["ADMIN_GENERAL"],
                "area": None,
            },
            # Administrador alterno de respaldo
            {
                "correo": "admin@teinco.edu.co",
                "nombre": "Superadmin AsistIA",
                "clave": "987654321",
                "rol": roles_dict["ADMIN_GENERAL"],
                "area": None,
            },
            # Estudiante solicitado (identificado por cédula en el correo: RN-01)
            {
                "correo": "1010101011@teinco.edu.co",
                "nombre": "David Alejandro Tovar Polania",
                "clave": "123456789",
                "rol": roles_dict["ESTUDIANTE"],
                "area": None,
            },
            # Funcionarios de dependencia (para probar vista por área)
            {
                "correo": "admisiones@teinco.edu.co",
                "nombre": "Coordinadora de Admisiones",
                "clave": "Admisiones2024*",
                "rol": roles_dict["USUARIO_AREA"],
                "area": areas_dict["Admisiones"],
            },
            {
                "correo": "registro.control@teinco.edu.co",
                "nombre": "Jefe de Registro y Control",
                "clave": "Registro2024*",
                "rol": roles_dict["USUARIO_AREA"],
                "area": areas_dict["Registro y Control"],
            },
            {
                "correo": "bienestar@teinco.edu.co",
                "nombre": "Coordinador de Bienestar",
                "clave": "Bienestar2024*",
                "rol": roles_dict["USUARIO_AREA"],
                "area": areas_dict["Bienestar"],
            },
            {
                "correo": "dita@teinco.edu.co",
                "nombre": "Director DITA",
                "clave": "Dita2024*",
                "rol": roles_dict["USUARIO_AREA"],
                "area": areas_dict["DITA"],
            },
            # Cuentas de Gmail institucionales y de prueba autorizadas
            {
                "correo": "asistia.teinco@gmail.com",
                "nombre": "Soporte AsistIA Gmail",
                "clave": "Asistia2026*",
                "rol": roles_dict["ADMIN_GENERAL"],
                "area": None,
            },
            {
                "correo": "estudiante.teinco@gmail.com",
                "nombre": "Estudiante Google Gmail",
                "clave": "Gmail2026*",
                "rol": roles_dict["ESTUDIANTE"],
                "area": None,
            },
        ]

        for u in usuarios_data:
            user_obj = db.query(Usuario).filter(Usuario.correo == u["correo"]).first()
            hash_pw = hashear_password(u["clave"])
            if not user_obj:
                user_obj = Usuario(
                    nombre=u["nombre"],
                    correo=u["correo"],
                    contrasena_hash=hash_pw,
                    rol_id=u["rol"].id,
                    area_id=u["area"].id if u["area"] else None,
                    activo=True,
                )
                db.add(user_obj)
            else:
                user_obj.nombre = u["nombre"]
                user_obj.contrasena_hash = hash_pw
                user_obj.rol_id = u["rol"].id
                user_obj.area_id = u["area"].id if u["area"] else None
                user_obj.activo = True

        db.commit()

        # ── 4. FUENTES DE CONOCIMIENTO (Con referencias normativas) ───────────
        fuentes_data = [
            {
                "area": areas_dict["Admisiones"],
                "titulo": "Reglamento Estudiantil — Requisitos de Admisión e Ingreso",
                "referencia": "Reglamento Estudiantil · Art. 4 (RG-VRAC-03-001)",
                "resumen": (
                    "Para ingresar a los programas técnicos, tecnológicos y universitarios de TEINCO "
                    "(como Tecnología en Desarrollo de Software), el aspirante debe presentar: "
                    "formulario de inscripción web diligenciado, documento de identidad vigente y legible, "
                    "diploma o acta de grado de bachiller y reporte oficial de resultados del examen Saber 11 (ICFES). "
                    "La División de Admisiones efectúa la liquidación de matrícula ordinaria y coordina la inducción."
                ),
                "estado": "verificada",
                "url": "https://www.teinco.edu.co",
            },
            {
                "area": areas_dict["Registro y Control"],
                "titulo": "Reglamento Estudiantil — Transferencias Internas y Homologaciones",
                "referencia": "Reglamento Estudiantil · Art. 63 (RG-VRAC-03-001)",
                "resumen": (
                    "Las transferencias internas entre programas académicos de TEINCO deben radicarse formalmente ante la "
                    "División de Registro y Control Académico en las fechas fijadas en el calendario oficial. "
                    "Requisitos obligatorios: radicar solicitud formal, paz y salvo financiero y de biblioteca, "
                    "promedio ponderado acumulado no inferior a 3.5 y no encontrarse incurso en sanciones disciplinarias."
                ),
                "estado": "verificada",
                "url": "https://www.teinco.edu.co",
            },
            {
                "area": areas_dict["Bienestar"],
                "titulo": "Política Institucional de Bienestar Universitario",
                "referencia": "Acuerdo de Consejo Directivo No. 5-01 (27-11-2019)",
                "resumen": (
                    "Define oficialmente las cuatro áreas estructurales de bienestar en TEINCO: "
                    "1. Desarrollo humano y salud (orientación psicológica individual y grupal, apoyo psicosocial, atención en crisis). "
                    "2. Cultura (talleres de música, artes y expresión). "
                    "3. Recreación y deporte (torneos internos, acondicionamiento físico). "
                    "4. Preparación para el mundo laboral y egresados. "
                    "Todos los servicios son de acceso gratuito para los estudiantes activos."
                ),
                "estado": "verificada",
                "url": "https://campusvirtual.teinco.edu.co",
            },
            {
                "area": areas_dict["Bienestar"],
                "titulo": "Plan de Permanencia Estudiantil 'Acompáñame' y Sistema SAT",
                "referencia": "Plan de Permanencia Acompáñame · SAT TEINCO",
                "resumen": (
                    "Estrategia institucional para mitigar el riesgo de deserción y asegurar el éxito académico. "
                    "Incluye: Sistema de Alerta Temprana (SAT) para detección preventiva de dificultades académicas, "
                    "tutorías personalizadas en áreas críticas (matemáticas y programación), orientación vocacional, "
                    "asesoría psicológica y seguimiento continuo por parte del Comité de Permanencia."
                ),
                "estado": "verificada",
                "url": "https://campusvirtual.teinco.edu.co",
            },
            {
                "area": areas_dict["DITA"],
                "titulo": "Reglamento de Propiedad Intelectual — Proyectos y Trabajos de Grado",
                "referencia": "Acuerdo de Consejo Directivo No. 6-05 · Art. 39",
                "resumen": (
                    "El Artículo 39 establece de forma taxativa que los derechos patrimoniales y morales de autor "
                    "sobre trabajos de grado, proyectos productivos, tesis, monografías y software desarrollados por estudiantes "
                    "pertenecen exclusivamente al estudiante autor. Los docentes asesores actúan en calidad de directores "
                    "metodológicos sin ostentar derechos de autoría patrimonial sobre el producto final."
                ),
                "estado": "verificada",
                "url": "https://www.teinco.edu.co",
            },
            {
                "area": areas_dict["Registro y Control"],
                "titulo": "Manual de Procedimientos y Uso del Sistema SAYC",
                "referencia": "Manual del Sistema SAYC · GDC-P01-M02 (2026)",
                "resumen": (
                    "Regula los trámites académicos automatizados en TEINCO: "
                    "consulta de notas parciales y finales, prematrícula y matrícula de asignaturas por ciclo propedéutico, "
                    "solicitud de certificados oficiales de estudio y notas (tiempo de expedición: 2 a 3 días hábiles), "
                    "constancias de conducta y radicación de solicitudes PQRSFA con trazabilidad en línea."
                ),
                "estado": "verificada",
                "url": "https://www.teinco.edu.co",
            },
            {
                "area": areas_dict["Admisiones"],
                "titulo": "Catálogo de Programas Académicos y Prácticas Empresariales",
                "referencia": "Informe Institucional de Rendición de Cuentas TEINCO 2025",
                "resumen": (
                    "Oferta académica institucional por ciclos propedéuticos: Técnico Profesional, Tecnología en Desarrollo de Software "
                    "e Ingeniería de Sistemas. Programa de inserción laboral con más de 116 convenios empresariales activos "
                    "en el sector productivo y tecnológico de Bogotá y la región, con más de 148 estudiantes en prácticas formativas."
                ),
                "estado": "verificada",
                "url": "https://campusvirtual.teinco.edu.co",
            },
            {
                "area": areas_dict["DITA"],
                "titulo": "Estatuto de Investigación y Semilleros DITA",
                "referencia": "Estatuto de Investigación DITA · Art. 4",
                "resumen": (
                    "La Dirección de Investigación y Tecnología Aplicada (DITA) lidera los semilleros institucionales. "
                    "Los estudiantes de Tecnología en Desarrollo de Software pueden integrarse a líneas de desarrollo web moderno, "
                    "computación en la nube, sistemas distribuidos e inteligencia artificial aplicada (como el proyecto AsistIA) "
                    "para sustentar su alternativa de grado como proyecto productivo."
                ),
                "estado": "verificada",
                "url": "https://www.teinco.edu.co",
            },
            {
                "area": areas_dict["Bienestar"],
                "titulo": "Directorio Institucional, Sedes y Canales de Atención TEINCO",
                "referencia": "Directorio Oficial TEINCO 2026 (Sede 7 de Agosto)",
                "resumen": (
                    "Sede Principal 7 de Agosto: Av. Calle 63 # 22-39, Bogotá D.C. "
                    "Línea PBX: 601-7433200 / Móvil de atención: 3013337952. "
                    "Canales electrónicos oficiales: Bienestar Institucional: bienestar@teinco.edu.co | "
                    "Registro y Control: registroycontrol@campusvirtual.teinco.edu.co | "
                    "Admisiones: admisiones@teinco.edu.co | Portal web: https://www.teinco.edu.co. "
                    "Horario de atención: Lunes a viernes de 8:00 a.m. a 6:00 p.m. y sábados de 8:00 a.m. a 12:00 m."
                ),
                "estado": "verificada",
                "url": "https://www.teinco.edu.co",
            },
            {
                "area": areas_dict["Registro y Control"],
                "titulo": "Nuevo Procedimiento en Validación (Pendiente)",
                "referencia": "Propuesta Consejo Académico 2026",
                "resumen": "Documento normativo en proceso de aprobación por el consejo directivo.",
                "estado": "pendiente",
                "url": None,
            },
        ]

        for f in fuentes_data:
            fuente_obj = db.query(FuenteConocimiento).filter(
                FuenteConocimiento.titulo == f["titulo"]
            ).first()
            if not fuente_obj:
                fuente_obj = FuenteConocimiento(
                    area_id=f["area"].id,
                    titulo=f["titulo"],
                    referencia_normativa=f["referencia"],
                    contenido_resumen=f["resumen"],
                    estado=f["estado"],
                    url_oficial=f["url"],
                )
                db.add(fuente_obj)
            else:
                fuente_obj.area_id = f["area"].id
                fuente_obj.referencia_normativa = f["referencia"]
                fuente_obj.contenido_resumen = f["resumen"]
                fuente_obj.estado = f["estado"]
                fuente_obj.url_oficial = f["url"]

        db.commit()

        print("\n" + "="*60)
        print("  [OK] DATOS SEMBRADOS CORRECTAMENTE EN MYSQL (asistia_teinco)")
        print("="*60)
        print("  Cuentas configuradas para pruebas:")
        print("   - ADMINISTRACION:")
        print("     Correo:     administracion@teinco.edu.co")
        print("     Contrasena: 987654321")
        print("     Rol:        ADMIN_GENERAL (Acceso total al dashboard)")
        print("\n   - ESTUDIANTE:")
        print("     Correo:     1010101011@teinco.edu.co")
        print("     Contrasena: 123456789")
        print("     Rol:        ESTUDIANTE (Deteccion por cedula RN-01)")
        print("\n   - FUNCIONARIOS DE AREA:")
        print("     Admisiones: admisiones@teinco.edu.co       / Admisiones2024*")
        print("     Registro:   registro.control@teinco.edu.co / Registro2024*")
        print("     Bienestar:  bienestar@teinco.edu.co        / Bienestar2024*")
        print("     DITA:       dita@teinco.edu.co             / Dita2024*")
        print("="*60)

    except Exception as e:
        db.rollback()
        print(f"[ERROR] al sembrar datos: {e}")
        raise
    finally:
        db.close()


if __name__ == "__main__":
    sembrar()
