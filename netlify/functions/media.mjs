import { mediaStore } from '../lib/common.mjs';

export const config = { path: ['/media/img/*', '/media/video/*'] };

const notFound = () => new Response('Introuvable', { status: 404, headers: { 'cache-control': 'no-store' } });

export default async (req) => {
  const path = decodeURIComponent(new URL(req.url).pathname);
  const ms = mediaStore();

  /* Photos : le nom est unique, donc elles ne changent jamais et restent en cache. */
  let m = /^\/media\/img\/([A-Za-z0-9._-]+)$/.exec(path);
  if (m) {
    const r = await ms.getWithMetadata('img/' + m[1], { type: 'arrayBuffer' });
    if (!r || !r.data) return notFound();
    return new Response(r.data, {
      status: 200,
      headers: {
        'content-type': (r.metadata && r.metadata.type) || 'image/jpeg',
        'cache-control': 'public, max-age=31536000, immutable',
        'netlify-cdn-cache-control': 'public, durable, max-age=31536000, immutable',
      },
    });
  }

  /* Vidéos : stockées en morceaux de 3 Mo, servies par plages (comme tout lecteur vidéo le demande). */
  m = /^\/media\/video\/([A-Za-z0-9_-]+)\.(mp4|webm|mov)$/.exec(path);
  if (!m) return notFound();
  const meta = await ms.get(`video/${m[1]}/meta`, { type: 'json' });
  if (!meta) return notFound();
  const { size, chunk, type } = meta;
  let start = 0, end = size - 1;
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get('range') || '');
  if (range) {
    if (range[1] === '' && range[2] !== '') { start = Math.max(0, size - Number(range[2])); }
    else { start = Number(range[1] || 0); if (range[2] !== '') end = Math.min(size - 1, Number(range[2])); }
    if (start >= size || start > end) {
      return new Response(null, { status: 416, headers: { 'content-range': `bytes */${size}` } });
    }
  }
  /* un seul morceau par réponse : le lecteur demande la suite tout seul */
  const idx = Math.floor(start / chunk);
  end = Math.min(end, (idx + 1) * chunk - 1, size - 1);
  const part = await ms.get(`video/${m[1]}/${String(idx).padStart(4, '0')}`, { type: 'arrayBuffer' });
  if (!part) return notFound();
  const off = start - idx * chunk;
  const body = new Uint8Array(part).subarray(off, off + (end - start + 1));
  return new Response(body, {
    status: 206,
    headers: {
      'content-type': type || 'video/mp4',
      'accept-ranges': 'bytes',
      'content-range': `bytes ${start}-${end}/${size}`,
      'content-length': String(body.length),
      'cache-control': 'public, max-age=86400',
    },
  });
};
