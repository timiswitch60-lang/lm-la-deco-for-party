import crypto from 'node:crypto';
import { purgeCache } from '@netlify/functions';
import {
  json, isAdmin, makeToken, cookieHeader, codeOk, readBody, loadData, clean, urlsOf, mediaKey,
  dataStore, mediaStore, MO, IMG_MAX, CHUNK, VIDEO_MAX,
  avisStore, listAvis, googleSearch, googleData, googleKey,
} from '../lib/common.mjs';

export const config = { path: '/api/admin' };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const IMG = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const VID = { 'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov' };
const rid = () => crypto.randomBytes(9).toString('base64url').replace(/[^A-Za-z0-9]/g, 'x');

async function removeMedia(urls) {
  const ms = mediaStore();
  let n = 0;
  for (const u of urls) {
    const k = mediaKey(u);
    if (!k) continue;
    try {
      if (k.kind === 'img') { await ms.delete(k.key); n++; }
      else {
        const { blobs } = await ms.list({ prefix: 'video/' + k.id + '/' });
        for (const b of blobs) await ms.delete(b.key);
        n++;
      }
    } catch (e) { /* on continue */ }
  }
  return n;
}

export default async (req, context) => {
  const q = new URL(req.url).searchParams;
  const action = q.get('action') || '';
  try {
    if (action === 'login' && req.method === 'POST') {
      /* anti-devinette : 8 essais ratés depuis une même connexion bloquent la connexion 15 minutes */
      const ip = (context && context.ip) || req.headers.get('x-nf-client-connection-ip') || 'inconnu';
      const lk = 'login/' + crypto.createHash('sha256').update('lm' + ip).digest('hex').slice(0, 24);
      const ds = dataStore();
      const tries = (await ds.get(lk, { type: 'json' }).catch(() => null)) || { n: 0, at: 0 };
      if (tries.n >= 8 && Date.now() - tries.at < 15 * 60 * 1000) {
        await sleep(1200);
        return json(429, { error: 'locked', message: 'Trop d’essais. Réessayez dans 15 minutes.' });
      }
      const { code } = JSON.parse((await readBody(req, 4096)).toString() || '{}');
      if (!codeOk(code)) {
        const n = Date.now() - tries.at > 15 * 60 * 1000 ? 1 : tries.n + 1;
        await ds.setJSON(lk, { n, at: Date.now() }).catch(() => {});
        await sleep(1200);
        return json(401, { error: 'bad', message: 'Code incorrect.' });
      }
      await ds.delete(lk).catch(() => {});
      return json(200, { ok: true }, { 'set-cookie': cookieHeader(await makeToken(), 12 * 3600) });
    }
    if (action === 'logout') return json(200, { ok: true }, { 'set-cookie': cookieHeader('', 0) });

    if (!(await isAdmin(req))) return json(401, { error: 'auth', message: 'Connectez-vous.' });
    if (req.method === 'POST' && req.headers.get('x-admin') !== '1') return json(403, { error: 'csrf' });

    if (action === 'data') {
      const data = await loadData();
      return json(200, { data, fromSeed: !data });
    }

    if (action === 'save' && req.method === 'POST') {
      const body = JSON.parse((await readBody(req, 2 * MO)).toString() || '{}');
      const next = clean(body.data);
      let prev = null;
      try { prev = await loadData(); } catch (e) {}
      await dataStore().setJSON('site.json', next);
      try { await purgeCache({ tags: ['lm-site-data', 'lm-avis'] }); } catch (e) { /* le site se met à jour au plus tard en 2 minutes */ }
      /* On supprime seulement les fichiers envoyés qui ne sont plus utilisés nulle part. */
      const keep = urlsOf(next);
      const gone = [...urlsOf(prev)].filter((u) => !keep.has(u) && mediaKey(u));
      const removed = gone.length ? await removeMedia(gone) : 0;
      return json(200, { ok: true, data: next, removed });
    }

    if (action === 'upload' && req.method === 'POST') {
      const type = String(req.headers.get('content-type') || '').split(';')[0];
      if (!IMG[type]) return json(415, { error: 'type', message: 'Format non pris en charge (JPEG, PNG, WebP).' });
      const buf = await readBody(req, IMG_MAX);
      const base = String(q.get('name') || 'photo').toLowerCase().replace(/\.[a-z0-9]+$/, '').normalize('NFD').replace(/[̀-ͯ]/g, '')
        .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'photo';
      const name = `${base}-${rid()}.${IMG[type]}`;
      await mediaStore().set('img/' + name, buf, { metadata: { type, size: buf.length } });
      return json(200, { url: '/media/img/' + name, size: buf.length });
    }

    /* Vidéo : envoyée en morceaux de 3 Mo (limite de taille des requêtes Netlify). */
    if (action === 'video-start' && req.method === 'POST') {
      const { type, size } = JSON.parse((await readBody(req, 4096)).toString() || '{}');
      if (!VID[type]) return json(415, { error: 'type', message: 'Format vidéo non pris en charge (MP4, WebM, MOV).' });
      if (!(size > 0) || size > VIDEO_MAX) return json(413, { error: 'size', message: 'Vidéo trop lourde (200 Mo maximum).' });
      return json(200, { id: rid() + rid(), chunk: CHUNK, ext: VID[type] });
    }
    if (action === 'video-part' && req.method === 'POST') {
      const id = String(q.get('id') || ''), i = Number(q.get('i'));
      if (!/^[A-Za-z0-9]{10,40}$/.test(id) || !Number.isInteger(i) || i < 0 || i > 200) return json(400, { error: 'bad' });
      const buf = await readBody(req, CHUNK);
      await mediaStore().set(`video/${id}/${String(i).padStart(4, '0')}`, buf);
      return json(200, { ok: true });
    }
    if (action === 'video-done' && req.method === 'POST') {
      const { id, type, size } = JSON.parse((await readBody(req, 4096)).toString() || '{}');
      if (!/^[A-Za-z0-9]{10,40}$/.test(String(id)) || !VID[type]) return json(400, { error: 'bad' });
      const n = Math.ceil(size / CHUNK);
      const { blobs } = await mediaStore().list({ prefix: `video/${id}/0` });
      if (blobs.length !== n) return json(400, { error: 'parts', message: 'La vidéo n’a pas été reçue en entier. Réessayez.' });
      await mediaStore().setJSON(`video/${id}/meta`, { type, size, chunk: CHUNK, n });
      return json(200, { url: `/media/video/${id}.${VID[type]}` });
    }

    /* ---------- avis déposés sur le site ---------- */
    if (action === 'avis-list') {
      return json(200, { avis: await listAvis(), googleKey: !!googleKey() });
    }
    if ((action === 'avis-set' || action === 'avis-delete') && req.method === 'POST') {
      const { id, status } = JSON.parse((await readBody(req, 4096)).toString() || '{}');
      if (!/^[A-Za-z0-9-]{10,80}$/.test(String(id))) return json(400, { error: 'bad' });
      const st = avisStore();
      if (action === 'avis-delete') await st.delete('r/' + id);
      else {
        if (!['published', 'pending', 'hidden'].includes(status)) return json(400, { error: 'bad' });
        const r = await st.get('r/' + id, { type: 'json' });
        if (!r) return json(404, { error: 'gone', message: 'Cet avis n’existe plus.' });
        await st.setJSON('r/' + id, { ...r, status });
      }
      try { await purgeCache({ tags: ['lm-avis'] }); } catch (e) {}
      return json(200, { ok: true });
    }

    /* ---------- fiche Google ---------- */
    if (action === 'google-search' && req.method === 'POST') {
      if (!googleKey()) return json(400, { error: 'key', message: 'La clé Google n’est pas encore réglée dans Netlify (voir le guide).' });
      const { q } = JSON.parse((await readBody(req, 4096)).toString() || '{}');
      return json(200, { places: await googleSearch(String(q || '').slice(0, 120) || 'LM La Déco for Party') });
    }
    if (action === 'google-refresh' && req.method === 'POST') {
      if (!googleKey()) return json(400, { error: 'key', message: 'La clé Google n’est pas encore réglée dans Netlify (voir le guide).' });
      const d = await loadData();
      if (!d || !d.googlePlace) return json(400, { error: 'place', message: 'Choisissez d’abord la fiche Google.' });
      const g = await googleData(d.googlePlace.id, true);
      try { await purgeCache({ tags: ['lm-avis'] }); } catch (e) {}
      return json(200, { google: { name: g.name, rating: g.rating, count: g.count, reviews: (g.reviews || []).length, fetchedAt: g.fetchedAt } });
    }

    if (action === 'usage') {
      const ms = mediaStore();
      const { blobs } = await ms.list();
      const keys = blobs.map((b) => b.key).filter((k) => k.startsWith('img/') || k.endsWith('/meta'));
      let bytes = 0, photos = 0, videos = 0;
      for (let i = 0; i < keys.length; i += 25) {
        await Promise.all(keys.slice(i, i + 25).map(async (k) => {
          if (k.startsWith('img/')) {
            photos++;
            const m = await ms.getMetadata(k);
            bytes += (m && m.metadata && Number(m.metadata.size)) || 0;
          } else {
            videos++;
            const m = await ms.get(k, { type: 'json' });
            bytes += (m && Number(m.size)) || 0;
          }
        }));
      }
      return json(200, { bytes, photos, videos });
    }

    return json(404, { error: 'unknown' });
  } catch (e) {
    const code = e && e.code === 413 ? 413 : 500;
    return json(code, { error: 'server', message: code === 413 ? 'Fichier trop lourd.' : 'Erreur : ' + (e && e.message ? e.message : 'inconnue') });
  }
};
