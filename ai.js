/* AI とのやりとりと、写真・PDF の下ごしらえ。
   使えるものを順に選ぶ  sample：claude.ai の中の Claude  →  relay：中継サーバー（<meta name="relay">）  →  hand：指示文を写して自分の AI に貼る */
const AI = (() => {
const S = { how: '', img: 0 }; /* img は一度に送れる画像の数。0 なら写真は使えない */
const relay = document.querySelector('meta[name="relay"]')?.content || '';
let sample = null;
const ready = (async () => {
  if (relay && !window.claude?.use) { S.how = 'relay'; S.img = 1; return S; }
  try { sample = window.claude?.use ? await window.claude.use('sample') : null; } catch (e) { sample = null; }
  if (!sample) { S.how = 'hand'; return S; }
  try { const l = await sample.limits(); S.img = l.images ? l.images.maxCount : 0; } catch (e) { S.img = 0; }
  S.how = 'sample';
  return S;
})();

/* 使えない・許可されていない。この画面ではもう頼まず、手で写す方法に切り替える */
const GONE = /^(not_granted|sampling_disabled|not_declared|capability_disabled|capability_removed|hand)$/;
const SAY = {
  not_granted: 'このページで Claude を使うことが許可されていません。ページを開き直し、確認の画面で許可すると使えます。',
  sampling_disabled: 'このアカウントでは、ページの中から Claude を使えません。',
  images_unavailable: 'この画面からは写真を送れません。文章で入れてください。',
  image_rejected: 'この写真は読みこめませんでした。JPEG か PNG の写真で試してください。',
  rate_limited: '続けて使いすぎたため、いったん止められています。少し待ってから、もう一度押してください。',
  usage_limit: 'Claude の利用上限に達しています。上限が戻ってから、もう一度押してください。',
  session_expired: 'Claude へのログインが切れています。ログインし直してから、もう一度押してください。',
  prompt_too_large: '文章が長すぎます。答案に、ほかの文章が混ざっていないか確かめてください。',
  refused: 'Claude がこの内容への回答を控えました。答案と関係のない文が入っていないか確かめてください。',
  empty_completion: '返事が空でした。もう一度押してください。',
  soudan: '採点はいったん止めました。',
  pass: '合言葉がちがいます。先生から聞いた合言葉を、答案を入れる欄の上の、合言葉の欄に入れ直してください。',
  offline: 'インターネットにつながっていません。つながってから、もう一度押してください。',
  upstream_error: '通信が途中で切れました。もう一度押してください。'
};
if (relay && !window.claude?.use) SAY.usage_limit = '採点に使える今月の分が終わりました。先生に伝えてください。';
const say = e => SAY[e?.reason] || (navigator.onLine === false && e?.code !== 'cancelled' ? SAY.offline : SAY[e?.code]) || SAY.upstream_error;

/* 聞く。input は文、または [{role, content}]。on には、そこまでの全文が届く */
async function ask(input, { images = [], on, signal, mode } = {}) { /* mode 'eigo' は英語の解説。毎回あたらしく聞く */
  await ready;
  if (S.how === 'sample') {
    const o = { signal };
    if (mode === 'eigo') o.cache = false;
    if (on) o.onText = ({ text }) => on(text);
    if (images.length) o.images = images;
    return (await sample(input, o)).text;
  }
  if (S.how === 'relay') return viaRelay(input, images, on, signal, mode);
  throw { code: 'hand' };
}

/* 答えに足りないところがあれば、そこだけをもう一度だけ頼む。have は、前に途中まで届いていた分 */
async function askAll(text, { lack, again, on, signal, have = '' }) {
  const a = have || await ask(text, { on, signal }), miss = lack(a);
  if (!miss.length) return a;
  const sum = t => a + '\n' + (t || '');
  try { return sum(await ask([{ role: 'user', content: text }, { role: 'assistant', content: a }, { role: 'user', content: again(miss) }], { on: on && (t => on(sum(t))), signal })); }
  catch (e) { throw { code: e.code, reason: e.reason, text: sum(e.text) }; }
}

/* 中継サーバー。返事は少しずつ届く文章で、途中でつまずいたら最後に \x1e と {"code"} が付く */
const pass = { get: () => { try { return localStorage.getItem('keio-shoron-pass') || ''; } catch (e) { return pass.v || ''; } }, set: v => { pass.v = v; try { localStorage.setItem('keio-shoron-pass', v); } catch (e) { /* 保存できなくても使える */ } } };
async function viaRelay(input, images, on, signal, mode) {
  const b64 = b => new Promise((ok, ng) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => ng({ code: 'image_rejected' }); r.readAsDataURL(b); });
  let r;
  try {
    r = await fetch(relay, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pass: pass.get(), mode, input, images: await Promise.all(images.map(b64)) }), signal });
  } catch (e) { throw e.code ? e : { code: signal?.aborted ? 'cancelled' : 'upstream_error' }; }
  if (!r.ok) throw { code: (await r.json().catch(() => ({}))).code || 'upstream_error' };
  return nagare(r, on, signal);
}

/* 過去問の解説（中継の隣の api/kakomon）。一覧や保存済みは JSON、作る・質問は少しずつ届く文章で返る */
async function kako(body, { on, signal } = {}) {
  await ready;
  if (S.how !== 'relay') throw { code: 'hand' };
  let r;
  try { r = await fetch(relay.replace(/relay$/, 'kakomon'), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pass: pass.get(), ...body }), signal }); }
  catch (e) { throw { code: signal?.aborted ? 'cancelled' : 'upstream_error' }; }
  if (!r.ok) throw { code: (await r.json().catch(() => ({}))).code || 'upstream_error' };
  return /json/.test(r.headers.get('content-type')) ? r.json() : nagare(r, on, signal);
}

async function nagare(r, on, signal) {
  const rd = r.body.getReader(), dec = new TextDecoder(); let t = '';
  try { for (;;) { const { done, value } = await rd.read(); if (done) break; t += dec.decode(value, { stream: true }); const k = t.indexOf('\x1e'); if (on && t.trim()) on(k < 0 ? t : t.slice(0, k)); } }
  catch (e) { throw { code: signal?.aborted ? 'cancelled' : 'upstream_error', text: t }; }
  const k = t.indexOf('\x1e');
  if (k >= 0) { let c = 'upstream_error'; try { c = JSON.parse(t.slice(k + 1)).code; } catch (e) { /* そのまま */ } throw { code: c, text: t.slice(0, k) }; }
  if (!t.trim()) throw { code: 'empty_completion' };
  if (/^\s*【相談】/.test(t)) throw { code: 'soudan' };
  return t;
}

/* 写真と PDF を、送れる JPEG にそろえる。iPhone の HEIC と PDF は、必要になったときだけ部品を読みこむ */
const lib = {};
const load = (src, g) => lib[src] = lib[src] || new Promise((ok, ng) => { const s = document.createElement('script'); s.src = src; s.onload = () => window[g] ? ok(window[g]) : ng(); s.onerror = () => { delete lib[src]; ng(); }; document.head.append(s); });
const jpeg = (cv, q = .9) => new Promise((ok, ng) => cv.toBlob(b => b ? ok(b) : ng({ code: 'image_rejected' }), 'image/jpeg', q));
function fit(img, w, h, max) {
  const k = Math.min(1, max / Math.max(w, h)), cv = document.createElement('canvas'); cv.width = Math.max(1, Math.round(w * k)); cv.height = Math.max(1, Math.round(h * k));
  const c = cv.getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0, 0, cv.width, cv.height); c.imageSmoothingQuality = 'high'; c.drawImage(img, 0, 0, cv.width, cv.height); return cv;
}
const decode = blob => new Promise((ok, ng) => { const u = URL.createObjectURL(blob), i = new Image(); i.onload = () => { i.naturalWidth ? ok(i) : ng(); setTimeout(() => URL.revokeObjectURL(u), 4000); }; i.onerror = () => { URL.revokeObjectURL(u); ng(); }; i.src = u; });
const isHeic = async f => { const h = new Uint8Array(await f.slice(4, 12).arrayBuffer()); return /^ftyp(hei|hev|mif|msf)/.test(String.fromCharCode(...h)); };
async function photo(blob) {
  let img;
  try { img = await decode(blob); }
  catch (e) {
    if (!await isHeic(blob)) throw { code: 'image_rejected' };
    try { const h = await import('https://unpkg.com/heic-to@1.3.0/dist/csp/heic-to.js'); img = await decode(await h.heicTo({ blob, type: 'image/jpeg', quality: .92 })); }
    catch (e2) {
      try { const h = await load('https://cdnjs.cloudflare.com/ajax/libs/heic2any/0.0.4/heic2any.min.js', 'heic2any'); const r = await h({ blob, toType: 'image/jpeg', quality: .92 }); img = await decode(Array.isArray(r) ? r[0] : r); }
      catch (e3) { throw { code: 'heic' }; }
    }
  }
  const cv = fit(img, img.naturalWidth, img.naturalHeight, 2200);
  return { blob: await jpeg(cv), thumb: fit(cv, cv.width, cv.height, 260).toDataURL('image/jpeg', .7) };
}
async function pdf(file, on) {
  let P;
  try { P = await load('https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js', 'pdfjsLib'); } catch (e) { throw { code: 'pdf' }; }
  P.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  let d; try { d = await P.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false }).promise; } catch (e) { throw { code: 'pdf' }; }
  const out = [];
  for (let n = 1; n <= Math.min(d.numPages, 24); n++) {
    const p = await d.getPage(n), v0 = p.getViewport({ scale: 1 }), v = p.getViewport({ scale: 2200 / Math.max(v0.width, v0.height) }), cv = document.createElement('canvas');
    cv.width = Math.round(v.width); cv.height = Math.round(v.height);
    const c = cv.getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0, 0, cv.width, cv.height);
    await p.render({ canvasContext: c, viewport: v }).promise;
    out.push({ blob: await jpeg(cv), thumb: fit(cv, cv.width, cv.height, 260).toDataURL('image/jpeg', .7) }); on?.(n, d.numPages);
  }
  return out;
}
SAY.heic = 'この HEIC の写真は読みこめませんでした。写真アプリで JPEG にして書き出すか、画面の写真（スクリーンショット）で試してください。';
SAY.pdf = 'この PDF は開けませんでした。ページの写真（スクリーンショット）で試してください。';
/* ファイル → [{blob, thumb}] */
const pages = async (f, on) => /pdf$/i.test(f.type) || /\.pdf$/i.test(f.name || '') ? pdf(f, on) : [await photo(f)];

/* 写真を文字にする。前置きや ``` が付いてきたら外す */
async function copy(blob, { on, signal } = {}) {
  const t = await ask(GRADE.copy(), { images: [blob], on, signal });
  const s = t.replace(/^\s*```[^\n]*\n|\n```\s*$/g, '').replace(/^(?:[ \t]*\n)+/, '').trimEnd();
  return /^[　\s]*なし[。\s]*$/.test(s) ? '' : s;
}

/* 生徒版（中継）だけの、1日の回数の制限。端末ごとに3回。採点・英語の解説と質問・図づくりを合わせて数え、写真の読み取りは数えない。
   日付が変わると戻る。take() は1回分を使い、返った関数に失敗を渡すと、何も届かなかった失敗のときだけ戻す */
const kaisu = (() => {
  const MAX = 3, KEY = 'keio-shoron-kaisu', today = () => new Date().toLocaleDateString('sv'), BACK = /^(pass|upstream_error|rate_limited|usage_limit|prompt_too_large|image_rejected|busy|too_long|not_found|empty_completion)$/;
  let mem;
  const used = () => { try { mem = JSON.parse(localStorage.getItem(KEY)) || mem; } catch (e) { /* 保存できない端末は、開いている間だけ数える */ } return mem?.d === today() ? mem.n : 0; };
  const left = () => S.how === 'relay' ? Math.max(0, MAX - used()) : Infinity;
  const paint = () => { const n = left(); for (const e of document.querySelectorAll('.kaisu')) { e.hidden = n === Infinity; e.textContent = n ? `今日はあと${n}回使えます（1日${MAX}回まで。写真の読み取りは数えません）。` : SAY.daily; } };
  const set = n => { mem = { d: today(), n: Math.max(0, n) }; try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch (e) { /* 同上 */ } paint(); };
  function take() {
    if (S.how !== 'relay') return () => {};
    if (!left()) throw { code: 'daily' };
    const d = today(); set(used() + 1); let done = false;
    return e => { if (!done && e && !e.text && BACK.test(e.code) && d === today()) { done = true; set(used() - 1); } };
  }
  ready.then(paint); document.addEventListener('visibilitychange', paint);
  return { left, take, paint };
})();
SAY.daily = `今日の分（3回）を使い切りました。明日また使えます。`;

SAY.busy = 'ほかの人の画面で作っている所です。少し待ってから、「続きを作る」を押してください。';
SAY.too_long = '解説が長くなりすぎて作れませんでした。先生に伝えてください。';
SAY.not_found = 'その過去問はまだ入っていません。問題の文章を貼るか、写真を選んでください。';

return { S, kaisu, ready, ask, kako, askAll, say, gone: e => GONE.test(e?.code), pages, copy, pass };
})();
