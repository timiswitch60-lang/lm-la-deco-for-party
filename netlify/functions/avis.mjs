import crypto from 'node:crypto';
import { avisStore, loadData, listAvis, cleanAvis, googleData, writeReviewUrl, purge, readBody, json } from '../lib/common.mjs';

export const config = { path: '/api/avis' };

const TAG = 'lm-avis';
const round1 = (x) => Math.round(x * 10) / 10;

/* Tout ce que la page « Avis » affiche : avis Google, avis du site, note moyenne. */
async function summary() {
  const d = (await loadData().catch(() => null)) || {};
  const place = d.googlePlace || null;
  const g = place ? await googleData(place.id).catch(() => null) : null;
  const deposes = (await listAvis().catch(() => [])).filter((r) => r.status === 'published')
    .map((r) => ({ name: r.name, event: r.event, rating: r.rating, text: r.text, date: r.date }));
  const manuels = (d.reviews || []).filter((r) => r.visible !== false && r.text)
    .map((r) => ({ name: r.name, event: r.event, rating: r.rating, text: r.text, date: r.date }));
  const site = [...deposes, ...manuels].sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
  const gCount = g && g.rating ? g.count : 0;
  const sum = (gCount ? g.rating * gCount : 0) + site.reduce((s, r) => s + r.rating, 0);
  const count = gCount + site.length;
  return {
    average: count ? round1(sum / count) : null,
    count,
    google: g ? {
      name: g.name, rating: g.rating, count: g.count, reviews: g.reviews || [],
      mapsUri: g.mapsUri, writeUrl: writeReviewUrl(g.placeId),
    } : (place ? { name: place.name, rating: null, count: 0, reviews: [], mapsUri: '', writeUrl: writeReviewUrl(place.id) } : null),
    site,
    moderation: d.avisAuto === false,
  };
}

export default async (req, context) => {
  try {
    if (req.method === 'GET') {
      const s = await summary();
      return new Response(JSON.stringify(s), {
        status: 200,
        headers: {
          'content-type': 'application/json; charset=utf-8',
          'cache-control': 'public, max-age=0, must-revalidate',
          'netlify-cdn-cache-control': 'public, durable, s-maxage=600',
          'netlify-cache-tag': TAG,
        },
      });
    }

    if (req.method === 'POST') {
      const b = JSON.parse((await readBody(req, 16 * 1024)).toString() || '{}');
      /* pièges à robots : champ caché rempli, ou formulaire envoyé en moins de 4 secondes */
      if (b.website || !(Number(b.t) > 0) || Date.now() - Number(b.t) < 4000) return json(200, { ok: true, status: 'pending' });
      const r = cleanAvis(b);
      const st = avisStore();
      /* 3 avis par jour au maximum depuis une même connexion */
      const day = new Date().toISOString().slice(0, 10);
      const ip = (context && context.ip) || req.headers.get('x-nf-client-connection-ip') || 'inconnu';
      const ipKey = 'ip/' + day + '/' + crypto.createHash('sha256').update(ip + day).digest('hex').slice(0, 24);
      const n = Number(await st.get(ipKey).catch(() => 0)) || 0;
      if (n >= 3) return json(429, { error: 'limit', message: 'Vous avez déjà envoyé plusieurs avis aujourd’hui. Merci !' });
      await st.set(ipKey, String(n + 1));
      try { const { blobs } = await st.list({ prefix: 'ip/' }); for (const x of blobs) if (!x.key.startsWith('ip/' + day + '/')) await st.delete(x.key); } catch (e) {}

      const d = (await loadData().catch(() => null)) || {};
      const status = d.avisAuto === false ? 'pending' : 'published';
      const id = new Date().toISOString().replace(/[:.]/g, '-') + '-' + crypto.randomBytes(4).toString('hex');
      await st.setJSON('r/' + id, { id, ...r, date: day, status, createdAt: new Date().toISOString() });
      if (status === 'published') await purge([TAG]);
      return json(200, { ok: true, status });
    }

    return json(405, { error: 'method' });
  } catch (e) {
    return json(400, { error: 'bad', message: e && e.message ? e.message : 'Avis non envoyé.' });
  }
};
