/* Demande de devis par message (SMS).
   - Sur un téléphone : l'application Messages s'ouvre avec la demande déjà écrite, au numéro de l'entreprise.
   - Sur un ordinateur ou une tablette : un QR code s'affiche ; scanné avec le téléphone, il ouvre Messages de la même façon
     (Android comme iPhone).
   L'envoi par e-mail passe par Netlify Forms (notification envoyée à lmladecoforparty@gmail.com).
   Pour tester : ajouter ?envoi=sms ou ?envoi=qr à l'adresse de la page. */
(function () {
  'use strict';
  var TEL = '+33625822220';
  var form = document.getElementById('devis-form');
  var btn = document.getElementById('sms-btn');
  if (!form || !btn) return;
  var fin = document.getElementById('sms-fin'), box = document.getElementById('sms-qr');
  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* Ce matériel peut-il envoyer un SMS ? Oui pour un vrai téléphone ; ordinateur, Mac, tablette : non (QR code). */
  var canSms = (function () {
    try { var o = new URLSearchParams(location.search).get('envoi'); if (o === 'sms') return true; if (o === 'qr') return false; } catch (e) {}
    var ua = navigator.userAgent || '', touch = navigator.maxTouchPoints || 0, uad = navigator.userAgentData;
    var small = Math.min(screen.width || 9999, screen.height || 9999) <= 500;
    if (touch > 0 && small && !/Windows NT/.test(ua)) return true;
    if (/iPad/.test(ua) || (/Macintosh/.test(ua) && touch > 1)) return false;
    if (/iPhone|iPod/.test(ua)) return true;
    if (/Android/.test(ua) && /Mobile/.test(ua)) return true;
    if (uad && uad.mobile === true) return true;
    return false;
  })();
  var txt = document.getElementById('sms-btn-txt');
  if (txt) txt.textContent = canSms ? 'Envoyer par message' : 'Envoyer par message (QR code)';
  var aide = document.getElementById('sms-aide');
  if (aide && !canSms) aide.textContent = 'Par message : un QR code s’affiche, scannez-le avec votre téléphone et votre demande s’écrit toute seule dans vos messages.';

  /* les champs qui ne vont pas dans le message */
  var SKIP = /^(_|form-name$|subject$|Compréhension des conditions|Consentement données)/;

  function frDate(v) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return v;
    try { return new Date(v + 'T12:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }); } catch (e) { return v; }
  }

  /* Le message reprend toutes les réponses, dans l'ordre du formulaire. */
  function message(max) {
    var lines = [], seen = {}, order = [];
    Array.prototype.forEach.call(form.elements, function (el) {
      if (!el.name || el.disabled || SKIP.test(el.name) || el.name === '_honey') return;
      if ((el.type === 'checkbox' || el.type === 'radio') && !el.checked) return;
      if (/^(submit|button|hidden|file)$/.test(el.type)) return;
      var v = String(el.value || '').trim();
      if (!v) return;
      if (el.type === 'date') v = frDate(v);
      if (!(el.name in seen)) { seen[el.name] = []; order.push(el.name); }
      seen[el.name].push(v);
    });
    var cut = function (t) { return max && t.length > max ? t.slice(0, max).trim() + '…' : t; };
    order.forEach(function (n) {
      var label = n === 'email' ? 'E-mail' : n;
      var v = seen[n].join(', ');
      if (n === 'Description du projet') v = cut(v);
      lines.push(label + ' : ' + v);
    });
    return 'Bonjour Nathalie, je souhaite un devis pour la décoration de mon événement.\n\n' + lines.join('\n');
  }
  function smsUrl(max) { return 'sms:' + TEL + '?&body=' + encodeURIComponent(message(max)); }

  /* mêmes vérifications que pour l'envoi par e-mail */
  function valid() {
    var ok = true, first = null;
    [['group-espaces', 'espaces-error'], ['group-elements', 'elements-error']].forEach(function (g) {
      var grp = document.getElementById(g[0]), err = document.getElementById(g[1]);
      if (!grp || !err) return;
      var has = grp.querySelectorAll('input[type="checkbox"]:checked').length > 0;
      err.style.display = has ? 'none' : 'block';
      if (!has) { ok = false; first = first || grp; }
    });
    if (!form.checkValidity()) { form.reportValidity(); return false; }
    if (!ok && first) { (first.closest('fieldset') || first).scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'center' }); return false; }
    return true;
  }

  function copy(b) {
    var done = function (t) { b.textContent = t; };
    try { navigator.clipboard.writeText(message(0)).then(function () { done('Message copié'); }, function () { done('Copie impossible'); }); }
    catch (e) { done('Copie impossible'); }
  }

  function showQr() {
    /* au-delà d'environ 1 500 caractères, le QR code devient trop dense pour être lu : on raccourcit la description */
    var LIM = 1500, max = 0, u = smsUrl(0), desc = (form.elements['Description du projet'] || {}).value || '';
    if (u.length > LIM) { max = 400; u = smsUrl(max); while (u.length > LIM && max > 20) { max -= 40; u = smsUrl(max); } }
    var cut = max > 0 && desc.trim().length > max;
    var holder = document.getElementById('sms-qrcode'), svg = window.QR && window.QR.svg(u);
    holder.innerHTML = '';
    if (svg) { svg.setAttribute('aria-label', 'QR code de votre demande de devis'); holder.appendChild(svg); }
    document.getElementById('sms-qrn').hidden = !cut;
    document.getElementById('sms-lien').href = smsUrl(0);
    box.hidden = !svg; fin.hidden = !!svg;
    (svg ? box : fin).scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'center' });
  }

  btn.addEventListener('click', function () {
    if (!valid()) return;
    if (canSms) {
      box.hidden = true; fin.hidden = false;
      location.href = smsUrl(0);
    } else showQr();
  });
  document.getElementById('sms-copier').addEventListener('click', function () { copy(this); });
  document.getElementById('sms-copier2').addEventListener('click', function () { copy(this); });
  /* si on modifie une réponse après avoir affiché le QR code, on le cache pour éviter d'envoyer l'ancienne version */
  form.addEventListener('input', function () { if (!box.hidden) { box.hidden = true; } fin.hidden = true; });
  form.addEventListener('change', function () { if (!box.hidden) { box.hidden = true; } fin.hidden = true; });
})();
