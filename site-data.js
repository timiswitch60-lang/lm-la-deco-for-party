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

  function stars(n) { n = Math.max(1, Math.min(5, n || 5)); return '★★★★★'.slice(0, n) + '☆☆☆☆☆'.slice(0, 5 - n); }
  function month(d) {
    if (!d) return '';
    try { return new Date(d.slice(0, 7) + '-15T12:00').toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }); } catch (e) { return ''; }
  }
  function reviews(list) {
    var grid = document.getElementById('community-avis-grid');
    if (!grid || !Array.isArray(list)) return;
    var vis = list.filter(function (r) { return r.visible !== false && r.text; });
    if (!vis.length) return;
    var sub = $('#avis .avis-sub');
    if (sub) sub.textContent = 'Les retours que mes client·e·s m’ont confiés après leur événement.';
    grid.innerHTML = vis.map(function (r) {
      var info = [r.event, month(r.date)].filter(Boolean).join(' · ');
      return '<figure class="avis-card reveal visible is-visible"><div class="avis-stars" aria-label="' + r.rating + ' sur 5">' + stars(r.rating) + '</div>' +
        '<blockquote>« ' + esc(r.text) + ' »</blockquote><figcaption>' + esc(r.name || 'Client·e') + (info ? ' <span>' + esc(info) + '</span>' : '') + '</figcaption></figure>';
    }).join('');
  }

  function apply(d) {
    var parts = [[galleries, d.galleries], [hero, d.hero], [about, d.about], [stats, d.stats], [prestations, d.prestations], [video, d.video], [reviews, d.reviews]];
    parts.forEach(function (p) { try { p[0](p[1]); } catch (e) { if (window.console) console.warn('LM admin', e); } });
    /* ouverture directe d'une galerie depuis l'admin (lien « Voir sur le site ») */
    if (location.hash.length > 1) {
      var t = document.getElementById(decodeURIComponent(location.hash.slice(1)));
      if (t && t.closest && t.closest('#galeries')) setTimeout(function () { t.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' }); }, 60);
    }
  }

  if (location.protocol === 'file:') return; /* test en local sans serveur : contenu d'origine */
  fetch('/api/site', { cache: 'no-cache', credentials: 'omit' })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (d) { if (d && d.version) apply(d); })
    .catch(function () {});
})();
