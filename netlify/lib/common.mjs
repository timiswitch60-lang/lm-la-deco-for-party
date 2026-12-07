import crypto from 'node:crypto';
import { getStore } from '@netlify/blobs';

/* ------------------------------------------------------------------
   Réglages. Le code d'accès n'est jamais écrit en clair ici : seule son
   empreinte (scrypt) l'est. Pour le changer : Netlify > Project configuration
   > Environment variables > ADMIN_CODE (prioritaire sur l'empreinte), puis redéployer.
------------------------------------------------------------------ */
export const COOKIE = 'lm_admin';
const TTL = 12 * 3600; // durée d'une connexion, en secondes
const CODE_SALT = 'fbb8a3fbd08b8708bb29ca234859a7f9';
const CODE_HASH = '3c60a278f629985c789b2680a7c737518a07b573ad68e94b7ca7a8f44727655a';

/* Stockages Netlify Blobs (gratuits, créés automatiquement au premier enregistrement) */
export const dataStore = () => getStore({ name: 'lm-site', consistency: 'strong' });
export const mediaStore = () => getStore({ name: 'lm-media', consistency: 'strong' });
export const avisStore = () => getStore({ name: 'lm-avis', consistency: 'strong' });

export const MO = 1024 * 1024;
export const IMG_MAX = 4 * MO;     // une photo (déjà réduite par la page admin)
export const CHUNK = 3 * MO;       // morceau de vidéo envoyé ou servi en une fois
export const VIDEO_MAX = 200 * MO; // vidéo la plus lourde acceptée

/* ---------- réponses ---------- */
export const json = (status, obj, headers = {}) =>
  new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers } });

/* ---------- session ---------- */
/* Clé de signature des connexions : variable SESSION_SECRET, sinon une clé aléatoire
   créée au premier passage et gardée dans le stockage privé Netlify Blobs. */
let SECRET = null;
async function secret() {
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
  if (SECRET) return SECRET;
  const st = dataStore();
  let s = await st.get('session-secret').catch(() => null);
  if (!s) { s = crypto.randomBytes(32).toString('hex'); await st.set('session-secret', s); s = (await st.get('session-secret')) || s; }
  SECRET = s;
  return s;
}
const b64 = (s) => Buffer.from(s).toString('base64url');
const sign = async (p) => crypto.createHmac('sha256', await secret()).update(p).digest('base64url');
export async function makeToken() {
  const p = b64(String(Math.floor(Date.now() / 1000) + TTL));
  return p + '.' + (await sign(p));
}
async function checkToken(t) {
  if (!t) return false;
  const [p, s] = String(t).split('.');
  if (!p || !s) return false;
  const a = Buffer.from(s), b = Buffer.from(await sign(p));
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
  code = String(code || '').slice(0, 200);
  if (process.env.ADMIN_CODE) {
    const h = (x) => crypto.createHash('sha256').update(String(x)).digest();
    return crypto.timingSafeEqual(h(code), h(process.env.ADMIN_CODE));
  }
  const got = crypto.scryptSync(code, CODE_SALT, 32, { N: 16384, r: 8, p: 1 });
  return crypto.timingSafeEqual(got, Buffer.from(CODE_HASH, 'hex'));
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
  const gp = d.googlePlace || {};
  const googlePlace = /^[A-Za-z0-9_-]{10,300}$/.test(gp.id || '') ? { id: gp.id, name: str(gp.name, 120), address: str(gp.address, 200) } : null;
  const avisAuto = d.avisAuto !== false;
  const out = { version: 1, updatedAt: new Date().toISOString(), hero, about, stats, prestations, video, galleries, reviews, avisAuto, googlePlace };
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

/* ------------------------------------------------------------------
   Avis : avis déposés sur le site (un fichier par avis) + avis Google
------------------------------------------------------------------ */
export async function purge(tags) {
  try { const { purgeCache } = await import('@netlify/functions'); await purgeCache({ tags }); } catch (e) { /* le cache expire seul */ }
}

export async function listAvis() {
  const st = avisStore();
  const { blobs } = await st.list({ prefix: 'r/' });
  const out = [];
  for (let i = 0; i < blobs.length; i += 25) {
    const part = await Promise.all(blobs.slice(i, i + 25).map((b) => st.get(b.key, { type: 'json' }).catch(() => null)));
    part.forEach((r) => { if (r && r.id) out.push(r); });
  }
  return out.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
}

export function cleanAvis(b) {
  const s = (v, n) => (typeof v === 'string' ? v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/\s+\n/g, '\n').trim().slice(0, n) : '');
  const name = s(b.name, 60), event = s(b.event, 60), text = s(b.text, 1200);
  const rating = Math.round(Number(b.rating));
  if (name.length < 2) throw new Error('Indiquez votre prénom.');
  if (!(rating >= 1 && rating <= 5)) throw new Error('Choisissez une note de 1 à 5 étoiles.');
  if (text.length < 10) throw new Error('Votre avis est un peu court (10 caractères minimum).');
  if (/https?:\/\/|www\./i.test(text + name)) throw new Error('Les liens ne sont pas acceptés dans les avis.');
  if (b.consent !== true) throw new Error('Cochez la case d’accord pour la publication.');
  return { name, event, text, rating };
}

const GOOGLE_EVERY = 6 * 3600 * 1000; // la fiche Google est relue au plus toutes les 6 heures
export const googleKey = () => process.env.GOOGLE_PLACES_KEY || '';

async function gfetch(url, opt) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 6000);
  try { return await fetch(url, { ...opt, signal: ctl.signal }); } finally { clearTimeout(t); }
}

export async function googleSearch(q) {
  const r = await gfetch('https://places.googleapis.com/v1/places:searchText', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'X-Goog-Api-Key': googleKey(), 'X-Goog-FieldMask': 'places.id,places.displayName,places.formattedAddress,places.rating,places.userRatingCount' },
    body: JSON.stringify({ textQuery: q, languageCode: 'fr', regionCode: 'FR' }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((j.error && j.error.message) || 'Google a refusé la recherche (' + r.status + ').');
  return (j.places || []).slice(0, 8).map((p) => ({ id: p.id, name: (p.displayName && p.displayName.text) || '', address: p.formattedAddress || '', rating: p.rating || null, count: p.userRatingCount || 0 }));
}

async function googleFetch(placeId) {
  const r = await gfetch(`https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}?languageCode=fr`, {
    headers: { 'X-Goog-Api-Key': googleKey(), 'X-Goog-FieldMask': 'id,displayName,rating,userRatingCount,reviews,googleMapsUri' },
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((j.error && j.error.message) || 'Google a refusé la demande (' + r.status + ').');
  return {
    placeId, fetchedAt: Date.now(), name: (j.displayName && j.displayName.text) || '',
    rating: typeof j.rating === 'number' ? j.rating : null, count: Number(j.userRatingCount) || 0, mapsUri: j.googleMapsUri || '',
    reviews: (j.reviews || []).slice(0, 5).map((v) => ({
      author: (v.authorAttribution && v.authorAttribution.displayName) || 'Client Google',
      authorUri: (v.authorAttribution && v.authorAttribution.uri) || '',
      rating: Number(v.rating) || 5,
      text: ((v.text && v.text.text) || (v.originalText && v.originalText.text) || '').slice(0, 1500),
      when: v.relativePublishTimeDescription || '', time: v.publishTime || '',
    })),
  };
}

/* Renvoie les données Google gardées, en les relisant chez Google si elles ont plus de 6 heures. */
export async function googleData(placeId, force = false) {
  if (!placeId) return null;
  const st = avisStore();
  let g = null;
  try { g = await st.get('google.json', { type: 'json' }); } catch (e) {}
  if (g && g.placeId !== placeId) g = null;
  const stale = !g || force || Date.now() - (g.fetchedAt || 0) > GOOGLE_EVERY;
  if (stale && googleKey()) {
    /* on note la tentative tout de suite : une panne Google ne déclenche pas une demande par visite */
    try { if (g) await st.setJSON('google.json', { ...g, fetchedAt: Date.now() - GOOGLE_EVERY + 15 * 60 * 1000 }); } catch (e) {}
    try { g = await googleFetch(placeId); await st.setJSON('google.json', g); }
    catch (e) { if (force) throw e; }
  }
  return g;
}

export const writeReviewUrl = (placeId) => (placeId ? 'https://search.google.com/local/writereview?placeid=' + encodeURIComponent(placeId) : '');
