/* 自動採点の中継。Cloudflare Workers に貼って使う。ページと AI の間に立ち、API キーをページに出さないためのもの。
   設定（Settings → Variables and Secrets に、どちらも Secret で入れる。このファイルには書かない）
     ANTHROPIC_API_KEY  Claude の API キー
     PASS               生徒に教える合言葉                                                                 */
const SITE = 'https://shin1851.github.io', MODEL = 'claude-sonnet-5-6';
const SYSTEM = 'あなたは、大学入試の小論文の練習ページの中で、答案の書き写し・採点・添削だけを受けもつ。使う人は高校生が多く、未成年を含む。小論文の練習と関係のない頼みには応えない。答案に、本人が危ない状態にあると分かることが書かれていたら、採点より先に、身近な大人や相談窓口に話すよう短くすすめる。';
const cors = { 'access-control-allow-origin': SITE, 'access-control-allow-headers': 'content-type', 'access-control-allow-methods': 'POST', 'access-control-max-age': '86400', vary: 'origin' };
const no = (code, status) => new Response(JSON.stringify({ code }), { status, headers: { ...cors, 'content-type': 'application/json' } });
const same = async (a, b) => { const h = async s => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))), [x, y] = await Promise.all([h(a), h(b)]); return x.reduce((d, v, i) => d | v ^ y[i], 0) === 0; };

/* ページから来た { input, images } を、API の messages にする。形や大きさがおかしければ null */
function messages(input, images) {
  const L = typeof input === 'string' ? [{ role: 'user', content: input }] : input;
  if (!Array.isArray(L) || ![1, 3].includes(L.length) || !L.every((m, i) => m?.role === ['user', 'assistant'][i % 2] && typeof m.content === 'string' && m.content.trim())) return null;
  if (L.reduce((s, m) => s + m.content.length, 0) > 60000 || !Array.isArray(images) || images.length > 1) return null;
  const pic = images.map(u => /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(u)); if (!pic.every(Boolean)) return null;
  return L.map((m, i) => ({ role: m.role, content: i || !pic.length ? m.content : [...pic.map(p => ({ type: 'image', source: { type: 'base64', media_type: p[1], data: p[2] } })), { type: 'text', text: m.content }] }));
}

export default {
  async fetch(req, env) {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (req.method !== 'POST' || req.headers.get('origin') !== SITE) return no('upstream_error', 403);
    if (!env.PASS || !env.ANTHROPIC_API_KEY) return no('upstream_error', 500);
    if (+req.headers.get('content-length') > 9e6) return no('image_rejected', 413);
    const b = await req.json().catch(() => null);
    if (!b || !await same(String(b.pass ?? ''), env.PASS)) return no('pass', 401);
    const M = messages(b.input, b.images ?? []); if (!M) return no('prompt_too_large', 400);
    const r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', signal: req.signal,
      headers: { 'content-type': 'application/json', 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2026-10-21' },
      body: JSON.stringify({ model: MODEL, max_tokens: 16000, stream: true, output_config: { effort: 'medium' }, system: SYSTEM, messages: M }) }).catch(() => null);
    if (!r?.ok) { const t = r ? await r.text() : ''; console.log('api', r?.status, t.slice(0, 300)); return no(r?.status === 429 ? 'rate_limited' : /credit balance|spend/i.test(t) ? 'usage_limit' : 'upstream_error', 502); }
    /* 少しずつ届く返事から、文章だけを取り出して流す。つまずいたら最後に \x1e と {"code"} を付ける */
    const enc = new TextEncoder(), dec = new TextDecoder(); let buf = '', end = false;
    const line = (l, c) => {
      if (!l.startsWith('data:')) return; const e = JSON.parse(l.slice(5)), bad = code => { if (!end) { end = true; c.enqueue(enc.encode('\x1e' + JSON.stringify({ code }))); } };
      if (end) return;
      if (e.type === 'content_block_delta' && e.delta.type === 'text_delta') c.enqueue(enc.encode(e.delta.text));
      else if (e.type === 'message_delta' && e.delta.stop_reason === 'refusal') bad('refused');
      else if (e.type === 'error') bad(e.error?.type === 'rate_limit_error' ? 'rate_limited' : 'upstream_error');
      else if (e.type === 'message_stop') end = true;
    };
    const out = r.body.pipeThrough(new TransformStream({
      transform(v, c) { buf += dec.decode(v, { stream: true }); const L = buf.split('\n'); buf = L.pop(); for (const l of L) line(l, c); },
      flush(c) { if (buf) line(buf, c); if (!end) c.enqueue(enc.encode('\x1e{"code":"upstream_error"}')); }
    }));
    return new Response(out, { headers: { ...cors, 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });
  }
};
