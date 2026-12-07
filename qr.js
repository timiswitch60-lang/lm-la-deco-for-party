/* Générateur de QR code (mode octets, correction L ou M, versions 1 à 40). Aucun service externe. */
(function () {
  'use strict';
  /* octets de correction par bloc, et nombre de blocs, selon la version (index 1 à 40) */
  var ECC = [
    [0, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
    [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28]
  ];
  var BLK = [
    [0, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25],
    [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49]
  ];
  var LVLBITS = [1, 0]; /* L = 01, M = 00 */

  function rawModules(v) {
    var r = (16 * v + 128) * v + 64;
    if (v >= 2) { var n = Math.floor(v / 7) + 2; r -= (25 * n - 10) * n - 55; if (v >= 7) r -= 36; }
    return r;
  }
  function dataCW(v, l) { return Math.floor(rawModules(v) / 8) - ECC[l][v] * BLK[l][v]; }

  function gmul(x, y) { var z = 0; for (var i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11D); z ^= ((y >>> i) & 1) * x; } return z; }
  function rsDivisor(deg) {
    var r = []; for (var i = 0; i < deg; i++) r.push(0); r[deg - 1] = 1;
    var root = 1;
    for (var k = 0; k < deg; k++) {
      for (var j = 0; j < deg; j++) { r[j] = gmul(r[j], root); if (j + 1 < deg) r[j] ^= r[j + 1]; }
      root = gmul(root, 2);
    }
    return r;
  }
  function rsRemainder(data, div) {
    var r = div.map(function () { return 0; });
    data.forEach(function (b) {
      var f = b ^ r.shift(); r.push(0);
      div.forEach(function (c, i) { r[i] ^= gmul(c, f); });
    });
    return r;
  }

  function utf8(s) { return Array.prototype.slice.call(new TextEncoder().encode(s)); }

  function build(bytes, l) {
    var ver, cc;
    for (ver = 1; ver <= 40; ver++) {
      cc = ver < 10 ? 8 : 16;
      if (4 + cc + bytes.length * 8 <= dataCW(ver, l) * 8) break;
    }
    if (ver > 40) return null;
    var bits = [];
    var push = function (val, n) { for (var i = n - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
    push(4, 4); push(bytes.length, cc); bytes.forEach(function (b) { push(b, 8); });
    var cap = dataCW(ver, l) * 8;
    push(0, Math.min(4, cap - bits.length));
    while (bits.length % 8) bits.push(0);
    for (var pad = 0xEC; bits.length < cap; pad ^= 0xEC ^ 0x11) push(pad, 8);
    var data = [];
    for (var i = 0; i < bits.length; i += 8) { var b = 0; for (var k = 0; k < 8; k++) b = (b << 1) | bits[i + k]; data.push(b); }

    /* blocs, correction d'erreurs, entrelacement */
    var nb = BLK[l][ver], el = ECC[l][ver], raw = Math.floor(rawModules(ver) / 8);
    var nShort = nb - raw % nb, shortLen = Math.floor(raw / nb);
    var div = rsDivisor(el), blocks = [], off = 0;
    for (var bi = 0; bi < nb; bi++) {
      var len = shortLen - el + (bi < nShort ? 0 : 1);
      var d = data.slice(off, off + len); off += len;
      var e = rsRemainder(d, div);
      if (bi < nShort) d.push(0);
      blocks.push(d.concat(e));
    }
    var all = [];
    for (var x = 0; x < blocks[0].length; x++) {
      blocks.forEach(function (blk, j) { if (x !== shortLen - el || j >= nShort) all.push(blk[x]); });
    }
    return { ver: ver, all: all };
  }

  function matrix(ver, l, all, forced) {
    var size = ver * 4 + 17, M = [], F = [];
    for (var y = 0; y < size; y++) { M.push(new Array(size).fill(false)); F.push(new Array(size).fill(false)); }
    var setFn = function (x, y, d) { M[y][x] = d; F[y][x] = true; };
    for (var i = 0; i < size; i++) { setFn(6, i, i % 2 === 0); setFn(i, 6, i % 2 === 0); }
    var finder = function (cx, cy) {
      for (var dy = -4; dy <= 4; dy++) for (var dx = -4; dx <= 4; dx++) {
        var dist = Math.max(Math.abs(dx), Math.abs(dy)), xx = cx + dx, yy = cy + dy;
        if (xx >= 0 && xx < size && yy >= 0 && yy < size) setFn(xx, yy, dist !== 2 && dist !== 4);
      }
    };
    finder(3, 3); finder(size - 4, 3); finder(3, size - 4);
    var pos = [];
    if (ver > 1) {
      var n = Math.floor(ver / 7) + 2, step = ver === 32 ? 26 : Math.ceil((ver * 4 + 4) / (n * 2 - 2)) * 2;
      pos = [6]; for (var p = size - 7; pos.length < n; p -= step) pos.splice(1, 0, p);
    }
    for (var a = 0; a < pos.length; a++) for (var b = 0; b < pos.length; b++) {
      if ((a === 0 && b === 0) || (a === 0 && b === pos.length - 1) || (a === pos.length - 1 && b === 0)) continue;
      for (var dy = -2; dy <= 2; dy++) for (var dx = -2; dx <= 2; dx++) setFn(pos[a] + dx, pos[b] + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }
    var fmt = function (mask) {
      var d = (LVLBITS[l] << 3) | mask, r = d;
      for (var i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537);
      var bitsv = ((d << 10) | r) ^ 0x5412, g = function (i) { return ((bitsv >>> i) & 1) !== 0; };
      for (var i2 = 0; i2 <= 5; i2++) setFn(8, i2, g(i2));
      setFn(8, 7, g(6)); setFn(8, 8, g(7)); setFn(7, 8, g(8));
      for (var i3 = 9; i3 < 15; i3++) setFn(14 - i3, 8, g(i3));
      for (var i4 = 0; i4 < 8; i4++) setFn(size - 1 - i4, 8, g(i4));
      for (var i5 = 8; i5 < 15; i5++) setFn(8, size - 15 + i5, g(i5));
      setFn(8, size - 8, true);
    };
    fmt(0);
    if (ver >= 7) {
      var r = ver; for (var q = 0; q < 12; q++) r = (r << 1) ^ ((r >>> 11) * 0x1F25);
      var vb = (ver << 12) | r;
      for (var t = 0; t < 18; t++) { var c = ((vb >>> t) & 1) !== 0, aa = size - 11 + t % 3, bb = Math.floor(t / 3); setFn(aa, bb, c); setFn(bb, aa, c); }
    }
    /* données en zigzag */
    var k = 0;
    for (var right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (var vert = 0; vert < size; vert++) for (var j = 0; j < 2; j++) {
        var x = right - j, up = ((right + 1) & 2) === 0, y = up ? size - 1 - vert : vert;
        if (!F[y][x] && k < all.length * 8) { M[y][x] = ((all[k >>> 3] >>> (7 - (k & 7))) & 1) !== 0; k++; }
      }
    }
    var mask = function (m) {
      for (var y = 0; y < size; y++) for (var x = 0; x < size; x++) {
        if (F[y][x]) continue;
        var inv;
        switch (m) {
          case 0: inv = (x + y) % 2 === 0; break;
          case 1: inv = y % 2 === 0; break;
          case 2: inv = x % 3 === 0; break;
          case 3: inv = (x + y) % 3 === 0; break;
          case 4: inv = (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0; break;
          case 5: inv = x * y % 2 + x * y % 3 === 0; break;
          case 6: inv = (x * y % 2 + x * y % 3) % 2 === 0; break;
          default: inv = ((x + y) % 2 + x * y % 3) % 2 === 0;
        }
        if (inv) M[y][x] = !M[y][x];
      }
    };
    var penalty = function () {
      var s = 0, y, x, run, c, dark = 0;
      var line = function (get) {
        for (var a = 0; a < size; a++) {
          run = 1; c = get(a, 0);
          var str = c ? '1' : '0';
          for (var b = 1; b < size; b++) {
            var v = get(a, b); str += v ? '1' : '0';
            if (v === c) { run++; if (run === 5) s += 3; else if (run > 5) s++; } else { c = v; run = 1; }
          }
          var m1 = str.match(/10111010000/g), m2 = str.match(/00001011101/g);
          s += 40 * ((m1 ? m1.length : 0) + (m2 ? m2.length : 0));
        }
      };
      line(function (a, b) { return M[a][b]; });
      line(function (a, b) { return M[b][a]; });
      for (y = 0; y < size - 1; y++) for (x = 0; x < size - 1; x++) { c = M[y][x]; if (c === M[y][x + 1] && c === M[y + 1][x] && c === M[y + 1][x + 1]) s += 3; }
      for (y = 0; y < size; y++) for (x = 0; x < size; x++) if (M[y][x]) dark++;
      var tot = size * size; s += (Math.ceil(Math.abs(dark * 20 - tot * 10) / tot) - 1) * 10;
      return s;
    };
    var best = 0, bestP = Infinity;
    for (var m = 0; m < 8; m++) { if (forced != null && m !== forced) continue; mask(m); fmt(m); var pp = penalty(); if (pp < bestP) { bestP = pp; best = m; } mask(m); }
    mask(best); fmt(best);
    return M;
  }

  /* renvoie { modules, size, version } ou null si le texte est trop long */
  function qr(text, o) {
    var bytes = utf8(text), r = build(bytes, 1), l = 1;
    if (o && o.level === 0) r = null;
    if (!r || r.ver > 18) { var r2 = build(bytes, 0); if (r2) { r = r2; l = 0; } }
    if (!r) return null;
    var M = matrix(r.ver, l, r.all, o && o.mask);
    return { modules: M, size: M.length, version: r.ver, level: l === 1 ? 'M' : 'L' };
  }

  /* élément SVG noir sur blanc, avec la marge de 4 modules exigée par les lecteurs */
  function svg(text) {
    var q = qr(text); if (!q) return null;
    var NS = 'http://www.w3.org/2000/svg', n = q.size, z = 4, d = '';
    for (var y = 0; y < n; y++) {
      var x = 0;
      while (x < n) {
        if (!q.modules[y][x]) { x++; continue; }
        var s = x; while (x < n && q.modules[y][x]) x++;
        d += 'M' + (s + z) + ' ' + (y + z) + 'h' + (x - s) + 'v1h-' + (x - s) + 'z';
      }
    }
    var el = document.createElementNS(NS, 'svg');
    el.setAttribute('viewBox', '0 0 ' + (n + 2 * z) + ' ' + (n + 2 * z));
    el.setAttribute('shape-rendering', 'crispEdges');
    el.setAttribute('role', 'img');
    var bg = document.createElementNS(NS, 'rect');
    bg.setAttribute('width', n + 2 * z); bg.setAttribute('height', n + 2 * z); bg.setAttribute('fill', '#fff');
    var path = document.createElementNS(NS, 'path');
    path.setAttribute('d', d); path.setAttribute('fill', '#000');
    el.append(bg, path);
    el.dataset.version = q.version;
    return el;
  }
  window.QR = { make: qr, svg: svg };
})();
