import { loadData } from '../lib/common.mjs';

export const config = { path: '/api/site' };

/* Public : renvoie le contenu modifié dans l'admin. Tant que rien n'a été enregistré,
   le site garde simplement le contenu écrit dans index.html. */
export default async () => {
  try {
    const d = await loadData();
    if (!d) return new Response('{"error":"empty"}', { status: 404, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
    return new Response(JSON.stringify(d), {
      status: 200,
      headers: {
        'content-type': 'application/json; charset=utf-8',
        /* le navigateur redemande toujours ; le CDN de Netlify garde une copie,
           vidée à chaque enregistrement de l'admin (et au plus tard après 2 minutes) */
        'cache-control': 'public, max-age=0, must-revalidate',
        'netlify-cdn-cache-control': 'public, durable, s-maxage=120',
        'netlify-cache-tag': 'lm-site-data',
      },
    });
  } catch (e) {
    return new Response('{"error":"unavailable"}', { status: 502, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
  }
};
