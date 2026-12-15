/* GR 100.000 — formulario de inscripción
 * Envía los datos a Hands Eventos (POST /api/register, proxiado por vercel.json a eventos.hands.com.ar).
 * Los campos extra que se agregan al evento en el panel (ej. restricción alimentaria) se dibujan solos.
 * Invitaciones: el link del mail (?inv=token) trae nombre y apellido fijos; con "solo invitados"
 * el formulario se cierra si no hay link personal.
 * WhatsApp: el link fijo /e/randazzo?wa=1 pide el DNI y, si es de un invitado, carga su nombre y sigue igual.
 * /e/randazzo?wa=tel es para los invitados de los que solo se tiene el teléfono: pide el WhatsApp y, si está
 * en la lista, abre el formulario completo (nombre y apellido los escribe la persona).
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
  var INV = '', RESPUESTA = '', paso = ''; // paso: campo que se pide primero ('dni' | 'whatsapp') con los links fijos
  try {
    var qs = new URLSearchParams(window.location.search);
    INV = (qs.get('inv') || '').trim();
    // Links fijos de las plantillas de WhatsApp (no llevan token): ?wa=1 identifica por DNI, ?wa=tel por teléfono.
    if (!INV && qs.has('wa')) paso = qs.get('wa') === 'tel' ? 'whatsapp' : 'dni';
    RESPUESTA = (qs.get('r') || '').trim().toLowerCase(); // "no" = botón "No asisto" del mail
  } catch (err) { INV = ''; }
  var invitacionOk = false, nombreFijo = false, apellidoFijo = false; // nombreFijo: la invitación trae nombre y apellido (no se editan)

  function fijarNombre(bloquear, nombre, apellido) {
    [['nombre', nombre], ['apellido', apellido]].forEach(function (par) {
      var input = form.elements[par[0]];
      var wrap = form.querySelector('[data-field="' + par[0] + '"]');
      var lock = bloquear && par[1] !== ''; // invitado cargado sin apellido: lo escribe él
      input.readOnly = lock;
      input.setAttribute('aria-readonly', lock ? 'true' : 'false');
      if (wrap) wrap.classList.toggle('is-locked', lock);
      if (par[1] != null) input.value = par[1];
      input.placeholder = lock && par[1] == null ? 'Cargando…' : (par[0] === 'nombre' ? 'Tu nombre' : 'Tu apellido');
    });
  }
  // Mientras se valida el link, nombre y apellido quedan bloqueados
  if (INV) fijarNombre(true);

  var rules = {
    nombre: function (v) { return nombreFijo || v.trim().length >= 2; },
    apellido: function (v) { return apellidoFijo || v.trim().length >= 2; },
    dni: function (v) { var d = onlyDigits(v); return d.length >= 7 && d.length <= 8; },
    email: function (v) { return EMAIL_RE.test(v.trim()); },
    whatsapp: function (v) { var n = onlyDigits(v).length; return esIntl(v) ? n >= 8 && n <= 15 : n === 10; }
  };
  // Un número de otro país se escribe con + y el código de país; sin +, es argentino (10 dígitos).
  function esIntl(v) { return /^\s*\+/.test(v); }
  function telWa(v) { return (esIntl(v) ? '+' : '') + onlyDigits(v); }
  form.elements.whatsapp.addEventListener('input', function () { // con +, el prefijo fijo +54 no va
    form.querySelector('[data-field="whatsapp"]').classList.toggle('is-intl', esIntl(this.value));
  });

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
      nombreFijo = !!iv.nombre; // el invitado cargado solo con su teléfono escribe su nombre
      apellidoFijo = nombreFijo && !!iv.apellido;
      fijarNombre(nombreFijo, iv.nombre, iv.apellido || '');
      if (eyebrow) eyebrow.textContent = 'Invitación personal';
      if (sub) sub.textContent = iv.prueba
        ? 'Invitación de prueba: así lo ve cada invitado. Este formulario no se envía.'
        : nombreFijo ? 'Tu nombre ya está cargado. Completá tus datos y confirmá tu lugar.' : 'Completá tus datos y confirmá tu lugar.';
      // Con "Sí, asisto" va directo al formulario, aunque antes haya respondido que no
      if (RESPUESTA === 'no') mostrarNoAsisto(iv, !iv.rechazada);
      return;
    }
    if (INV && !iv) fijarNombre(false); // la plataforma no informó el invitado: formulario normal
    if (iv && iv.usada) return cerrarFormulario(campoPaso ? 'Ya estás inscripto/a' : 'Esta invitación ya se usó', 'Ya hay una inscripción con este ' + (campoPaso === 'dni' ? 'DNI' : campoPaso ? 'teléfono' : 'link') + '. Revisá tu mail (y la carpeta de spam): ahí está tu confirmación.');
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
      if (!paso) aplicarInvitacion(ev);
    })
    .catch(function () {
      extras = [];
      if (INV) fijarNombre(false);
    });

  // ---- Acceso por DNI o por teléfono (links fijos de WhatsApp) ----
  // Primero se muestra solo ese campo; si está entre los invitados, sigue igual que con el link personal del mail.
  var campoPaso = paso, btnPaso = null;

  function buscarInvitado() {
    var campo = paso, input = form.elements[campo], wrap = form.querySelector('[data-field="' + campo + '"]');
    var valor = campo === 'whatsapp' ? telWa(input.value) : onlyDigits(input.value);
    setInvalid(campo, !rules[campo](valor));
    if (!rules[campo](valor)) { input.focus(); return; }
    alertBox.classList.remove('is-visible');
    btnPaso.disabled = true;
    var pedido = { accion: campo === 'dni' ? 'dni' : 'telefono', slug: EVENT_SLUG };
    pedido[pedido.accion] = valor;
    fetch('/api/invitaciones', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify(pedido)
    })
      .then(function (r) { return r.json().catch(function () { return { ok: false }; }); })
      .then(function (res) {
        btnPaso.disabled = false;
        var iv = res && res.invitado;
        if (!iv) return showAlert((res && res.message) || 'No pudimos buscar tu invitación. Probá de nuevo en unos minutos.');
        paso = '';
        INV = iv.token || '';
        form.classList.remove('is-paso');
        btnPaso.parentNode.removeChild(btnPaso);
        input.value = valor;
        input.readOnly = true;
        wrap.classList.remove('is-paso-campo');
        wrap.classList.add('is-locked');
        aplicarInvitacion({ invitado: iv });
        if (!iv.usada) form.elements[!iv.nombre ? 'nombre' : campo === 'dni' ? 'email' : 'dni'].focus();
      })
      .catch(function () {
        btnPaso.disabled = false;
        showAlert('No pudimos conectarnos. Revisá tu conexión y probá de nuevo.');
      });
  }

  if (paso) {
    form.classList.add('is-paso');
    form.querySelector('[data-field="' + paso + '"]').classList.add('is-paso-campo');
    form.querySelector('.form__sub').textContent = paso === 'dni'
      ? 'Ingresá tu DNI para buscar tu invitación.'
      : 'Ingresá tu número de WhatsApp para buscar tu invitación.';
    btnPaso = el('button', { type: 'button', 'class': 'btn btn--block' }, 'Continuar');
    btnPaso.addEventListener('click', buscarInvitado);
    form.querySelector('[data-field="' + paso + '"]').insertAdjacentElement('afterend', btnPaso);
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
      whatsapp: esIntl(form.elements.whatsapp.value) ? telWa(form.elements.whatsapp.value) : '+549' + onlyDigits(form.elements.whatsapp.value)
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
    if (paso) return buscarInvitado(); // Enter en el campo del paso (DNI o WhatsApp)
    cargaCampos.then(enviar);
  });
})();
