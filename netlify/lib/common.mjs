import crypto from 'node:crypto';
import { getStore } from '@netlify/blobs';

/* ------------------------------------------------------------------
   Réglages. Pour changer le code d'accès : Netlify > Project configuration
   > Environment variables > ADMIN_CODE, puis redéployer.
------------------------------------------------------------------ */
export const COOKIE = 'lm_admin';
const TTL = 12 * 3600; // durée d'une connexion, en secondes
const ADMIN_CODE = () => process.env.ADMIN_CODE || 'deco-ruban-paillette-4827';
const secret = () => process.env.SESSION_SECRET || ('lm-deco-9c1f6a2e7b04d3' + ADMIN_CODE());

/* Stockages Netlify Blobs (gratuits, créés automatiquement au premier enregistrement) */
export const dataStore = () => getStore({ name: 'lm-site', consistency: 'strong' });
export const mediaStore = () => getStore({ name: 'lm-media', consistency: 'strong' });

export const MO = 1024 * 1024;
export const IMG_MAX = 4 * MO;     // une photo (déjà réduite par la page admin)
export const CHUNK = 3 * MO;       // morceau de vidéo envoyé ou servi en une fois
export const VIDEO_MAX = 200 * MO; // vidéo la plus lourde acceptée

/* ---------- réponses ---------- */
export const json = (status, obj, headers = {}) =>
  new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers } });

/* ---------- session ---------- */
const b64 = (s) => Buffer.from(s).toString('base64url');
const sign = (p) => crypto.createHmac('sha256', secret()).update(p).digest('base64url');
export function makeToken() {
  const p = b64(String(Math.floor(Date.now() / 1000) + TTL));
  return p + '.' + sign(p);
}
function checkToken(t) {
  if (!t) return false;
  const [p, s] = String(t).split('.');
  if (!p || !s) return false;
  const a = Buffer.from(s), b = Buffer.from(sign(p));
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;
  const exp = Number(Buffer.from(p, 'base64url').toString());
  return Number.isFinite(exp) && exp > Date.now() / 1000;
}
export function cookieOf(req) {
  const h = req.headers.get('cookie') || '';
  for (const part of h.split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === COOKIE) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return '';
}
export const isAdmin = (req) => checkToken(cookieOf(req));
export const cookieHeader = (v, maxAge) => `${COOKIE}=${encodeURIComponent(v)}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`;
export function codeOk(code) {
  const h = (x) => crypto.createHash('sha256').update(String(x)).digest();
  return crypto.timingSafeEqual(h(code || ''), h(ADMIN_CODE()));
}

export async function readBody(req, max) {
  const len = Number(req.headers.get('content-length') || 0);
  if (len > max) { const e = new Error('too large'); e.code = 413; throw e; }
  const buf = Buffer.from(await req.arrayBuffer());
  if (buf.length > max) { const e = new Error('too large'); e.code = 413; throw e; }
  return buf;
}

/* ---------- données du site ---------- */
export async function loadData() {
  const d = await dataStore().get('site.json', { type: 'json' });
  return d || null;
}

/* Validation : on ne garde que ce qu'on connaît, avec des tailles raisonnables. */
const str = (v, n = 300) => (typeof v === 'string' ? v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, n) : '');
const url = (v) => { v = str(v, 1000); return /^(\/[^/]|https:\/\/)/.test(v) ? v : ''; };
const slug = (v) => str(v, 60).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const arr = (v, n) => (Array.isArray(v) ? v.slice(0, n) : []);

export function clean(d) {
  if (!d || typeof d !== 'object') throw new Error('Données invalides.');
  const seen = new Set();
  const galleries = arr(d.galleries, 40).map((g) => {
    let id = slug(g && g.id) || slug(g && g.title) || 'galerie';
    while (seen.has(id)) id += '-2';
    seen.add(id);
    return {
      id, title: str(g.title, 90) || 'Galerie', description: str(g.description, 400), visible: g.visible !== false,
      items: arr(g.items, 300).map((x) => ({ url: url(x && x.url), caption: str(x && x.caption, 160) })).filter((x) => x.url),
    };
  });
  const hero = { image: url(d.hero && d.hero.image) };
  const about = { image: url(d.about && d.about.image), paragraphs: arr(d.about && d.about.paragraphs, 8).map((p) => str(p, 1200)).filter(Boolean) };
  const stats = arr(d.stats, 4).map((s) => ({
    value: Math.max(0, Math.min(999999, Math.round(Number(s && s.value) || 0))), suffix: str(s && s.suffix, 8), label: str(s && s.label, 40),
  }));
  const prestations = arr(d.prestations, 12).map((p) => ({ title: str(p && p.title, 80), text: str(p && p.text, 400) })).filter((p) => p.title);
  const v = d.video || {};
  const video = { url: url(v.url), visible: v.visible !== false };
  const reviews = arr(d.reviews, 60).map((r) => ({
    name: str(r && r.name, 60), event: str(r && r.event, 60), text: str(r && r.text, 1200),
    rating: Math.max(1, Math.min(5, Math.round(Number(r && r.rating) || 5))),
    date: /^\d{4}-\d{2}(-\d{2})?$/.test((r && r.date) || '') ? r.date : '', visible: !(r && r.visible === false),
  })).filter((r) => r.text);
  const out = { version: 1, updatedAt: new Date().toISOString(), hero, about, stats, prestations, video, galleries, reviews };
  if (JSON.stringify(out).length > 1500000) throw new Error('Trop de données.');
  return out;
}

/* Les fichiers envoyés par l'admin vivent sous /media/... */
export const urlsOf = (d) => {
  const s = new Set();
  if (!d) return s;
  (d.galleries || []).forEach((g) => (g.items || []).forEach((x) => s.add(x.url)));
  s.add(d.hero && d.hero.image); s.add(d.about && d.about.image); s.add(d.video && d.video.url);
  s.delete(undefined); s.delete('');
  return s;
};
/* /media/img/abc.jpg -> img/abc.jpg ; /media/video/abc.mp4 -> video/abc */
export function mediaKey(u) {
  let m = /^\/media\/img\/([A-Za-z0-9._-]+)$/.exec(u || '');
  if (m) return { kind: 'img', key: 'img/' + m[1] };
  m = /^\/media\/video\/([A-Za-z0-9_-]+)\.(mp4|webm|mov)$/.exec(u || '');
  if (m) return { kind: 'video', id: m[1] };
  return null;
}
