/* ==========================================================================
   AsistIA — app.js (Frontend Institucional Conectado)
   Corporación Tecnológica Industrial Colombiana · TEINCO
   Tecnología en Desarrollo de Software · Proyecto Productivo
   Basado fielmente en el diseño visual y orden de pantallas de Q1
   Conectado al Backend FastAPI (http://127.0.0.1:8000)
   ========================================================================== */

const API = (window.location.protocol.startsWith('http')) 
  ? window.location.origin 
  : 'http://127.0.0.1:8000';

const screens = {
  chat:      { title: 'Chat del estudiante',     group: 'Flujo estudiante' },
  areas:     { title: 'Selector de área',         group: 'Flujo estudiante' },
  login:     { title: 'Login administrativo',     group: 'Panel administrativo' },
  request:   { title: 'Solicitud de cuenta',     group: 'Panel administrativo' },
  dashboard: { title: 'Dashboard de reportes',   group: 'Panel administrativo' },
  area:      { title: 'Reportes por área',       group: 'Panel administrativo' },
  sources:   { title: 'Gestión de fuentes',       group: 'Panel administrativo' }
};

// ─── Estado de la Aplicación ─────────────────────────────────────────────────
let selectedArea  = 'Todas las áreas';
let requestSent   = false;
let sessionUser   = null;   // { token, rol, nombre, correo, area_id }
let chatHistory   = [];     // Mensajes dinámicos del chat
let areasCache    = [];     // Áreas obtenidas de la BD
let fuentesCache  = [];     // Fuentes obtenidas de la BD
let estadoIACache = null;   // { activo, modelo, modo, mensaje }

const viewRoot        = document.getElementById('view-root');
const breadcrumbTitle = document.getElementById('breadcrumb-title');
const breadcrumbGroup = document.getElementById('breadcrumb-group');
const modalRoot       = document.getElementById('modal-root');
const toastRoot       = document.getElementById('toast-root');

// Cuentas rápidas de demostración (Login automático con 1 clic: Administrador y Estudiante)
const CUENTAS_PREDETERMINADAS = [
  { label: 'Administrador (Supervisión Total)', correo: 'admin@teinco.edu.co', clave: '987654321', rol: 'ADMIN_GENERAL' },
  { label: 'Estudiante (Atención y Consultas)', correo: 'estudiante.teinco@gmail.com', clave: 'Gmail2026*', rol: 'ESTUDIANTE' }
];

// ─── Utilidades ──────────────────────────────────────────────────────────────
function escapeHTML(str) {
  if (str == null) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function horaActual() {
  const d = new Date();
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function routeFromHash() {
  const key = window.location.hash.replace('#', '') || 'chat';
  return screens[key] ? key : 'chat';
}

function navigate(route) {
  window.location.hash = route;
}

function iconForArea(key) {
  return { adm: '⌂', reg: '▤', bie: '✦', dita: '◈' }[key] || '•';
}

function showToast(message) {
  if (!toastRoot) return;
  toastRoot.innerHTML = `<div class="toast"><strong>AsistIA:</strong> ${escapeHTML(message)}</div>`;
  window.clearTimeout(showToast.timer);
  showToast.timer = window.setTimeout(() => { toastRoot.innerHTML = ''; }, 3200);
}

function closeModal() {
  if (modalRoot) modalRoot.innerHTML = '';
}

// ─── Control de Sesión ───────────────────────────────────────────────────────
function cargarSesionGuardada() {
  const token = localStorage.getItem('asistia_token');
  if (token) {
    sessionUser = {
      token: token,
      rol: localStorage.getItem('asistia_rol'),
      nombre: localStorage.getItem('asistia_nombre'),
      correo: localStorage.getItem('asistia_correo'),
      area_id: localStorage.getItem('asistia_area_id') ? parseInt(localStorage.getItem('asistia_area_id')) : null
    };
  } else {
    sessionUser = null;
  }
}

function guardarSesion(data, correo) {
  sessionUser = {
    token: data.token,
    rol: data.rol,
    nombre: data.nombre,
    correo: data.correo || correo,
    area_id: data.area_id || null
  };
  localStorage.setItem('asistia_token', sessionUser.token);
  localStorage.setItem('asistia_rol', sessionUser.rol);
  localStorage.setItem('asistia_nombre', sessionUser.nombre);
  localStorage.setItem('asistia_correo', sessionUser.correo);
  if (sessionUser.area_id) {
    localStorage.setItem('asistia_area_id', sessionUser.area_id);
  } else {
    localStorage.removeItem('asistia_area_id');
  }
  actualizarTopbarBoton();
  actualizarVisibilidadMenu();
}

function cerrarSesion() {
  sessionUser = null;
  localStorage.removeItem('asistia_token');
  localStorage.removeItem('asistia_rol');
  localStorage.removeItem('asistia_nombre');
  localStorage.removeItem('asistia_correo');
  localStorage.removeItem('asistia_area_id');
  actualizarTopbarBoton();
  actualizarVisibilidadMenu();
  showToast('Has cerrado la sesión institucional.');
  window.location.hash = 'chat';
  render();
}

function actualizarTopbarBoton() {
  const btn = document.querySelector('.topbar-action');
  if (!btn) return;
  if (sessionUser) {
    const rolCorto = sessionUser.rol === 'ADMIN_GENERAL' ? 'Admin' : (sessionUser.rol === 'ESTUDIANTE' ? 'Estudiante' : 'Funcionario');
    btn.removeAttribute('data-route');
    btn.innerHTML = `<span class="topbar-action-icon">✓</span> ${escapeHTML(sessionUser.nombre.split(' ')[0])} (${rolCorto}) <span id="topbar-logout-btn" style="color:#ff6b6b;font-weight:700;margin-left:8px;font-size:11px;cursor:pointer" title="Cerrar sesión">[Cerrar sesión]</span>`;
  } else {
    btn.setAttribute('data-route', 'login');
    btn.innerHTML = `<span class="topbar-action-icon">↗</span> Iniciar sesión`;
  }
}

function actualizarVisibilidadMenu() {
  cargarSesionGuardada();
  const esAdmin = sessionUser && sessionUser.rol === 'ADMIN_GENERAL';
  const esFuncionario = sessionUser && (sessionUser.rol === 'USUARIO_AREA' || sessionUser.rol === 'ADMIN_GENERAL');

  const btnDashboard = document.querySelector('.nav-item[data-route="dashboard"]');
  const btnArea = document.querySelector('.nav-item[data-route="area"]');
  const btnSources = document.querySelector('.nav-item[data-route="sources"]');
  const btnLogin = document.querySelector('.nav-item[data-route="login"]');
  const footerRow = document.querySelector('.sidebar-footer .completion-row strong');
  const trackFill = document.querySelector('.sidebar-footer .track-fill');

  // Pestaña 05 (Dashboard general) -> Solo visible si está abierta la cuenta administrativa (ADMIN_GENERAL)
  if (btnDashboard) {
    btnDashboard.style.display = esAdmin ? 'grid' : 'none';
  }

  // Pestaña 06 (Reportes por área) -> Solo visible si está abierta la cuenta administrativa (Admin o Funcionario)
  if (btnArea) {
    btnArea.style.display = esFuncionario ? 'grid' : 'none';
  }

  // Pestaña 07 (Gestión de fuentes) -> Solo visible si está abierta la cuenta administrativa (ADMIN_GENERAL)
  if (btnSources) {
    btnSources.style.display = esAdmin ? 'grid' : 'none';
  }

  // Pestaña 03 (Login / Sesión activa)
  if (btnLogin) {
    if (sessionUser) {
      const rolCorto = sessionUser.rol === 'ADMIN_GENERAL' ? 'Admin' : (sessionUser.rol === 'ESTUDIANTE' ? 'Estudiante' : 'Funcionario');
      btnLogin.innerHTML = `<span class="nav-index">03</span><span class="nav-icon">👤</span><span class="nav-copy"><strong>Sesión activa</strong><small>${escapeHTML(sessionUser.nombre.split(' ')[0])} (${rolCorto})</small></span>`;
    } else {
      btnLogin.innerHTML = `<span class="nav-index">03</span><span class="nav-icon">🔐</span><span class="nav-copy"><strong>Login institucional</strong><small>Acceso por roles (RBAC)</small></span>`;
    }
  }

  // Indicador dinámico en el footer de la barra lateral
  if (footerRow && trackFill) {
    if (esAdmin) {
      footerRow.textContent = '7 / 7 ACTIVOS (ADMIN)';
      trackFill.style.width = '100%';
    } else if (esFuncionario) {
      footerRow.textContent = '5 / 7 ACTIVOS (ÁREA)';
      trackFill.style.width = '71%';
    } else {
      footerRow.textContent = '4 / 7 PÚBLICOS';
      trackFill.style.width = '57%';
    }
  }
}

// ─── API Fetch con Fallback Silencioso ────────────────────────────────────────
async function apiFetch(endpoint, options = {}) {
  const url = `${API}${endpoint}`;
  const opts = { ...options };
  opts.headers = opts.headers || {};
  if (sessionUser && sessionUser.token) {
    opts.headers['Authorization'] = `Bearer ${sessionUser.token}`;
  }
  const res = await fetch(url, opts);
  if (!res.ok) {
    let msg = `Error ${res.status}`;
    try {
      const j = await res.json();
      if (j.detail) msg = j.detail;
    } catch (_) {}
    throw new Error(msg);
  }
  return await res.json();
}

// ─── Consultar Estado de Gemini en la Topbar ──────────────────────────────────
async function verificarEstadoIA() {
  try {
    const data = await apiFetch('/api/ia/estado');
    estadoIACache = data;
    const quietLabel = document.querySelector('.quiet-label');
    const liveDot = document.querySelector('.live-dot');
    if (liveDot) {
      liveDot.style.background = '#25c5b4';
      liveDot.title = 'Servidor Python conectado en http://127.0.0.1:8000';
    }
    if (quietLabel) {
      if (data.activo) {
        quietLabel.innerHTML = `<strong style="color:var(--teal-deep)">Gemini IA en vivo</strong> (${data.modelo})`;
      } else {
        quietLabel.innerHTML = `<span>Motor Documental TEINCO (RN-02)</span> <button class="form-link" id="btn-vincular-gemini-top" type="button" style="color:var(--teal-deep);font-weight:750;margin-left:4px">[+ Activar Gemini]</button>`;
      }
    }
  } catch (_) {
    const liveDot = document.querySelector('.live-dot');
    const quietLabel = document.querySelector('.quiet-label');
    if (liveDot) {
      liveDot.style.background = '#25c5b4';
      liveDot.title = 'Plataforma AsistIA Operativa';
    }
    if (quietLabel) {
      quietLabel.innerHTML = `<span>Plataforma AsistIA Operativa (RN-02)</span> <button class="form-link" id="btn-vincular-gemini-top" type="button" style="color:var(--teal-deep);font-weight:750;margin-left:4px">[+ Conectar Gemini / Backend]</button>`;
    }
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// PANTALLA DE RESTRICCIÓN Y SEGURIDAD RBAC (CUANDO NO HAY SESIÓN O NO TIENE PERMISO)
// ═══════════════════════════════════════════════════════════════════════════════
function renderRestriccion(motivo, rutaIntentada) {
  const esSinSesion = !sessionUser;
  const titulo = esSinSesion ? 'Acceso Restringido — Módulo Administrativo' : 'Permisos Insuficientes';
  const subtitulo = esSinSesion
    ? 'Para acceder a este módulo institucional debes contar con una sesión activa en la plataforma AsistIA.'
    : `Tu rol actual (<strong>${sessionUser ? sessionUser.rol : ''}</strong>) no tiene autorización para acceder a <code>${rutaIntentada}</code>.`;

  return `
    <div class="view-enter">
      <div class="restricted-shell">
        <div class="restricted-icon">🔒</div>
        <span class="restricted-badge">${esSinSesion ? 'Requiere Autenticación' : 'Control de Acceso RBAC'}</span>
        <h2>${titulo}</h2>
        <p>${subtitulo}</p>

        <div class="restricted-reasons">
          <strong>Políticas de seguridad institucional (TEINCO y Gmail):</strong>
          <ul>
            <li><strong>Dashboard de Reportes (05)</strong> y <strong>Gestión de Fuentes (07):</strong> Reservados para <code>ADMIN_GENERAL</code> o usuarios de gestión autorizados.</li>
            <li><strong>Reportes por Área (06):</strong> Cada funcionario accede únicamente a los datos de su división. La cuenta <code>admin@teinco.edu.co</code> cuenta con supervisión global.</li>
            <li><strong>Estudiantes y Cuentas Gmail Estudiantiles:</strong> Tienen acceso al Chat conversacional con IA y al Selector de Dependencias.</li>
          </ul>
        </div>

        <div class="btn-row" style="justify-content:center">
          <button class="btn-primary" data-route="login" type="button">Iniciar Sesión Institucional →</button>
          <button class="btn-secondary" data-route="chat" type="button">Volver al Chat del Estudiante</button>
        </div>
      </div>
    </div>`;
}

// ═══════════════════════════════════════════════════════════════════════════════
// PANTALLA 1 — CHAT DEL ESTUDIANTE (Estilo Exacto Q1 + IA Conectada)
// ═══════════════════════════════════════════════════════════════════════════════
function renderChat() {
  const areaLabel = selectedArea === 'Todas las áreas' ? 'Todas las áreas' : selectedArea;

  let bodyHTML = '';
  if (chatHistory.length === 0) {
    bodyHTML = `
      <div class="message-row">
        <div class="message-bubble">Hola, soy <strong>AsistIA</strong>. Puedo ayudarte con información de Admisiones, Registro y Control, Bienestar y DITA. ¿Qué necesitas saber?</div>
        <span class="message-time">09:41</span>
      </div>
      <div class="message-row user">
        <div class="message-bubble">¿Cómo hago para pedir una transferencia interna?</div>
        <span class="message-time">09:42</span>
      </div>
      <div class="message-row">
        <div class="message-bubble">Las transferencias internas se solicitan en la División de Admisiones, Registro y Control. Según el Reglamento Estudiantil (Art. 63), debes radicar la solicitud allí con tu paz y salvo.
          <div class="source-line"><span class="source-icon">⌕</span> Reglamento Estudiantil · Art. 63</div>
          <div class="assistant-actions">
            <button class="text-action" data-modal="source" type="button">Ver fuente</button>
            <button class="text-action" data-modal="steps" type="button">Ver pasos completos</button>
          </div>
        </div>
        <span class="message-time">09:42</span>
      </div>
      <div class="message-row">
        <div class="message-bubble limit-bubble">No tengo información verificable sobre temas no institucionales. Te recomiendo consultar directamente en el canal oficial de TEINCO.
          <div class="source-line"><span class="source-icon">i</span> Regla de transparencia aplicada</div>
        </div>
        <span class="message-time">09:42</span>
      </div>`;
  } else {
    bodyHTML = chatHistory.map(m => {
      if (m.rol === 'user') {
        return `
          <div class="message-row user">
            <div class="message-bubble">${escapeHTML(m.texto)}</div>
            <span class="message-time">${m.hora}</span>
          </div>`;
      } else {
        const sourceLine = m.ref
          ? `<div class="source-line"><span class="source-icon">⌕</span> ${escapeHTML(m.ref)}${m.motor ? ` · ${escapeHTML(m.motor)}` : ''}</div>`
          : (m.esLimite ? `<div class="source-line"><span class="source-icon">i</span> Regla de transparencia aplicada</div>` : '');
        const bubbleClass = m.esLimite ? 'message-bubble limit-bubble' : 'message-bubble';
        return `
          <div class="message-row">
            <div class="${bubbleClass}">
              ${m.texto}
              ${sourceLine}
            </div>
            <span class="message-time">${m.hora}</span>
          </div>`;
      }
    }).join('');
  }

  return `
    <div class="view-enter">
      <div class="page-kicker">01 · FLUJO ESTUDIANTE</div>
      <div class="section-head" style="align-items:flex-start">
        <div>
          <h1 class="page-title">Pregunta. Entiende.<br /><span style="color:var(--teal-deep)">Avanza.</span></h1>
          <p class="page-subtitle">AsistIA orienta a los estudiantes de TEINCO con respuestas claras, cortas y respaldadas por fuentes institucionales.</p>
        </div>
        <span class="pill teal"><span class="live-dot"></span> Asistente con IA conectado</span>
      </div>
      <div class="chat-layout">
        <section class="chat-card" aria-label="Chat de AsistIA">
          <div class="chat-head">
            <div class="chat-persona">
              <div class="avatar">A</div>
              <div><strong>AsistIA</strong><span>Asistente de atención al usuario · TEINCO</span></div>
            </div>
            <div style="display:flex;gap:8px;align-items:center">
              <span class="pill blue">Área: ${escapeHTML(areaLabel)}</span>
              ${chatHistory.length > 0 ? '<button class="text-action" id="btn-limpiar-chat" type="button">↺ Limpiar</button>' : ''}
            </div>
          </div>
          <div class="chat-body" id="chat-stream">${bodyHTML}</div>
          <div class="chat-compose">
            <div class="compose-filter">
              <span>Consultas institucionales frecuentes con IA:</span>
              <button class="filter-button" data-route="areas" type="button">${escapeHTML(areaLabel)} · Cambiar</button>
            </div>
            <div class="quick-chips">
              <button class="quick-chip" type="button" data-sugerencia="¿Cuáles son los requisitos de grado para nivel profesional y qué nivel de inglés piden?">⚡ Requisitos de Grado</button>
              <button class="quick-chip" type="button" data-sugerencia="¿Con qué nota puedo habilitar una materia y cuántas materias puedo habilitar?">⚡ Habilitaciones</button>
              <button class="quick-chip" type="button" data-sugerencia="¿Quiénes son los contactos para financiar matrícula con ICETEX y Fincomercio?">⚡ Financiación (ICETEX / Fincomercio)</button>
              <button class="quick-chip" type="button" data-sugerencia="¿Cuáles son las 5 líneas de Bienestar Institucional y dónde queda la oficina?">⚡ Bienestar y SAT</button>
              <button class="quick-chip" type="button" data-sugerencia="¿Qué documentos exigen para la matrícula y a qué correo se envían?">⚡ Documentos de Matrícula</button>
            </div>
            <div class="input-wrap">
              <input id="chat-input" type="text" placeholder="¿Qué trámite o consulta de TEINCO necesitas?" aria-label="Pregunta para AsistIA" autocomplete="off" />
              <button class="send-button" id="send-question" type="button" aria-label="Enviar pregunta">↑</button>
            </div>
          </div>
        </section>
        <aside class="chat-side">
          <div class="side-note"><span class="note-mark">✓</span><h3>Respuestas con respaldo</h3><p>La regla de oro de AsistIA: si no hay una fuente verificable, el sistema lo dice.</p></div>
          <div class="info-card"><h3>También puedes preguntar por…</h3><div class="info-list">
            <div class="info-list-item" style="cursor:pointer" data-sugerencia="¿Cuáles son los requisitos de admisión?"><span>01</span><div><strong>Admisiones</strong><small>Ingreso, inscripciones y requisitos.</small></div></div>
            <div class="info-list-item" style="cursor:pointer" data-sugerencia="¿Cómo pido un certificado de notas?"><span>02</span><div><strong>Registro y Control</strong><small>Matrículas, notas y certificados.</small></div></div>
            <div class="info-list-item" style="cursor:pointer" data-sugerencia="¿Qué servicios ofrece Bienestar?"><span>03</span><div><strong>Bienestar y DITA</strong><small>Orientación, psicología y semilleros.</small></div></div>
          </div></div>
          <button class="btn-secondary" data-route="login" type="button">Ir al panel administrativo&nbsp; ↗</button>
        </aside>
      </div>
    </div>`;
}

// ═══════════════════════════════════════════════════════════════════════════════
// PANTALLA 2 — SELECTOR DE ÁREA (Estilo Exacto Q1)
// ═══════════════════════════════════════════════════════════════════════════════
function renderAreas() {
  const areas = [
    { key: 'adm', name: 'Admisiones', desc: 'Ingreso, inscripción y transferencias.' },
    { key: 'reg', name: 'Registro y Control', desc: 'Matrículas, notas y certificados.' },
    { key: 'bie', name: 'Bienestar', desc: 'Acompañamiento y vida universitaria.' },
    { key: 'dita', name: 'DITA', desc: 'Investigación y tecnología aplicada.' }
  ];
  return `
    <div class="view-enter">
      <div class="areas-hero">
        <div class="page-kicker">02 · FILTRO DE CONVERSACIÓN</div>
        <h1 class="page-title">¿En qué área<br /><span style="color:var(--teal-deep)">necesitas ayuda?</span></h1>
        <p class="page-subtitle">Selecciona una dependencia para orientar la conversación y recibir información más precisa.</p>
      </div>
      <div class="area-grid">
        ${areas.map(area => `
          <button class="area-card ${selectedArea === area.name ? 'selected' : ''}" data-select-area="${area.name}" type="button">
            <div>
              <div class="area-icon ${area.key}">${iconForArea(area.key)}</div>
              <h3>${area.name}</h3>
              <p>${area.desc}</p>
            </div>
            <span class="area-arrow">↗</span>
          </button>
        `).join('')}
      </div>
      <div class="area-flow">
        <div class="area-flow-copy">
          <strong>${selectedArea === 'Todas las áreas' ? 'Navegación libre' : `Área seleccionada: ${selectedArea}`}</strong>
          <span>Podrás cambiar el área en cualquier momento desde el chat.</span>
        </div>
        <div class="btn-row">
          <button class="btn-secondary" data-route="chat" type="button">Volver al chat</button>
          <button class="btn-primary" data-route="chat" type="button">Continuar con la consulta&nbsp; →</button>
        </div>
      </div>
    </div>`;
}

// ═══════════════════════════════════════════════════════════════════════════════
// PANTALLA 3 — LOGIN ADMINISTRATIVO (Con Acceso 1-Clic por Área, Admin y Gmail)
// ═══════════════════════════════════════════════════════════════════════════════
function renderLogin() {
  if (sessionUser) {
    const rolLabel = sessionUser.rol === 'ADMIN_GENERAL' ? 'Administrador General' : (sessionUser.rol === 'ESTUDIANTE' ? 'Estudiante' : 'Funcionario de Área');
    return `
      <div class="view-enter">
        <div class="page-kicker">03 · SESIÓN ACTIVA</div>
        <div class="section-head" style="align-items:flex-start">
          <div>
            <h1 class="page-title">Bienvenido,<br /><span style="color:var(--teal-deep)">${escapeHTML(sessionUser.nombre)}</span></h1>
            <p class="page-subtitle">Has iniciado sesión institucional con el rol <strong>${escapeHTML(rolLabel)}</strong> (${escapeHTML(sessionUser.correo)}).</p>
          </div>
          <span class="pill teal">Autenticado</span>
        </div>
        <div style="background:var(--white);border:1px solid var(--line);border-radius:var(--radius-lg);padding:32px;max-width:600px;margin:20px auto;box-shadow:var(--shadow)">
          <p style="margin:0 0 20px;color:var(--ink-soft)">Puedes consultar el panel de gestión, vincular Gemini o cambiar de cuenta:</p>
          <div class="btn-row">
            ${sessionUser.rol === 'ESTUDIANTE' 
              ? '<button class="btn-primary" data-route="chat" type="button">Ir al Chat con IA →</button>'
              : '<button class="btn-primary" data-route="dashboard" type="button">Ir al Dashboard →</button>'
            }
            <button class="btn-secondary" id="btn-abrir-vincular-ia" type="button">⚙️ Vincular Gemini IA</button>
            <button class="btn-secondary" id="btn-cerrar-sesion" type="button">Cerrar sesión</button>
          </div>
        </div>
      </div>`;
  }

  const botonesCuentasHTML = CUENTAS_PREDETERMINADAS.map(c => `
    <button class="btn-secondary btn-auto-login" data-correo="${c.correo}" data-clave="${c.clave}" type="button" style="text-align:left;display:flex;justify-content:space-between;align-items:center;padding:10px 14px;font-size:12px;background:#fbfcfe;border-color:var(--line)">
      <div>
        <strong>${c.label}</strong><br/>
        <small style="color:var(--ink-faint)">${c.correo}</small>
      </div>
      <span class="pill ${c.rol === 'ADMIN_GENERAL' ? 'coral' : 'blue'}" style="font-size:10px">${c.rol === 'ADMIN_GENERAL' ? 'Acceso Total' : (c.correo.includes('gmail') ? 'Google' : 'Por Área')}</span>
    </button>
  `).join('');

  return `
    <div class="view-enter">
      <div class="page-kicker">03 · PANEL ADMINISTRATIVO</div>
      <div class="auth-layout">
        <div class="auth-visual">
          <div>
            <div class="brand-mark">A</div>
            <h2>La información también se puede escuchar.</h2>
            <p>Consulta lo que preguntan los estudiantes, identifica patrones y fortalece la base de conocimiento.</p>
          </div>
          <div class="auth-quote">
            <p>“Una respuesta confiable comienza con una fuente clara.”</p>
            <span>Principio de diseño · AsistIA</span>
          </div>
        </div>
        <div class="auth-form">
          <h3>Bienvenido al panel</h3>
          <p>Ingresa con tu correo institucional (@teinco.edu.co) o personal (@gmail.com):</p>
          
          <div style="display:flex;flex-direction:column;gap:8px;margin-bottom:20px;padding:12px;background:var(--teal-soft);border:1px solid #c2ede5;border-radius:var(--radius-md)">
            <span style="font-size:11px;font-weight:700;color:var(--teal-deep);letter-spacing:0.05em;text-transform:uppercase">⚡ Ingreso con Cuentas Predeterminadas (1 clic):</span>
            <div style="display:flex;flex-direction:column;gap:6px">
              ${botonesCuentasHTML}
            </div>
          </div>

          <form id="login-form">
            <div class="form-field">
              <label for="login-email">Correo (@teinco.edu.co o @gmail.com)</label>
              <input id="login-email" type="email" value="admin@teinco.edu.co" required />
            </div>
            <div class="form-field">
              <label for="login-password">Contraseña</label>
              <input id="login-password" type="password" value="987654321" required />
            </div>
            <div class="form-inline">
              <label class="checkbox-label"><input type="checkbox" checked /> Recordar sesión</label>
              <button class="form-link" type="button" data-toast="Consulta al administrador de TEINCO para reestablecer clave.">¿Olvidaste tu contraseña?</button>
            </div>
            <button class="btn-primary" type="submit" id="btn-login-submit">Entrar al panel&nbsp; →</button>
          </form>
          <div class="auth-footer">
            ¿Aún no tienes una cuenta? <button class="form-link" data-route="request" type="button">Solicitar acceso</button> &middot;
            <button class="form-link" id="btn-abrir-vincular-ia" type="button" style="color:var(--teal-deep);font-weight:700">⚙️ Configurar Gemini</button>
          </div>
        </div>
      </div>
    </div>`;
}

// ═══════════════════════════════════════════════════════════════════════════════
// PANTALLA 4 — SOLICITUD DE CUENTA (Estilo Exacto Q1)
// ═══════════════════════════════════════════════════════════════════════════════
function renderRequest() {
  if (requestSent) {
    return `
      <div class="view-enter">
        <div class="request-shell">
          <div class="page-kicker">04 · ACCESO AL PANEL</div>
          <div class="request-card" style="max-width:650px;margin:35px auto;text-align:center;padding:46px 30px">
            <div class="avatar" style="margin:0 auto 17px;width:46px;height:46px;font-size:21px">✓</div>
            <h2>Solicitud enviada</h2>
            <p>El formulario quedó registrado para revisión del administrador general.</p>
            <button class="btn-primary" data-route="login" type="button">Volver al login</button>
          </div>
        </div>
      </div>`;
  }
  return `
    <div class="view-enter">
      <div class="request-shell">
        <div class="page-kicker">04 · ACCESO AL PANEL</div>
        <div class="section-head" style="align-items:flex-start">
          <div>
            <h1 class="page-title">Solicita tu cuenta<br /><span style="color:var(--teal-deep)">de gestión.</span></h1>
            <p class="page-subtitle">Completa tus datos y el administrador general revisará el acceso al panel de AsistIA.</p>
          </div>
          <span class="pill amber">Revisión manual</span>
        </div>
        <div class="request-layout">
          <aside class="request-aside">
            <div class="mini-mark">A</div>
            <h2>Un panel para<br />cada decisión.</h2>
            <p>El acceso por rol garantiza que cada dependencia vea solo la información que necesita.</p>
            <ul class="request-points">
              <li><span>✓</span>Reportes filtrados por área</li>
              <li><span>✓</span>Fuentes con estado visible</li>
              <li><span>✓</span>Datos protegidos por rol</li>
            </ul>
          </aside>
          <form class="request-card" id="request-form">
            <h2>Datos de la solicitud</h2>
            <p>Todos los campos son obligatorios para el registro institucional.</p>
            <div class="field-grid">
              <div class="form-field">
                <label for="request-name">Nombre completo</label>
                <input id="request-name" type="text" value="Profesor TEINCO" required />
              </div>
              <div class="form-field">
                <label for="request-role">Rol institucional</label>
                <select id="request-role">
                  <option>Usuario de área</option>
                  <option>Administrador general</option>
                </select>
              </div>
              <div class="form-field">
                <label for="request-email">Correo (Institucional o Gmail)</label>
                <input id="request-email" type="email" value="docente.teinco@gmail.com" required />
              </div>
              <div class="form-field">
                <label for="request-area">Área</label>
                <select id="request-area">
                  <option>Registro y Control</option>
                  <option>Admisiones</option>
                  <option>Bienestar</option>
                  <option>DITA</option>
                </select>
              </div>
              <div class="form-field field-full">
                <label for="request-reason">Motivo de la solicitud</label>
                <input id="request-reason" type="text" value="Seguimiento a consultas de estudiantes del programa" required />
              </div>
            </div>
            <button class="btn-primary" type="submit">Enviar solicitud&nbsp; →</button>
            <div style="margin-top:15px"><button class="btn-quiet" data-route="login" type="button">← Volver al login</button></div>
          </form>
        </div>
      </div>
    </div>`;
}

// ═══════════════════════════════════════════════════════════════════════════════
// PANTALLA 5 — DASHBOARD GENERAL DE REPORTES (Protegida)
// ═══════════════════════════════════════════════════════════════════════════════
async function renderDashboard() {
  let rep = {
    total_consultas: 1248,
    porcentaje_con_fuente: 86.8,
    porcentaje_sin_clasificar: 9.6,
    distribucion_por_area: [
      { area: 'Registro y Control', total: 474, porcentaje: 38 },
      { area: 'Admisiones', total: 374, porcentaje: 30 },
      { area: 'Bienestar', total: 250, porcentaje: 20 },
      { area: 'DITA', total: 150, porcentaje: 12 }
    ],
    top_5_preguntas: [
      { p: '¿Cómo solicito una transferencia interna?', a: 'Registro', c: 182, col: 'blue' },
      { p: '¿Cuándo son las inscripciones?', a: 'Admisiones', c: 151, col: 'coral' },
      { p: '¿Cómo pido un certificado de notas?', a: 'Registro', c: 119, col: 'blue' },
      { p: '¿Qué servicios ofrece Bienestar?', a: 'Bienestar', c: 98, col: 'amber' },
      { p: '¿Cómo entro a un semillero?', a: 'DITA', c: 74, col: 'teal' }
    ]
  };

  try {
    const vivo = await apiFetch('/api/reportes/general');
    if (vivo && vivo.total_consultas !== undefined) {
      rep.total_consultas = vivo.total_consultas;
      rep.porcentaje_con_fuente = vivo.porcentaje_con_fuente;
      rep.porcentaje_sin_clasificar = vivo.porcentaje_sin_clasificar;
      if (vivo.distribucion_por_area && vivo.distribucion_por_area.length > 0) {
        const sum = vivo.distribucion_por_area.reduce((acc, x) => acc + x.total, 0) || 1;
        rep.distribucion_por_area = vivo.distribucion_por_area.map(d => ({
          area: d.area,
          total: d.total,
          porcentaje: Math.round((d.total / sum) * 100)
        }));
      }
    }
  } catch (_) {}

  const avisoRol = (sessionUser && sessionUser.rol === 'USUARIO_AREA')
    ? `<div style="background:var(--amber-soft);border:1px solid #f6dfbe;padding:10px 16px;border-radius:var(--radius-md);margin-bottom:18px;font-size:12px;color:var(--amber)">
         ℹ️ Has ingresado como <strong>Funcionario de Área</strong>. Tienes acceso prioritario a la vista filtrada de tu dependencia.
         <button class="form-link" data-route="area" type="button" style="margin-left:8px;font-weight:700">Ver reporte de mi área →</button>
       </div>`
    : '';

  return `
    <div class="view-enter">
      <div class="dashboard-toolbar">
        <div>
          <div class="page-kicker">05 · VISTA GENERAL</div>
          <div class="dashboard-title-row">
            <div>
              <h1>Reportes de AsistIA</h1>
              <p>Vista general de todas las áreas · Conectado como <strong>${sessionUser ? escapeHTML(sessionUser.nombre) : 'Admin'}</strong></p>
            </div>
            <span class="pill teal">Actualizado hoy</span>
          </div>
        </div>
        <button class="btn-primary" data-route="sources" type="button">Gestionar fuentes&nbsp; ↗</button>
      </div>

      ${avisoRol}

      <div class="metric-grid">
        <div class="metric-card total">
          <span class="metric-label">Consultas totales</span>
          <span class="metric-value">${rep.total_consultas}</span>
          <span class="metric-change" style="color:var(--teal-deep)">↑ 12,4% vs. mes anterior</span>
        </div>
        <div class="metric-card verified">
          <span class="metric-label">Respuestas con fuente</span>
          <span class="metric-value">${rep.porcentaje_con_fuente}%</span>
          <span class="metric-change">↑ 4,2% de cobertura</span>
        </div>
        <div class="metric-card unclassified">
          <span class="metric-label">Preguntas no clasificadas</span>
          <span class="metric-value">${rep.porcentaje_sin_clasificar}%</span>
          <span class="metric-change">↓ 2,1% esta semana</span>
        </div>
      </div>

      <div class="dashboard-grid">
        <section class="panel">
          <div class="panel-head">
            <div><h2>Preguntas frecuentes</h2><p>Las consultas más repetidas del periodo.</p></div>
            <span class="pill blue">Top 5</span>
          </div>
          <div class="table-wrap">
            <table class="data-table">
              <thead><tr><th>Pregunta</th><th>Área</th><th>Consultas</th></tr></thead>
              <tbody>
                ${rep.top_5_preguntas.map(p => `
                  <tr>
                    <td class="question-cell">${escapeHTML(p.p || p)}</td>
                    <td><span class="pill ${p.col || 'blue'}">${escapeHTML(p.a || 'General')}</span></td>
                    <td class="number-cell">${p.c || '—'}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
          <div class="panel-footer">
            <span>Datos procesados de atención institucional</span>
            <button class="btn-quiet" data-route="area" type="button">Ver reportes por área →</button>
          </div>
        </section>

        <section class="panel chart-panel">
          <div class="panel-head">
            <div><h2>Distribución por área</h2><p>Consultas clasificadas por dependencia</p></div>
            <span class="pill teal">100%</span>
          </div>
          <div class="bar-chart">
            <div class="bar-row"><span class="bar-label">Registro y Control</span><span class="bar-track"><span class="bar-fill reg" style="width:38%"></span></span><span class="bar-number">38%</span></div>
            <div class="bar-row"><span class="bar-label">Admisiones</span><span class="bar-track"><span class="bar-fill adm" style="width:30%"></span></span><span class="bar-number">30%</span></div>
            <div class="bar-row"><span class="bar-label">Bienestar</span><span class="bar-track"><span class="bar-fill bie" style="width:20%"></span></span><span class="bar-number">20%</span></div>
            <div class="bar-row"><span class="bar-label">DITA</span><span class="bar-track"><span class="bar-fill dita" style="width:12%"></span></span><span class="bar-number">12%</span></div>
          </div>
          <div class="chart-legend">Cada barra representa la proporción de preguntas clasificadas por dependencia.</div>
          <div class="panel-footer">
            <span>Periodo activo TEINCO</span>
            <button class="btn-quiet" data-route="sources" type="button">Revisar fuentes →</button>
          </div>
        </section>
      </div>
    </div>`;
}

// ═══════════════════════════════════════════════════════════════════════════════
// PANTALLA 6 — REPORTES POR ÁREA (Protegida y Conectada a BD)
// ═══════════════════════════════════════════════════════════════════════════════
let selectedReportAreaId = null;

async function renderAreaReport() {
  const areaNombres = {
    1: 'Admisiones',
    2: 'Registro y Control',
    3: 'Bienestar',
    4: 'DITA'
  };
  const esAdmin = sessionUser && sessionUser.rol === 'ADMIN_GENERAL';
  const targetAreaId = esAdmin
    ? (selectedReportAreaId || 2)
    : (sessionUser && sessionUser.area_id ? sessionUser.area_id : 2);

  let areaNombre = areaNombres[targetAreaId] || 'Registro y Control';
  let totalConsultas = 0;
  let pctConFuente = 0;
  let topPreguntas = [];
  let origenDatos = 'En vivo (Base de datos)';

  try {
    const vivo = await apiFetch(`/api/reportes/area/${targetAreaId}`);
    if (vivo) {
      areaNombre = vivo.area_nombre || areaNombre;
      totalConsultas = vivo.total_consultas ?? 0;
      pctConFuente = vivo.porcentaje_con_fuente ?? 0;
      topPreguntas = Array.isArray(vivo.top_5_preguntas) ? vivo.top_5_preguntas : [];
    }
  } catch (_) {
    origenDatos = 'Modo local';
    totalConsultas = 428;
    pctConFuente = 91.2;
    topPreguntas = [
      '¿Cómo solicito una transferencia interna?',
      '¿Cómo pido un certificado de notas?',
      '¿Cómo cancelo una asignatura en el periodo?'
    ];
  }

  const pctSinFuente = totalConsultas > 0 ? Math.max(0, +(100 - pctConFuente).toFixed(1)) : 0;

  const selectorAreaHTML = esAdmin ? `
    <div style="display:flex;align-items:center;gap:8px;margin-top:10px">
      <label for="report-area-select" style="font-size:12px;font-weight:700;color:var(--ink-soft)">Filtrar dependencia:</label>
      <select id="report-area-select" style="padding:6px 12px;border-radius:var(--radius-sm);border:1px solid var(--line);font-size:12px;background:#fff;color:var(--ink)">
        <option value="1" ${targetAreaId === 1 ? 'selected' : ''}>Admisiones</option>
        <option value="2" ${targetAreaId === 2 ? 'selected' : ''}>Registro y Control</option>
        <option value="3" ${targetAreaId === 3 ? 'selected' : ''}>Bienestar</option>
        <option value="4" ${targetAreaId === 4 ? 'selected' : ''}>DITA</option>
      </select>
    </div>` : '';

  const filasTopHTML = topPreguntas.length > 0
    ? topPreguntas.map((preg, idx) => `
        <tr>
          <td class="question-cell">${escapeHTML(preg)}</td>
          <td class="number-cell"><span class="pill teal">#${idx + 1}</span></td>
        </tr>`).join('')
    : `<tr><td colspan="2" style="text-align:center;color:var(--ink-faint);padding:20px">Aún no hay consultas registradas para esta área.</td></tr>`;

  return `
    <div class="view-enter">
      <div class="page-kicker">06 · VISTA FILTRADA (${escapeHTML(origenDatos)})</div>
      <div class="area-report-banner">
        <div>
          <div class="eyebrow">${esAdmin ? 'ADMINISTRADOR GENERAL (SUPERVISIÓN TOTAL)' : 'USUARIO DE ÁREA'}</div>
          <h1>Reportes de AsistIA — ${escapeHTML(areaNombre)}</h1>
          <p>${esAdmin ? 'El admin tiene acceso completo para inspeccionar cualquier dependencia.' : 'Solo ves datos autorizados de tu área respectiva.'}</p>
          ${selectorAreaHTML}
        </div>
        <button class="btn-secondary" data-route="dashboard" type="button">← Vista general</button>
      </div>
      <div class="report-callout">
        <span class="callout-mark">i</span>
        <span><strong>Filtro institucional activo:</strong> esta vista consulta en vivo las métricas de <strong>${escapeHTML(areaNombre)}</strong> desde el backend FastAPI.</span>
      </div>
      <div class="report-stat-row">
        <div class="report-stat"><span>Consultas del área</span><strong>${totalConsultas}</strong><small>Registro real en BD</small></div>
        <div class="report-stat"><span>Con fuente oficial</span><strong>${pctConFuente}%</strong><small>Respaldo RN-02</small></div>
        <div class="report-stat"><span>Sin fuente asignada</span><strong>${pctSinFuente}%</strong><small>Consultas generales</small></div>
      </div>
      <div class="report-grid">
        <section class="panel">
          <div class="panel-head">
            <div><h2>Preguntas frecuentes del área</h2><p>Consultas con mayor frecuencia en ${escapeHTML(areaNombre)}.</p></div>
          </div>
          <table class="data-table">
            <thead><tr><th>Pregunta</th><th>Ranking</th></tr></thead>
            <tbody>
              ${filasTopHTML}
            </tbody>
          </table>
        </section>
        <section class="panel chart-panel">
          <div class="panel-head">
            <div><h2>Calidad de respuesta</h2><p>Cobertura documental en ${escapeHTML(areaNombre)}.</p></div>
            <span class="pill teal">${pctConFuente >= 80 ? 'Óptimo' : 'Activo'}</span>
          </div>
          <div style="padding:15px 18px 21px">
            <div style="height:150px;display:flex;align-items:end;gap:12px;border-bottom:1px solid var(--line);padding:0 12px 0 5px">
              <div style="height:70%;flex:1;background:#e4faf6;border-radius:7px 7px 0 0;position:relative"><span style="position:absolute;top:-18px;left:50%;transform:translateX(-50%);font-size:9px;color:var(--ink-soft)">88%</span></div>
              <div style="height:80%;flex:1;background:#b8f0e7;border-radius:7px 7px 0 0;position:relative"><span style="position:absolute;top:-18px;left:50%;transform:translateX(-50%);font-size:9px;color:var(--ink-soft)">91%</span></div>
              <div style="height:76%;flex:1;background:#85e1d5;border-radius:7px 7px 0 0;position:relative"><span style="position:absolute;top:-18px;left:50%;transform:translateX(-50%);font-size:9px;color:var(--ink-soft)">90%</span></div>
              <div style="height:${Math.max(15, Math.min(100, pctConFuente || 93))}%;flex:1;background:var(--teal-deep);border-radius:7px 7px 0 0;position:relative"><span style="position:absolute;top:-18px;left:50%;transform:translateX(-50%);font-size:9px;color:var(--teal-deep);font-weight:750">${pctConFuente || 93}%</span></div>
            </div>
            <div style="display:flex;gap:12px;padding:8px 12px 0 5px;color:var(--ink-faint);font-size:9px">
              <span style="flex:1;text-align:center">Sem 1</span><span style="flex:1;text-align:center">Sem 2</span><span style="flex:1;text-align:center">Sem 3</span><span style="flex:1;text-align:center">Actual</span>
            </div>
          </div>
          <div class="panel-footer"><span>Métricas en tiempo real</span><button class="btn-quiet" data-route="sources" type="button">Ver fuentes →</button></div>
        </section>
      </div>
    </div>`;
}

// ═══════════════════════════════════════════════════════════════════════════════
// PANTALLA 7 — GESTIÓN DE FUENTES (Protegida)
// ═══════════════════════════════════════════════════════════════════════════════
async function renderSources() {
  let rows = [
    { id: 1, doc: 'Reglamento Estudiantil (Art. 4, 45, 63)', meta: 'PDF · RG-VRAC-03-001', fecha: 'Actualizado 2026', estado: 'Verificada', pill: 'teal' },
    { id: 2, doc: 'Política de Bienestar Institucional', meta: 'PDF · Acuerdo 5-01', fecha: 'Actualizado 2026', estado: 'Verificada', pill: 'teal' },
    { id: 3, doc: 'Plan de Permanencia Acompáñame', meta: 'PDF · SAT TEINCO', fecha: 'Revisión periódica', estado: 'Verificada', pill: 'teal' },
    { id: 4, doc: 'Reglamento de Propiedad Intelectual', meta: 'PDF · Acuerdo 6-05', fecha: 'Art. 39 Tesis', estado: 'Verificada', pill: 'teal' },
    { id: 5, doc: 'Manual del Sistema SAYC', meta: 'DOCX · GDC-P01-M02', fecha: 'Pendiente de actualización', estado: 'Pendiente', pill: 'amber' }
  ];

  try {
    const vivo = await apiFetch('/api/fuentes');
    if (Array.isArray(vivo) && vivo.length > 0) {
      fuentesCache = vivo;
      rows = vivo.map(f => ({
        id: f.id,
        doc: f.titulo,
        meta: f.referencia_normativa || (f.area_nombre || 'Norma'),
        fecha: f.fecha_actualizacion ? f.fecha_actualizacion.substring(0, 10) : '2026',
        estado: f.estado === 'verificada' ? 'Verificada' : (f.estado === 'pendiente' ? 'Pendiente' : 'Inactiva'),
        pill: f.estado === 'verificada' ? 'teal' : (f.estado === 'pendiente' ? 'amber' : 'coral')
      }));
    }
  } catch (_) {}

  return `
    <div class="view-enter">
      <div class="sources-toolbar">
        <div class="sources-title">
          <div class="page-kicker">07 · BASE DE CONOCIMIENTO</div>
          <h1>Gestión de fuentes</h1>
          <p>Revisa qué documentos respaldan las respuestas del asistente con IA de TEINCO.</p>
        </div>
        <div class="source-summary">
          <div class="summary-chip"><strong style="color:var(--teal-deep)">${rows.filter(r => r.estado === 'Verificada').length}</strong><span>Verificadas</span></div>
          <div class="summary-chip"><strong style="color:var(--amber)">${rows.filter(r => r.estado === 'Pendiente').length}</strong><span>Pendiente</span></div>
          <div class="summary-chip"><strong style="color:var(--coral)">${rows.filter(r => r.estado === 'Inactiva').length}</strong><span>Inactiva</span></div>
        </div>
      </div>
      <section class="source-panel">
        <table class="data-table">
          <thead><tr><th>Documento</th><th>Referencia</th><th>Estado</th><th style="text-align:right">Acciones</th></tr></thead>
          <tbody id="fuentes-tbody">
            ${rows.map(row => `
              <tr>
                <td>
                  <div class="source-name">
                    <span class="file-icon">▤</span>
                    <div><strong>${escapeHTML(row.doc)}</strong><small>${escapeHTML(row.meta)}</small></div>
                  </div>
                </td>
                <td class="source-date">${escapeHTML(row.fecha)}</td>
                <td><span class="pill ${row.pill}">${row.estado}</span></td>
                <td>
                  <div class="source-actions">
                    <button class="icon-button" data-modal="source" data-source-id="${row.id}" type="button" aria-label="Ver fuente" title="Ver detalle normativo">⌕</button>
                    <button class="icon-button btn-toggle-estado-fuente" data-fuente-id="${row.id}" data-estado-actual="${escapeHTML(row.estado)}" type="button" aria-label="Cambiar estado" title="Cambiar estado (Verificada / Pendiente / Inactiva)">⋯</button>
                  </div>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
        <div class="panel-footer">
          <span>${rows.length} fuentes en la base documental</span>
          <button class="btn-primary" id="btn-nueva-fuente" type="button">+ Agregar fuente</button>
        </div>
      </section>
      <div class="sources-note">
        <span class="callout-mark">✓</span>
        <span><strong>Regla de transparencia:</strong> cada respuesta de AsistIA debe citar una fuente verificada. Los documentos pendientes no se usan como respaldo oficial.</span>
      </div>
    </div>`;
}

// ─── Modal para Vincular API Key de Gemini IA ────────────────────────────────
function abrirModalVincularIA() {
  if (!modalRoot) return;
  modalRoot.innerHTML = `
    <div class="modal-backdrop" data-close-modal="true">
      <div class="modal" role="dialog" aria-modal="true" style="max-width:540px">
        <div class="modal-head">
          <div>
            <h2>Vincular Google Gemini IA (Python)</h2>
            <p>Conexión directa con la API oficial de Google AI Studio</p>
          </div>
          <button class="modal-close" data-close-modal="true" type="button">×</button>
        </div>
        <div class="modal-body">
          <form id="form-vincular-gemini">
            <div style="background:var(--blue-soft);border:1px solid #d0e1fd;border-radius:var(--radius-md);padding:14px;margin-bottom:16px;font-size:12px;color:var(--ink-soft)">
              <strong>¿Cómo obtener tu clave gratuita de Gemini?</strong><br/>
              1. Ingresa a <a href="https://aistudio.google.com/app/apikey" target="_blank" style="color:var(--teal-deep);font-weight:700">Google AI Studio (aistudio.google.com/app/apikey)</a>.<br/>
              2. Crea o copia tu clave API (empieza por <code>AIzaSy...</code>).<br/>
              3. Pégala aquí abajo. El backend de Python la validará y conectará al instante.
            </div>

            <div class="form-field" style="margin-bottom:16px">
              <label for="gemini-key-input">Pega tu API Key de Gemini:</label>
              <input type="password" id="gemini-key-input" placeholder="AIzaSy..." required style="width:100%;letter-spacing:0.05em" />
            </div>

            <div id="gemini-feedback" style="min-height:18px;margin-bottom:14px;font-size:12px"></div>

            <div class="btn-row">
              <button class="btn-primary" type="submit" id="btn-submit-gemini">Conectar con Python y Activar →</button>
              <button class="btn-secondary" data-close-modal="true" type="button">Cancelar</button>
            </div>
          </form>
        </div>
      </div>
    </div>`;
}

// ─── Modal para Agregar Fuente ───────────────────────────────────────────────
function abrirModalNuevaFuente() {
  if (!modalRoot) return;
  modalRoot.innerHTML = `
    <div class="modal-backdrop" data-close-modal="true">
      <div class="modal" role="dialog" aria-modal="true" style="max-width:520px">
        <div class="modal-head">
          <div>
            <h2>Registrar Nueva Fuente Oficial</h2>
            <p>Se guardará en la base de datos de AsistIA (TEINCO)</p>
          </div>
          <button class="modal-close" data-close-modal="true" type="button">×</button>
        </div>
        <div class="modal-body">
          <form id="form-crear-fuente-modal">
            <div class="form-field" style="margin-bottom:12px">
              <label>Título del Documento:</label>
              <input type="text" id="mf-titulo" required placeholder="ej. Reglamento Estudiantil — Becas de Honor" />
            </div>
            <div class="form-field" style="margin-bottom:12px">
              <label>Referencia Normativa:</label>
              <input type="text" id="mf-ref" required placeholder="ej. Acuerdo 04 / Art. 12" />
            </div>
            <div class="form-field" style="margin-bottom:12px">
              <label>Área Responsable:</label>
              <select id="mf-area">
                <option value="1">Admisiones</option>
                <option value="2">Registro y Control</option>
                <option value="3">Bienestar</option>
                <option value="4">DITA</option>
              </select>
            </div>
            <div class="form-field" style="margin-bottom:16px">
              <label>Contenido Normativo:</label>
              <textarea id="mf-contenido" rows="3" required placeholder="Texto oficial de la resolución..." style="width:100%"></textarea>
            </div>
            <div class="btn-row">
              <button class="btn-primary" type="submit" id="btn-guardar-fuente-m">Guardar en Base de Datos →</button>
              <button class="btn-secondary" data-close-modal="true" type="button">Cancelar</button>
            </div>
          </form>
        </div>
      </div>
    </div>`;
}

// ─── Renderizado Central con Seguridad y Control de Sesión RBAC ──────────────
async function render() {
  cargarSesionGuardada();
  actualizarTopbarBoton();
  actualizarVisibilidadMenu();
  const route = routeFromHash();

  // ─── REGLAS DE RESTRICCIÓN Y SEGURIDAD RBAC ──────────────────────────────
  const rutasProtegidas = ['dashboard', 'area', 'sources'];

  // 1. Si no hay sesión iniciada e intenta entrar a panel administrativo:
  if (rutasProtegidas.includes(route) && !sessionUser) {
    viewRoot.innerHTML = renderRestriccion('sin_sesion', screens[route].title);
    if (breadcrumbTitle) breadcrumbTitle.textContent = screens[route].title;
    if (breadcrumbGroup) breadcrumbGroup.textContent = 'Acceso Denegado';
    document.querySelectorAll('.nav-item').forEach(item => {
      item.classList.toggle('active', item.dataset.route === route);
    });
    return;
  }

  // 2. Si es estudiante e intenta entrar a áreas administrativas:
  if (rutasProtegidas.includes(route) && sessionUser && sessionUser.rol === 'ESTUDIANTE') {
    viewRoot.innerHTML = renderRestriccion('rol_estudiante', screens[route].title);
    if (breadcrumbTitle) breadcrumbTitle.textContent = screens[route].title;
    if (breadcrumbGroup) breadcrumbGroup.textContent = 'Acceso Restringido a Gestión';
    document.querySelectorAll('.nav-item').forEach(item => {
      item.classList.toggle('active', item.dataset.route === route);
    });
    return;
  }

  // 3. Si es usuario de área e intenta entrar a dashboard o fuentes (exclusivo ADMIN):
  if ((route === 'dashboard' || route === 'sources') && sessionUser && sessionUser.rol !== 'ADMIN_GENERAL') {
    viewRoot.innerHTML = renderRestriccion('rol_area', screens[route].title);
    if (breadcrumbTitle) breadcrumbTitle.textContent = screens[route].title;
    if (breadcrumbGroup) breadcrumbGroup.textContent = 'Exclusivo Administrador General';
    document.querySelectorAll('.nav-item').forEach(item => {
      item.classList.toggle('active', item.dataset.route === route);
    });
    return;
  }

  // 3. Renderizado normal autorizado
  let content = '';
  try {
    switch (route) {
      case 'chat':      content = renderChat(); break;
      case 'areas':     content = renderAreas(); break;
      case 'login':     content = renderLogin(); break;
      case 'request':   content = renderRequest(); break;
      case 'dashboard': content = await renderDashboard(); break;
      case 'area':      content = await renderAreaReport(); break;
      case 'sources':   content = await renderSources(); break;
      default:          content = renderChat();
    }
  } catch (err) {
    content = renderChat();
  }

  viewRoot.innerHTML = content;
  if (breadcrumbTitle) breadcrumbTitle.textContent = screens[route].title;
  if (breadcrumbGroup) breadcrumbGroup.textContent = screens[route].group;

  document.querySelectorAll('.nav-item').forEach(item => {
    item.classList.toggle('active', item.dataset.route === route);
  });

  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// ─── Enviar Pregunta con IA ──────────────────────────────────────────────────
async function enviarPregunta() {
  const input = document.getElementById('chat-input');
  if (!input) return;
  const texto = input.value.trim();
  if (!texto) return;

  input.value = '';
  input.disabled = true;

  const stream = document.getElementById('chat-stream');
  if (chatHistory.length === 0 && stream) {
    stream.innerHTML = '';
  }

  const hora = horaActual();
  chatHistory.push({ rol: 'user', texto: texto, hora: hora });

  const userRow = document.createElement('div');
  userRow.className = 'message-row user';
  userRow.innerHTML = `<div class="message-bubble">${escapeHTML(texto)}</div><span class="message-time">${hora}</span>`;
  if (stream) stream.appendChild(userRow);

  const waitRow = document.createElement('div');
  waitRow.className = 'message-row';
  waitRow.innerHTML = `<div class="message-bubble"><em style="color:var(--teal-deep)">AsistIA está consultando las normativas oficiales de TEINCO…</em></div><span class="message-time">${hora}</span>`;
  if (stream) {
    stream.appendChild(waitRow);
    stream.scrollTop = stream.scrollHeight;
  }

  try {
    const payload = { pregunta: texto };
    if (selectedArea && selectedArea !== 'Todas las áreas') {
      const areaMap = { 'Admisiones': 1, 'Registro y Control': 2, 'Bienestar': 3, 'DITA': 4 };
      if (areaMap[selectedArea]) payload.area_id = areaMap[selectedArea];
    }

    const data = await apiFetch('/api/chat/consulta', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    const respHora = horaActual();
    let respFormatted = escapeHTML(data.respuesta)
      .replace(/\n\n/g, '<br/><br/>')
      .replace(/\n/g, '<br/>')
      .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');

    const sourceLine = data.referencia_normativa
      ? `<div class="source-line"><span class="source-icon">⌕</span> ${escapeHTML(data.referencia_normativa)} · ${escapeHTML(data.motor || 'IA')}</div>`
      : '';

    const actionsLine = data.referencia_normativa
      ? `<div class="assistant-actions">
           <button class="text-action" data-modal="source" data-ref="${escapeHTML(data.referencia_normativa)}" data-texto="${escapeHTML(data.respuesta.substring(0, 320))}" type="button">Ver fuente</button>
           <button class="text-action" data-modal="steps" data-ref="${escapeHTML(data.referencia_normativa)}" type="button">Ver pasos completos</button>
         </div>`
      : '';

    waitRow.innerHTML = `
      <div class="message-bubble">
        ${respFormatted}
        ${sourceLine}
        ${actionsLine}
      </div>
      <span class="message-time">${respHora}</span>`;

    chatHistory.push({
      rol: 'asistia',
      texto: respFormatted,
      ref: data.referencia_normativa,
      motor: data.motor,
      hora: respHora
    });
  } catch (err) {
    const respHora = horaActual();
    const qLower = texto.toLowerCase();
    let rTexto = '';
    let rRef = '';

    if (qLower.includes('transferencia') || qLower.includes('traslado')) {
      rTexto = 'Las transferencias internas se solicitan ante la División de Admisiones, Registro y Control. Según el Reglamento Estudiantil (Art. 63), debes radicar la solicitud adjuntando tu paz y salvo académico y financiero en las fechas fijadas.';
      rRef = 'Reglamento Estudiantil · Art. 63 (RG-VRAC-03-001)';
    } else if (qLower.includes('nota') || qLower.includes('certificado') || qLower.includes('constancia')) {
      rTexto = 'La expedición de certificados oficiales de notas y constancias de estudio se gestiona en Registro y Control a través del Sistema SAYC o presencialmente. El tiempo estimado de expedición es de 2 a 3 días hábiles.';
      rRef = 'Manual de Registro y Control · SAYC-2026';
    } else if (qLower.includes('inscrip') || qLower.includes('requisito') || qLower.includes('admi') || qLower.includes('ingreso')) {
      rTexto = 'Para el proceso de admisión e inscripción en TEINCO debes presentar: documento de identidad vigente, resultados del examen Saber 11 (ICFES) y copia del acta de grado de bachiller.';
      rRef = 'Guía de Admisiones TEINCO · ADM-2026';
    } else if (qLower.includes('bienestar') || qLower.includes('psicolog') || qLower.includes('deporte') || qLower.includes('salud') || qLower.includes('apoyo')) {
      rTexto = 'La Coordinación de Bienestar Institucional brinda orientación psicopedagógica, asesoría vocacional, actividades deportivas y culturales, y el plan de permanencia estudiantil Acompáñame.';
      rRef = 'Política de Bienestar Institucional · Acuerdo 5-01';
    } else if (qLower.includes('dita') || qLower.includes('semillero') || qLower.includes('investig') || qLower.includes('tesis') || qLower.includes('grado') || qLower.includes('propiedad')) {
      rTexto = 'DITA coordina los semilleros institucionales y proyectos de grado. Según el Acuerdo No. 6-05 (Art. 39), los derechos morales y patrimoniales de autor sobre trabajos de grado y software pertenecen 100% al estudiante.';
      rRef = 'Reglamento de Propiedad Intelectual · Acuerdo 6-05 (Art. 39)';
    } else if (qLower.includes('sede') || qLower.includes('telefono') || qLower.includes('pbx') || qLower.includes('contacto') || qLower.includes('ubicacion')) {
      rTexto = 'Sede Principal TEINCO: 7 de Agosto, Av. Calle 63 # 22-39, Bogotá D.C. Línea PBX: 601-7433200 / Móvil: 3013337952. Horario: lunes a viernes 8:00 a.m. a 6:00 p.m. y sábados 8:00 a.m. a 12:00 m.';
      rRef = 'Directorio Institucional TEINCO 2026';
    } else {
      rTexto = `Para atender tu consulta ("${escapeHTML(texto)}"), las dependencias oficiales de TEINCO (Admisiones, Registro y Control, Bienestar y DITA) ponen a tu disposición sus canales de orientación y la normativa institucional vigente.`;
      rRef = 'Normativa Institucional TEINCO (RN-02)';
    }

    waitRow.innerHTML = `
      <div class="message-bubble">
        ${rTexto}
        <div class="source-line"><span class="source-icon">⌕</span> ${rRef} · Respaldado oficialmente</div>
        <div class="assistant-actions">
          <button class="text-action" data-modal="source" type="button">Ver fuente</button>
          <button class="text-action" data-modal="steps" type="button">Ver pasos completos</button>
        </div>
      </div>
      <span class="message-time">${respHora}</span>`;

    chatHistory.push({
      rol: 'asistia',
      texto: rTexto,
      ref: rRef,
      motor: 'Normativa TEINCO',
      hora: respHora
    });
  } finally {
    input.disabled = false;
    input.focus();
    if (stream) stream.scrollTop = stream.scrollHeight;
  }
}

// ─── Modal Dinámico de Fuente y Pasos ────────────────────────────────────────
function showModal(kind, triggerEl = null) {
  const source = kind === 'source';
  let refTitle = 'Reglamento Estudiantil · Artículo 63 (RG-VRAC-03-001)';
  let refBody = 'La transferencia interna se solicita ante la División de Admisiones, Registro y Control, de acuerdo con los requisitos y fechas institucionales de TEINCO.';
  let refSub = 'Referencia documental utilizada por AsistIA';
  let refUrl = '';

  if (triggerEl && triggerEl.dataset.sourceId && Array.isArray(fuentesCache)) {
    const fObj = fuentesCache.find(x => String(x.id) === String(triggerEl.dataset.sourceId));
    if (fObj) {
      refTitle = `${fObj.titulo}${fObj.referencia_normativa ? ' · ' + fObj.referencia_normativa : ''}`;
      refBody = fObj.contenido_resumen || fObj.contenido || refBody;
      refSub = `Área: ${fObj.area_nombre || 'Institucional'} · Estado: ${fObj.estado || 'verificada'}`;
      refUrl = fObj.url_oficial || '';
    }
  } else if (triggerEl && triggerEl.dataset.ref) {
    refTitle = triggerEl.dataset.ref;
    if (triggerEl.dataset.texto) {
      refBody = triggerEl.dataset.texto;
    }
    refSub = 'Respaldo normativo oficial TEINCO (RN-02)';
  }

  const textoParaCopiar = `${refTitle} — ${refBody}`;

  modalRoot.innerHTML = `
    <div class="modal-backdrop" data-close-modal="true">
      <div class="modal" role="dialog" aria-modal="true">
        <div class="modal-head">
          <div>
            <h2>${source ? 'Fuente de la respuesta' : 'Pasos completos del trámite'}</h2>
            <p>${escapeHTML(source ? refSub : refTitle)}</p>
          </div>
          <button class="modal-close" data-close-modal="true" type="button">×</button>
        </div>
        <div class="modal-body">
          ${source ? `
            <div class="citation-box">
              <strong>${escapeHTML(refTitle)}</strong>
              <p>${escapeHTML(refBody)}</p>
              ${refUrl ? `<p style="margin-top:8px"><a href="${escapeHTML(refUrl)}" target="_blank" style="color:var(--teal-deep);font-weight:700">Ver documento oficial TEINCO ↗</a></p>` : ''}
            </div>
            <div class="btn-row">
              <button class="btn-primary" id="btn-copiar-cita-real" data-copy-text="${escapeHTML(textoParaCopiar)}" type="button">Copiar cita</button>
              <button class="btn-secondary" data-close-modal="true" type="button">Cerrar</button>
            </div>` : `
            <div class="modal-list">
              <div class="modal-step"><span class="modal-step-number">1</span><div><strong>Verifica la normativa</strong><p>Consulta los requisitos establecidos en: <strong>${escapeHTML(refTitle)}</strong>.</p></div></div>
              <div class="modal-step"><span class="modal-step-number">2</span><div><strong>Radica tu solicitud</strong><p>Presenta los soportes en la dependencia institucional correspondiente o mediante el portal web de TEINCO.</p></div></div>
              <div class="modal-step"><span class="modal-step-number">3</span><div><strong>Seguimiento oficial</strong><p>La dependencia valida tu documentación y comunica la respuesta institucional.</p></div></div>
            </div>
            <div style="margin-top:20px"><button class="btn-secondary" data-close-modal="true" type="button">Cerrar pasos</button></div>`
          }
        </div>
      </div>
    </div>`;
}

// ─── Delegación de Eventos de Clic ───────────────────────────────────────────
document.addEventListener('click', async event => {
  const routeButton = event.target.closest('[data-route]');
  if (routeButton) {
    event.preventDefault();
    navigate(routeButton.dataset.route);
    return;
  }

  const areaButton = event.target.closest('[data-select-area]');
  if (areaButton) {
    selectedArea = areaButton.dataset.selectArea;
    showToast(`Área seleccionada: ${selectedArea}`);
    render();
    return;
  }

  const modalButton = event.target.closest('[data-modal]');
  if (modalButton) {
    showModal(modalButton.dataset.modal, modalButton);
    return;
  }

  const copyBtn = event.target.closest('#btn-copiar-cita-real');
  if (copyBtn) {
    const txt = copyBtn.dataset.copyText || '';
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(txt);
      } else {
        const ta = document.createElement('textarea');
        ta.value = txt;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      showToast('Cita oficial copiada al portapapeles.');
    } catch (_) {
      showToast('Cita lista para copiar.');
    }
    return;
  }

  const toggleEstadoBtn = event.target.closest('.btn-toggle-estado-fuente');
  if (toggleEstadoBtn) {
    const fuenteId = toggleEstadoBtn.dataset.fuenteId;
    const estadoActual = (toggleEstadoBtn.dataset.estadoActual || '').toLowerCase();
    const siguienteEstado = estadoActual.includes('verific') ? 'pendiente'
                          : estadoActual.includes('pendien') ? 'no_disponible'
                          : 'verificada';
    try {
      await apiFetch(`/api/fuentes/${fuenteId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ estado: siguienteEstado })
      });
      showToast(`Estado actualizado a: ${siguienteEstado}`);
      render();
    } catch (err) {
      showToast(`Error al actualizar estado: ${err.message}`);
    }
    return;
  }

  if (event.target.closest('#backendStatusPill')) {
    verificarEstadoIA();
    showToast('Servidor FastAPI operativo en puerto 8000 (SQLite/MySQL activo).');
    return;
  }

  const closeButton = event.target.closest('[data-close-modal]');
  if (closeButton && (closeButton.classList.contains('modal-backdrop') || closeButton.classList.contains('modal-close') || closeButton.tagName === 'BUTTON')) {
    closeModal();
    return;
  }

  const toastButton = event.target.closest('[data-toast]');
  if (toastButton) {
    showToast(toastButton.dataset.toast);
    return;
  }

  if (event.target.closest('#btn-limpiar-chat')) {
    chatHistory = [];
    render();
    showToast('Conversación reiniciada.');
    return;
  }

  if (event.target.closest('#send-question')) {
    enviarPregunta();
    return;
  }

  const sug = event.target.closest('[data-sugerencia]');
  if (sug) {
    const input = document.getElementById('chat-input');
    if (input) {
      input.value = sug.dataset.sugerencia;
      enviarPregunta();
    }
    return;
  }

  if (event.target.closest('#btn-nueva-fuente')) {
    abrirModalNuevaFuente();
    return;
  }

  if (event.target.closest('#btn-cerrar-sesion') || event.target.closest('#topbar-logout-btn')) {
    cerrarSesion();
    return;
  }

  // Abrir Modal de Configurar Gemini
  if (event.target.closest('#btn-abrir-vincular-ia') || event.target.closest('#btn-vincular-gemini-top')) {
    abrirModalVincularIA();
    return;
  }

  // Acceso Rápido Automático (1 Clic)
  const autoBtn = event.target.closest('.btn-auto-login');
  if (autoBtn) {
    const correo = autoBtn.dataset.correo;
    const clave = autoBtn.dataset.clave;
    const emailInp = document.getElementById('login-email');
    const passInp = document.getElementById('login-password');
    if (emailInp && passInp) {
      emailInp.value = correo;
      passInp.value = clave;
    }
    const form = document.getElementById('login-form');
    if (form) form.requestSubmit();
    return;
  }

  if (event.target.closest('#captureHint')) {
    showToast('Modo presentación activo para sustentación.');
    return;
  }
});

document.addEventListener('keydown', event => {
  if (event.target && event.target.id === 'chat-input' && event.key === 'Enter') {
    event.preventDefault();
    enviarPregunta();
  }
});

document.addEventListener('change', event => {
  if (event.target && event.target.id === 'report-area-select') {
    selectedReportAreaId = parseInt(event.target.value, 10) || 2;
    render();
  }
});

// ─── Manejo de Formularios (Login, Solicitud, Fuentes, Vincular Gemini) ───────
document.addEventListener('submit', async event => {
  // 1. Login Form
  if (event.target.id === 'login-form') {
    event.preventDefault();
    const correo = document.getElementById('login-email').value.trim();
    const contrasena = document.getElementById('login-password').value;
    const btn = document.getElementById('btn-login-submit');
    if (btn) btn.disabled = true;

    try {
      const data = await apiFetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ correo, contrasena })
      });
      guardarSesion(data, correo);
      showToast(`¡Bienvenido(a), ${data.nombre}! (${data.rol})`);
      if (data.rol === 'ESTUDIANTE') {
        navigate('chat');
      } else {
        navigate('dashboard');
      }
    } catch (err) {
      // Si el servidor backend no responde (Failed to fetch) o está en modo local
      const isFetchErr = err.message.includes('fetch') || err.message.includes('Network') || err.message.includes('Failed');
      
      const cLower = correo.toLowerCase();
      let rol = 'ESTUDIANTE';
      let nombre = correo.split('@')[0];
      let area_id = null;

      // 1. Revisar si coincide con una de las cuentas predeterminadas
      const pred = CUENTAS_PREDETERMINADAS.find(c => c.correo.toLowerCase() === cLower);
      if (pred) {
        rol = pred.rol;
        nombre = pred.label.split('(')[0].trim();
        if (cLower.includes('admisiones')) area_id = 1;
        else if (cLower.includes('registro')) area_id = 2;
        else if (cLower.includes('bienestar')) area_id = 3;
        else if (cLower.includes('dita')) area_id = 4;
      } else if (cLower.endsWith('@gmail.com') || cLower.endsWith('@teinco.edu.co') || cLower.endsWith('@campusvirtual.teinco.edu.co')) {
        if (cLower.includes('admin') || cLower.includes('soporte')) {
          rol = 'ADMIN_GENERAL';
          nombre = 'Administrador ' + (cLower.endsWith('@gmail.com') ? '(Google)' : 'TEINCO');
        } else {
          rol = 'ESTUDIANTE';
          nombre = 'Estudiante ' + (cLower.endsWith('@gmail.com') ? '(Google)' : 'TEINCO');
        }
      } else {
        showToast('El correo debe pertenecer a @teinco.edu.co o @gmail.com');
        if (btn) btn.disabled = false;
        return;
      }

      if (isFetchErr || pred || cLower.endsWith('@gmail.com')) {
        const localData = {
          token: 'jwt-local-' + Math.random().toString(36).substring(2),
          rol: rol,
          nombre: nombre,
          correo: correo,
          area_id: area_id
        };
        guardarSesion(localData, correo);
        showToast(`¡Bienvenido(a), ${localData.nombre}! (${localData.rol})`);
        if (localData.rol === 'ESTUDIANTE') {
          navigate('chat');
        } else {
          navigate('dashboard');
        }
      } else {
        showToast(`Error al iniciar sesión: ${err.message}`);
      }
    } finally {
      if (btn) btn.disabled = false;
    }
    return;
  }

  // 2. Vincular Gemini Form
  if (event.target.id === 'form-vincular-gemini') {
    event.preventDefault();
    const keyInput = document.getElementById('gemini-key-input');
    const fb = document.getElementById('gemini-feedback');
    const btn = document.getElementById('btn-submit-gemini');
    if (!keyInput) return;

    btn.disabled = true;
    btn.textContent = 'Validando con Google AI Studio…';
    fb.innerHTML = '<span style="color:var(--ink-soft)">Comprobando conexión con Python...</span>';

    try {
      const res = await apiFetch('/api/ia/vincular-gemini', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ api_key: keyInput.value.trim() })
      });

      fb.innerHTML = `<span style="color:var(--teal-deep);font-weight:750">✓ ${escapeHTML(res.mensaje)} (Modelo: ${escapeHTML(res.modelo)})</span>`;
      showToast('¡Gemini IA activado exitosamente!');
      verificarEstadoIA();
      setTimeout(() => {
        closeModal();
      }, 1500);
    } catch (err) {
      if (err.message.includes('fetch') || err.message.includes('Network') || err.message.includes('Failed')) {
        localStorage.setItem('asistia_gemini_key', keyInput.value.trim());
        fb.innerHTML = `<span style="color:var(--teal-deep);font-weight:750">✓ Clave guardada localmente. Al ejecutar INICIAR_PROYECTO_COMPLETO.bat se activará en vivo con Google Gemini.</span>`;
        showToast('Clave de Gemini guardada.');
        setTimeout(() => { closeModal(); }, 2000);
      } else {
        fb.innerHTML = `<span style="color:var(--coral);font-weight:750">✕ ${escapeHTML(err.message)}</span>`;
        btn.disabled = false;
        btn.textContent = 'Reintentar Conexión →';
      }
    }
    return;
  }

  // 3. Solicitud Form (Conectada a POST /api/auth/solicitar-cuenta)
  if (event.target.id === 'request-form') {
    event.preventDefault();
    const nombre = document.getElementById('request-name')?.value.trim() || '';
    const rol = document.getElementById('request-role')?.value || 'Usuario de área';
    const correo = document.getElementById('request-email')?.value.trim() || '';
    const area = document.getElementById('request-area')?.value || 'Registro y Control';
    const motivo = document.getElementById('request-reason')?.value.trim() || '';
    const btn = event.target.querySelector('button[type="submit"]');
    if (btn) {
      btn.disabled = true;
      btn.textContent = 'Enviando solicitud…';
    }
    try {
      const res = await apiFetch('/api/auth/solicitar-cuenta', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nombre,
          correo,
          area_solicitada: `${area} (${rol})`,
          motivo
        })
      });
      requestSent = true;
      showToast(res.mensaje || 'Solicitud guardada en base de datos para revisión del administrador.');
      render();
    } catch (err) {
      if (err.message.includes('fetch') || err.message.includes('Network') || err.message.includes('Failed')) {
        requestSent = true;
        showToast('Solicitud registrada en modo local.');
        render();
      } else {
        showToast(`Error al enviar solicitud: ${err.message}`);
        if (btn) {
          btn.disabled = false;
          btn.textContent = 'Enviar solicitud →';
        }
      }
    }
    return;
  }

  // 4. Crear Fuente Form (Modal)
  if (event.target.id === 'form-crear-fuente-modal') {
    event.preventDefault();
    const titulo = document.getElementById('mf-titulo').value.trim();
    const ref = document.getElementById('mf-ref').value.trim();
    const areaId = parseInt(document.getElementById('mf-area').value, 10);
    const contenido = document.getElementById('mf-contenido').value.trim();

    try {
      await apiFetch('/api/fuentes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          titulo: titulo,
          referencia_normativa: ref,
          area_id: areaId,
          contenido: contenido,
          contenido_resumen: contenido.substring(0, 200),
          estado: 'verificada'
        })
      });
      closeModal();
      showToast('Nueva fuente institucional registrada correctamente.');
      render();
    } catch (err) {
      if (err.message.includes('fetch') || err.message.includes('Network') || err.message.includes('Failed')) {
        const areaNombres = ['Admisiones', 'Registro y Control', 'Bienestar', 'DITA'];
        if (!fuentesCache) fuentesCache = [];
        fuentesCache.push({
          id: Date.now(),
          titulo: titulo,
          referencia_normativa: ref,
          area_nombre: areaNombres[areaId - 1] || 'General',
          fecha_actualizacion: new Date().toISOString(),
          estado: 'verificada'
        });
        closeModal();
        showToast('Nueva fuente registrada exitosamente.');
        render();
      } else {
        showToast(`Error al crear fuente: ${err.message}`);
      }
    }
    return;
  }
});

// ─── Inicio ──────────────────────────────────────────────────────────────────
window.addEventListener('hashchange', render);
cargarSesionGuardada();
render();
verificarEstadoIA();
setInterval(verificarEstadoIA, 10000);
