/* GR 100.000 — formulario de inscripción
 * Envía los datos a Hands Eventos (POST /api/register, proxiado por vercel.json a eventos.hands.com.ar).
 * Los campos extra que se agregan al evento en el panel (ej. restricción alimentaria) se dibujan solos.
 * Invitaciones: el link del mail (?inv=token) trae nombre y apellido fijos; con "solo invitados"
 * el formulario se cierra si no hay link personal.
 * WhatsApp: el link fijo /e/randazzo?wa=1 pide el DNI y, si es de un invitado, carga su nombre y sigue igual.
 */
(function () {
  'use strict';

  var EVENT_SLUG = 'randazzo';
  var NATIVOS = ['dni', 'whatsapp']; // ya están dibujados en el HTML con su propio diseño

  var form = document.getElementById('form-inscripcion');
  if (!form) return;

  var alertBox = document.getElementById('form-alert');
  var extrasBox = document.getElementById('campos-extra');
  var submitBtn = form.querySelector('button[type="submit"]');
  var submitLabel = submitBtn ? submitBtn.innerHTML : '';

  var onlyDigits = function (v) { return (v || '').replace(/\D+/g, ''); };
  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  // ---- Invitación personal (?inv=token) ----
  var INV = '', RESPUESTA = '', pasoDni = false;
  try {
    var qs = new URLSearchParams(window.location.search);
    INV = (qs.get('inv') || '').trim();
    // ?wa=1: link fijo de la plantilla de WhatsApp (no lleva token). El invitado se identifica con su DNI.
    pasoDni = !INV && qs.has('wa');
    RESPUESTA = (qs.get('r') || '').trim().toLowerCase(); // "no" = botón "No asisto" del mail
  } catch (err) { INV = ''; }
  var invitacionOk = false;

  function fijarNombre(bloquear, nombre, apellido) {
    [['nombre', nombre], ['apellido', apellido]].forEach(function (par) {
      var input = form.elements[par[0]];
      var wrap = form.querySelector('[data-field="' + par[0] + '"]');
      input.readOnly = bloquear;
      input.setAttribute('aria-readonly', bloquear ? 'true' : 'false');
      if (wrap) wrap.classList.toggle('is-locked', bloquear);
      if (par[1] != null) input.value = par[1];
      input.placeholder = bloquear && par[1] == null ? 'Cargando…' : (par[0] === 'nombre' ? 'Tu nombre' : 'Tu apellido');
    });
  }
  // Mientras se valida el link, nombre y apellido quedan bloqueados
  if (INV) fijarNombre(true);

  var rules = {
    nombre: function (v) { return invitacionOk || v.trim().length >= 2; },
    apellido: function (v) { return invitacionOk || v.trim().length >= 2; },
    dni: function (v) { var d = onlyDigits(v); return d.length >= 7 && d.length <= 8; },
    email: function (v) { return EMAIL_RE.test(v.trim()); },
    whatsapp: function (v) { return onlyDigits(v).length === 10; }
  };

  function setInvalid(name, invalid) {
    var wrap = form.querySelector('[data-field="' + name + '"]');
    var input = form.elements[name];
    if (!wrap || !input) return;
    wrap.classList.toggle('is-invalid', invalid);
    input.setAttribute('aria-invalid', invalid ? 'true' : 'false');
  }

  // Revalida el campo mientras se corrige
  Object.keys(rules).forEach(function (name) {
    form.elements[name].addEventListener('input', function () {
      var wrap = form.querySelector('[data-field="' + name + '"]');
      if (wrap && wrap.classList.contains('is-invalid')) {
        setInvalid(name, !rules[name](this.value || ''));
      }
    });
  });

  // ---- Campos extra del evento (panel de Hands Eventos) ----
  var extras = [];

  function el(tag, attrs, text) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) { n.setAttribute(k, attrs[k]); });
    if (text != null) n.textContent = text;
    return n;
  }
  var inputDe = function (c) { return document.getElementById('x-' + c.key); };

  function mensajeError(c) {
    if (c.type === 'select') return 'Elegí una opción.';
    if (c.type === 'checkbox') return 'Tenés que marcar esta opción.';
    if (c.type === 'email') return 'Ingresá un email válido.';
    if (c.type === 'number') return 'Ingresá solo números.';
    return 'Completá este campo.';
  }

  function renderCampo(c) {
    var id = 'x-' + c.key;
    var wrap = el('div', { 'class': 'field' + (c.type === 'checkbox' ? ' field--check' : ''), 'data-extra': c.key });
    var label = el('label', { 'class': 'field__label', 'for': id }, c.label);
    if (!c.required) label.appendChild(el('span', { 'class': 'field__opt' }, ' (opcional)'));
    var input;
    if (c.type === 'select') {
      input = el('select', { 'class': 'field__input', id: id, name: c.key });
      input.appendChild(el('option', { value: '' }, 'Elegí una opción'));
      (c.options || []).forEach(function (o) { input.appendChild(el('option', { value: o }, o)); });
    } else if (c.type === 'textarea') {
      input = el('textarea', { 'class': 'field__input', id: id, name: c.key, rows: '3' });
    } else if (c.type === 'checkbox') {
      input = el('input', { type: 'checkbox', id: id, name: c.key });
    } else {
      var tipos = { email: 'email', tel: 'tel', whatsapp: 'tel', date: 'date' };
      input = el('input', { 'class': 'field__input', id: id, name: c.key, type: tipos[c.type] || 'text' });
      if (c.type === 'number') input.setAttribute('inputmode', 'decimal');
    }
    var err = el('p', { 'class': 'field__error', id: id + '-err' }, mensajeError(c));
    input.setAttribute('aria-describedby', id + '-err');
    if (c.required) input.setAttribute('aria-required', 'true');
    if (c.type === 'checkbox') {
      var texto = el('div', { 'class': 'field__check-text' });
      texto.appendChild(label);
      texto.appendChild(err);
      wrap.appendChild(input);
      wrap.appendChild(texto);
    } else {
      wrap.appendChild(label);
      wrap.appendChild(input);
      wrap.appendChild(err);
    }
    input.addEventListener(c.type === 'select' || c.type === 'checkbox' ? 'change' : 'input', function () {
      if (wrap.classList.contains('is-invalid')) validarExtra(c);
    });
    extrasBox.appendChild(wrap);
  }

  function valorExtra(c) {
    var i = inputDe(c);
    if (!i) return c.type === 'checkbox' ? false : '';
    return c.type === 'checkbox' ? i.checked : String(i.value || '').trim();
  }

  function validarExtra(c) {
    var v = valorExtra(c), ok = true;
    if (c.type === 'checkbox') ok = !c.required || v === true;
    else if (v === '') ok = !c.required;
    else if (c.type === 'email') ok = EMAIL_RE.test(v);
    else if (c.type === 'number') ok = /^-?\d+([.,]\d+)?$/.test(v);
    var wrap = form.querySelector('[data-extra="' + c.key + '"]');
    if (wrap) wrap.classList.toggle('is-invalid', !ok);
    if (inputDe(c)) inputDe(c).setAttribute('aria-invalid', ok ? 'false' : 'true');
    return ok;
  }

  // Cierra el formulario con un aviso (invitación usada o inválida, o evento solo con invitación)
  function cerrarFormulario(titulo, texto) {
    form.classList.add('is-blocked');
    var box = el('div', { 'class': 'form__blocked', role: 'status' });
    box.appendChild(el('p', { 'class': 'form__blocked-title' }, titulo));
    box.appendChild(el('p', { 'class': 'form__blocked-text' }, texto));
    form.querySelector('.form__head').insertAdjacentElement('afterend', box);
    if (submitBtn) submitBtn.disabled = true;
  }

  // ---- "No asisto" desde el mail ----
  // Se pide confirmar con un clic (los antivirus de mail abren los links solos) y después no recibe recordatorios.
  // "Quiero asistir" vuelve al formulario y saca la respuesta negativa.
  function responder(asiste) {
    return fetch('/api/invitaciones', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify({ accion: 'responder', slug: EVENT_SLUG, inv: INV, asiste: asiste })
    }).then(function (r) { return r.json(); }).catch(function () { return { ok: false }; });
  }

  function mostrarNoAsisto(iv, preguntar) {
    var titulo = form.querySelector('.form__title');
    var sub = form.querySelector('.form__sub');
    var previo = form.querySelector('.form__decline');
    if (previo) previo.parentNode.removeChild(previo);
    form.classList.add('is-blocked');
    if (titulo) titulo.textContent = 'Tu respuesta';
    if (sub) sub.style.display = 'none';

    var box = el('div', { 'class': 'form__blocked form__decline', role: 'status' });
    box.appendChild(el('p', { 'class': 'form__blocked-title' }, preguntar ? iv.nombre + ', ¿no vas a poder venir?' : 'Gracias por avisarnos, ' + iv.nombre));
    box.appendChild(el('p', { 'class': 'form__blocked-text' }, preguntar
      ? 'Si lo confirmás, no te vamos a mandar más recordatorios.'
      : 'No te vamos a mandar más recordatorios. Si cambiás de idea, todavía podés confirmar tu asistencia.'));
    var acciones = el('div', { 'class': 'form__decline-actions' });
    var msg = el('p', { 'class': 'form__decline-msg', role: 'alert' });
    if (preguntar) {
      var no = el('button', { type: 'button', 'class': 'btn btn--sm' }, 'Confirmar que no asisto');
      no.addEventListener('click', function () {
        no.disabled = true;
        responder(false).then(function (res) {
          if (res && res.ok) { iv.rechazada = true; mostrarNoAsisto(iv, false); return; }
          no.disabled = false;
          msg.textContent = (res && res.message) || 'No pudimos guardar tu respuesta. Probá de nuevo.';
        });
      });
      acciones.appendChild(no);
    }
    var si = el('button', { type: 'button', 'class': preguntar ? 'btn-link' : 'btn btn--sm' }, preguntar ? 'Me equivoqué, quiero asistir' : 'Quiero asistir');
    si.addEventListener('click', function () {
      if (iv.rechazada) { responder(true); iv.rechazada = false; }
      box.parentNode.removeChild(box);
      form.classList.remove('is-blocked');
      if (titulo) titulo.textContent = 'Confirmá tu asistencia';
      if (sub) sub.style.display = '';
      form.elements.dni.focus();
    });
    acciones.appendChild(si);
    box.appendChild(acciones);
    box.appendChild(msg);
    form.querySelector('.form__head').insertAdjacentElement('afterend', box);
  }

  function aplicarInvitacion(ev) {
    var iv = ev && ev.invitado;
    var solo = !!(ev && ev.invitacion && ev.invitacion.soloInvitados);
    var eyebrow = document.getElementById('insc-eyebrow');
    var sub = form.querySelector('.form__sub');
    if (iv && iv.valida && !iv.usada) {
      invitacionOk = true;
      fijarNombre(true, iv.nombre, iv.apellido);
      if (eyebrow) eyebrow.textContent = 'Invitación personal';
      if (sub) sub.textContent = iv.prueba
        ? 'Invitación de prueba: así lo ve cada invitado. Este formulario no se envía.'
        : 'Tu nombre ya está cargado. Completá tus datos y confirmá tu lugar.';
      // Con "Sí, asisto" va directo al formulario, aunque antes haya respondido que no
      if (RESPUESTA === 'no') mostrarNoAsisto(iv, !iv.rechazada);
      return;
    }
    if (INV && !iv) fijarNombre(false); // la plataforma no informó el invitado: formulario normal
    if (iv && iv.usada) return cerrarFormulario(porDni ? 'Ya estás inscripto/a' : 'Esta invitación ya se usó', 'Ya hay una inscripción con este ' + (porDni ? 'DNI' : 'link') + '. Revisá tu mail (y la carpeta de spam): ahí está tu confirmación.');
    if (iv) return cerrarFormulario('El link no es válido', 'Abrí de nuevo el botón “Sí, asisto” del mail de invitación.');
    if (solo) {
      if (eyebrow) eyebrow.textContent = 'Solo con invitación';
      cerrarFormulario('Inscripción solo con invitación', 'Si recibiste el mail de invitación, entrá desde el botón “Sí, asisto”: tu nombre ya va a estar cargado.');
    }
  }

  // Si esto falla, igual se puede enviar: la API avisa qué campo falta
  var cargaCampos = fetch('/api/events?slug=' + EVENT_SLUG + (INV ? '&inv=' + encodeURIComponent(INV) : ''), { headers: { Accept: 'application/json' } })
    .then(function (r) { return r.json(); })
    .then(function (res) {
      var ev = (res && res.data) || {};
      extras = (ev.campos || []).filter(function (c) { return NATIVOS.indexOf(c.key) === -1; });
      extras.forEach(renderCampo);
      if (!pasoDni) aplicarInvitacion(ev);
    })
    .catch(function () {
      extras = [];
      if (INV) fijarNombre(false);
    });

  // ---- Acceso por DNI (link de WhatsApp) ----
  // Primero se muestra solo el DNI; si está entre los invitados, sigue igual que con el link personal del mail.
  var porDni = pasoDni, btnDni = null;

  function buscarDni() {
    var dni = onlyDigits(form.elements.dni.value);
    setInvalid('dni', !rules.dni(dni));
    if (!rules.dni(dni)) { form.elements.dni.focus(); return; }
    alertBox.classList.remove('is-visible');
    btnDni.disabled = true;
    fetch('/api/invitaciones', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify({ accion: 'dni', slug: EVENT_SLUG, dni: dni })
    })
      .then(function (r) { return r.json().catch(function () { return { ok: false }; }); })
      .then(function (res) {
        btnDni.disabled = false;
        var iv = res && res.invitado;
        if (!iv) return showAlert((res && res.message) || 'No pudimos buscar tu DNI. Probá de nuevo en unos minutos.');
        pasoDni = false;
        INV = iv.token || '';
        form.classList.remove('is-dni');
        btnDni.parentNode.removeChild(btnDni);
        form.elements.dni.value = dni;
        form.elements.dni.readOnly = true;
        form.querySelector('[data-field="dni"]').classList.add('is-locked');
        aplicarInvitacion({ invitado: iv });
        if (!iv.usada) form.elements.email.focus();
      })
      .catch(function () {
        btnDni.disabled = false;
        showAlert('No pudimos conectarnos. Revisá tu conexión y probá de nuevo.');
      });
  }

  if (pasoDni) {
    form.classList.add('is-dni');
    form.querySelector('.form__sub').textContent = 'Ingresá tu DNI para buscar tu invitación.';
    btnDni = el('button', { type: 'button', 'class': 'btn btn--block' }, 'Continuar');
    btnDni.addEventListener('click', buscarDni);
    form.querySelector('[data-field="dni"]').insertAdjacentElement('afterend', btnDni);
  }

  // ---- Validación y envío ----
  function validate() {
    var firstBad = null;
    Object.keys(rules).forEach(function (name) {
      var ok = rules[name](form.elements[name].value || '');
      setInvalid(name, !ok);
      if (!ok && !firstBad) firstBad = form.elements[name];
    });
    extras.forEach(function (c) {
      if (!validarExtra(c) && !firstBad) firstBad = inputDe(c);
    });
    return firstBad;
  }

  function showAlert(msg) {
    alertBox.textContent = msg;
    alertBox.classList.add('is-visible');
  }

  function setSending(sending) {
    if (!submitBtn) return;
    submitBtn.disabled = sending;
    submitBtn.setAttribute('aria-busy', sending ? 'true' : 'false');
    submitBtn.innerHTML = sending ? 'Enviando…' : submitLabel;
  }

  // Mensajes de la API de Hands Eventos, en el tono de la landing
  function friendly(msg) {
    if (/ya está inscripto/i.test(msg)) return 'Ese email ya está anotado. Revisá tu casilla (y spam): te escribimos ahí.';
    if (/cupo completo/i.test(msg)) return 'Se completó el cupo del evento. ¡Gracias por tu interés!';
    if (/no encontrado|cerrado/i.test(msg)) return 'La inscripción no está disponible en este momento.';
    return msg || 'No pudimos registrar tu inscripción. Probá de nuevo en unos minutos.';
  }

  function enviar() {
    if (form.classList.contains('is-blocked')) return;
    var firstBad = validate();
    if (firstBad) {
      showAlert('Revisá los campos marcados.');
      firstBad.focus();
      return;
    }
    alertBox.classList.remove('is-visible');

    var payload = {
      slug: EVENT_SLUG,
      nombre: form.elements.nombre.value.trim(),
      apellido: form.elements.apellido.value.trim(),
      email: form.elements.email.value.trim().toLowerCase(),
      dni: onlyDigits(form.elements.dni.value),
      whatsapp: '+549' + onlyDigits(form.elements.whatsapp.value)
    };
    if (invitacionOk) payload.inv = INV; // el servidor toma nombre y apellido de la invitación
    extras.forEach(function (c) {
      var v = valorExtra(c);
      payload[c.key] = c.type === 'number' && v !== '' ? v.replace(',', '.') : v;
    });

    setSending(true);
    fetch('/api/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify(payload)
    })
      .then(function (r) {
        return r.json().catch(function () { return { ok: false }; });
      })
      .then(function (res) {
        if (res && res.ok) {
          // Evento pago (no aplica hoy): la plataforma devuelve el link de Mercado Pago
          if (res.pago && res.url) { window.location.href = res.url; return; }
          try {
            sessionStorage.setItem('gr100k_entrada', JSON.stringify({
              nombre: payload.nombre, apellido: payload.apellido, email: payload.email, dni: payload.dni
            }));
          } catch (err) { /* modo privado */ }
          window.location.href = '/e/randazzo/gracias';
          return;
        }
        setSending(false);
        showAlert(friendly(res && res.message));
      })
      .catch(function () {
        setSending(false);
        showAlert('No pudimos conectarnos. Revisá tu conexión y probá de nuevo.');
      });
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (pasoDni) return buscarDni(); // Enter en el campo DNI
    cargaCampos.then(enviar);
  });
})();
