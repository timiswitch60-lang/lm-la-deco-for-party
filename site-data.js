/* LM La Déco for Party : applique sur la page le contenu modifié dans l'administration (/admin/).
   Si rien n'a encore été enregistré, ou si le service ne répond pas, la page garde son contenu d'origine. */
(function () {
  'use strict';
  var esc = function (s) { var d = document.createElement('div'); d.textContent = s == null ? '' : String(s); return d.innerHTML; };
  var attr = function (s) { return esc(s).replace(/"/g, '&quot;'); };
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function galleries(list) {
    var box = document.getElementById('galeries');
    if (!box || !Array.isArray(list)) return;
    box.innerHTML = list.filter(function (g) { return g.visible !== false && g.items && g.items.length; }).map(function (g) {
      var items = g.items.map(function (x) {
        var cap = x.caption || g.title;
        return '<button class="galerie-item" data-full="' + attr(x.url) + '" aria-label="Agrandir l\'image ' + attr(cap) + '">' +
          '<img src="' + attr(x.url) + '" alt="LM La Déco for Party - ' + attr(cap) + '" loading="lazy" decoding="async"></button>';
      }).join('');
      return '<section class="galerie ' + attr(g.id) + '" id="' + attr(g.id) + '"><div class="wrap">' +
        '<div class="section-head reveal visible"><h2>' + esc(g.title) + '</h2>' + (g.description ? '<p>' + esc(g.description) + '</p>' : '') + '</div>' +
        '<div class="galerie-carousel reveal visible"><button class="galerie-nav galerie-prev" aria-label="Défiler vers la gauche">&#8249;</button>' +
        '<div class="galerie-track" id="' + attr(g.id) + '-grid">' + items + '</div>' +
        '<button class="galerie-nav galerie-next" aria-label="Défiler vers la droite">&#8250;</button></div>' +
        '<p class="galerie-hint">Glissez vers la gauche pour découvrir la suite</p></div></section>';
    }).join('');
    if (window.LM_initGaleries) window.LM_initGaleries();
  }

  function hero(h) {
    var img = $('.hero-photo-frame img');
    if (img && h && h.image) img.src = h.image;
  }

  function about(a) {
    if (!a) return;
    var img = $('.about-photo img');
    if (img && a.image) img.src = a.image;
    var box = $('.about-text');
    if (box && Array.isArray(a.paragraphs) && a.paragraphs.length) {
      $$('p:not([class])', box).forEach(function (p) { p.remove(); });
      var sig = $('.about-signature', box);
      a.paragraphs.forEach(function (t) { var p = document.createElement('p'); p.textContent = t; box.insertBefore(p, sig); });
    }
  }

  function stats(list) {
    var items = $$('.stat-item');
    if (!Array.isArray(list) || !list.length) return;
    list.forEach(function (s, i) {
      var it = items[i];
      if (!it) return;
      var n = $('.stat-number', it), sx = $('.stat-suffix', it), lb = $('.stat-label', it);
      if (n) { var was = n.dataset.target; n.dataset.target = String(s.value); if (n.textContent !== '0' && n.textContent === was) n.textContent = String(s.value); }
      if (sx) sx.textContent = s.suffix || '';
      if (lb) lb.textContent = s.label || '';
    });
  }

  function prestations(list) {
    var box = $('.presta-list');
    if (!box || !Array.isArray(list) || !list.length) return;
    box.innerHTML = list.map(function (p, i) {
      return '<div class="presta-row reveal visible is-visible"><span class="num">' + String(i + 1).padStart(2, '0') + '</span><h3>' + esc(p.title) + '</h3><p>' + esc(p.text) + '</p></div>';
    }).join('');
  }

  function video(v) {
    var sec = document.getElementById('demo');
    if (!sec || !v) return;
    if (v.visible === false) { sec.style.display = "none"; var l = $('a[href="#demo"]'); if (l) l.style.display = "none"; return; }
    var el = $('video', sec), src = el && $('source', el);
    if (el && src && v.url && src.getAttribute('src') !== v.url) { src.setAttribute('src', v.url); el.load(); }
  }

  /* ---------- avis (Google + site) et note moyenne en direct ---------- */
  function starsHtml(n) {
    var r = Math.round(Math.max(0, Math.min(5, Number(n) || 0)));
    return '★★★★★'.slice(0, r) + '<span class="vide">' + '★★★★★'.slice(0, 5 - r) + '</span>';
  }
  function month(d) {
    if (!d) return '';
    try { return new Date(d.slice(0, 7) + '-15T12:00').toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }); } catch (e) { return ''; }
  }
  function card(r, source) {
    var info = source === 'google' ? r.when : [r.event, month(r.date)].filter(Boolean).join(' · ');
    var who = source === 'google' && r.authorUri
      ? '<a href="' + attr(r.authorUri) + '" target="_blank" rel="noopener nofollow">' + esc(r.author) + '</a>'
      : esc(source === 'google' ? r.author : (r.name || 'Client·e'));
    return '<figure class="avis-card reveal visible is-visible"><div class="avis-top"><div class="avis-stars" aria-label="' + r.rating + ' sur 5">' + starsHtml(r.rating) + '</div>' +
      (source === 'google' ? '<span class="avis-source">Google</span>' : '') + '</div>' +
      '<blockquote>« ' + esc(r.text) + ' »</blockquote><figcaption>' + who + (info ? ' <span>' + esc(info) + '</span>' : '') + '</figcaption></figure>';
  }
  var AVIS = null, SHOWN = 6;
  function noteStat(s) {
    var items = $$('.stat-item');
    var it = items.filter(function (x) { return /note/i.test(($('.stat-label', x) || {}).textContent || ''); })[0] || items[items.length - 1];
    if (!it || !s.average) return;
    var n = $('.stat-number', it), sx = $('.stat-suffix', it), lb = $('.stat-label', it);
    var changed = n.dataset.target !== String(s.average) || n.dataset.decimals !== '1';
    n.dataset.target = String(s.average); n.dataset.decimals = '1';
    if (sx) sx.textContent = '★';
    if (lb) lb.textContent = 'Note clients · ' + s.count + ' avis';
    if (changed && n.dataset.done && window.LM_animateCounter) window.LM_animateCounter(n);
  }
  function renderAvis(s) {
    AVIS = s;
    var old = document.getElementById('google-avis-plus'); if (old) old.remove();
    var res = document.getElementById('avis-resume');
    if (res && s.average) {
      res.hidden = false;
      $('#avis-moyenne').textContent = s.average.toFixed(1).replace('.', ',');
      $('#avis-moyenne-etoiles').innerHTML = starsHtml(s.average);
      $('#avis-moyenne-texte').textContent = 'Note moyenne sur ' + s.count + ' avis' + (s.google && s.google.count ? ' (Google et site)' : '');
    }
    noteStat(s);
    var g = s.google, gg = document.getElementById('google-avis-grid');
    if (g) {
      var w = document.getElementById('google-write-review');
      if (w && g.writeUrl) w.href = g.writeUrl;
      var sub = document.getElementById('google-avis-sub');
      if (sub && g.rating) sub.textContent = g.rating.toFixed(1).replace('.', ',') + ' sur 5 · ' + g.count + ' avis sur Google';
      if (gg && g.reviews && g.reviews.length) {
        gg.innerHTML = g.reviews.map(function (r) { return card(r, 'google'); }).join('');
        if (g.mapsUri) gg.insertAdjacentHTML('afterend', '<p class="avis-more" id="google-avis-plus"><a class="btn btn-outline-dark" href="' + attr(g.mapsUri) + '" target="_blank" rel="noopener">Voir tous les avis sur Google</a></p>');
      }
    }
    var cg = document.getElementById('community-avis-grid');
    if (cg) {
      var list = s.site || [];
      cg.innerHTML = list.length ? list.slice(0, SHOWN).map(function (r) { return card(r, 'site'); }).join('')
        : '<div class="avis-empty"><p>Soyez la première personne à laisser un avis !</p></div>';
      var more = document.getElementById('avis-plus');
      if (more) more.remove();
      if (list.length > SHOWN) {
        cg.insertAdjacentHTML('afterend', '<p class="avis-more" id="avis-plus"><button class="btn btn-outline-dark" type="button">Voir plus d’avis</button></p>');
        $('#avis-plus button').addEventListener('click', function () { SHOWN += 6; renderAvis(AVIS); });
      }
    }
  }
  function loadAvis(fresh) {
    return fetch('/api/avis' + (fresh ? '?t=' + Date.now() : ''), { cache: 'no-cache', credentials: 'omit' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (s) { if (s) renderAvis(s); return s; })
      .catch(function () { return null; });
  }

  /* formulaire « Laisser un avis » */
  function initForm() {
    var f = document.getElementById('avis-form'), open = document.getElementById('avis-ouvrir');
    if (!f || !open) return;
    var msg = document.getElementById('avis-form-msg'), btn = document.getElementById('avis-envoyer'), t0 = 0;
    var say = function (t, k) { msg.textContent = t; msg.className = 'avis-form-msg ' + (k || ''); msg.hidden = !t; };
    open.addEventListener('click', function () {
      f.hidden = !f.hidden; open.setAttribute('aria-expanded', String(!f.hidden));
      if (!f.hidden) { t0 = Date.now(); say(''); f.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'center' }); }
    });
    document.getElementById('avis-annuler').addEventListener('click', function () { f.hidden = true; open.setAttribute('aria-expanded', 'false'); });
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var fd = new FormData(f), rating = Number(fd.get('rating'));
      if (!rating) return say('Choisissez une note en cliquant sur les étoiles.', 'bad');
      if (String(fd.get('name') || '').trim().length < 2) return say('Indiquez votre prénom.', 'bad');
      if (String(fd.get('text') || '').trim().length < 10) return say('Votre avis est un peu court (10 caractères minimum).', 'bad');
      if (!f.consent.checked) return say('Cochez la case d’accord pour la publication.', 'bad');
      btn.disabled = true; say('Envoi en cours…');
      var body = { rating: rating, name: fd.get('name'), event: fd.get('event'), text: fd.get('text'), consent: true, website: fd.get('website'), t: t0 || Date.now() - 60000 };
      fetch('/api/avis', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
        .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
        .then(function (x) {
          btn.disabled = false;
          if (!x.ok) return say(x.j.message || 'Avis non envoyé. Réessayez.', 'bad');
          f.reset();
          if (x.j.status === 'published') {
            say('Merci beaucoup ! Votre avis est publié.', 'ok');
            setTimeout(function () { f.hidden = true; open.setAttribute('aria-expanded', 'false'); var g = document.getElementById('community-avis-grid'); if (g) g.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'center' }); }, 2200);
            var mine = { name: body.name, event: body.event, rating: rating, text: body.text, date: new Date().toISOString().slice(0, 10) };
            loadAvis(true).then(function (s) {
              /* si le cache n'est pas encore à jour, on ajoute l'avis tout de suite à l'écran */
              s = s || AVIS || { site: [], count: 0, average: null };
              var here = (s.site || []).some(function (r) { return r.text === mine.text && r.name === mine.name; });
              if (!here) {
                var sum = (s.average || 0) * (s.count || 0) + rating, n = (s.count || 0) + 1;
                s.site = [mine].concat(s.site || []); s.count = n; s.average = Math.round(sum / n * 10) / 10;
                renderAvis(s);
              }
            });
          } else say('Merci beaucoup ! Votre avis sera publié après une rapide vérification.', 'ok');
        })
        .catch(function () { btn.disabled = false; say('Connexion impossible. Réessayez dans un instant.', 'bad'); });
    });
  }

  function apply(d) {
    var parts = [[galleries, d.galleries], [hero, d.hero], [about, d.about], [stats, d.stats], [prestations, d.prestations], [video, d.video]];
    parts.forEach(function (p) { try { p[0](p[1]); } catch (e) { if (window.console) console.warn('LM admin', e); } });
    /* ouverture directe d'une galerie depuis l'admin (lien « Voir sur le site ») */
    if (location.hash.length > 1) {
      var t = document.getElementById(decodeURIComponent(location.hash.slice(1)));
      if (t && t.closest && t.closest('#galeries')) setTimeout(function () { t.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' }); }, 60);
    }
  }

  initForm();
  if (location.protocol === 'file:') return; /* test en local sans serveur : contenu d'origine */
  fetch('/api/site', { cache: 'no-cache', credentials: 'omit' })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (d) { if (d && d.version) apply(d); })
    .catch(function () {})
    .then(function () { return loadAvis(false); });
})();
