/* 採点の画面。年度と設問を選び、自分の答案（文章・写真・PDF）を入れると、原稿用紙に赤が入り、点と、その答案を生かした解答が返る。画面の行き来と保存もここ */
{
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const { esc, maru } = ZU, EX = [...window.EXAMS].sort((a, b) => b.id - a.id), exam = y => EX.find(x => x.id === y);
const still = matchMedia('(prefers-reduced-motion:reduce)').matches, flat = t => t.replace(/\s/g, '');

/* ── 保存。答案と結果は「年度-設問」ごと、助言は設問ごと（ちがう年度で書いても引きつぐ） ── */
const KEY = 'keio-shoron-2', OLD = 'keio-shoron-saiten';
const S = { y: EX[0].id, k: 1, ans: {}, res: {}, mae: {}, mita: {}, prev: { 1: [], 2: [] } };
/* 課題文も画面で入れていた前の版の保存からは、2026年度の答案と結果だけを引きつぐ */
function old(d) {
  if (typeof d?.kadai !== 'string') return d;
  const t = flat(d.kadai), P = ZU.hon(exam('2026')).P.map(p => flat(p.t).slice(5, 25)), o = { k: d.k, prev: d.prev };
  if (P.filter(p => t.includes(p)).length > P.length * .6) for (const f of ['ans', 'res', 'mae']) { o.y = '2026'; o[f] = {}; for (const k of [1, 2]) if (d[f]?.[k]) o[f]['2026-' + k] = d[f][k]; }
  return o;
}
const take = d => { d = old(d); if (d && typeof d === 'object') for (const k in S) if (d[k] != null && typeof d[k] === typeof S[k]) S[k] = d[k]; if (!exam(S.y)) S.y = EX[0].id; };
try { take(JSON.parse(localStorage.getItem(KEY)) || JSON.parse(localStorage.getItem(OLD))); } catch (e) { /* 保存できない端末でも使える */ }
let later = 0;
const flush = () => { clearTimeout(later); try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* 同上 */ } }, save = () => { clearTimeout(later); later = setTimeout(flush, 300); };
addEventListener('pagehide', flush);

/* いまの年度と設問。id は「2025-1」の形 */
const ID = () => S.y + '-' + S.k, X = () => exam(S.y), Q = (id = ID()) => exam(id.slice(0, 4))['q' + id.slice(-1)];
const ansOf = id => S.ans[id] || '', put = (id, v) => { if (v) S.ans[id] = v; else delete S.ans[id]; save(); };
const toAI = q => q.text.replace(/\{r=([^:]*):([^}]*)\}/g, '$2（$1）'); /* ふりがなは（ ）に入れて渡す */

/* ── 画面に出す ── */
const HINT = { 1: 'ここに自分の要約を打ちこむか、下のボタンで答案の写真を選びます', 2: 'ここに自分の小論文を打ちこむか、下のボタンで答案の写真を選びます' };
const hiraku = on => { $('#kadai').classList.toggle('open', on); const b = $('#hiraku'); b.textContent = on ? '課題文を閉じる' : '全文を開く'; b.setAttribute('aria-expanded', on); };
$('#hiraku').onclick = () => { const on = !$('#kadai').classList.contains('open'); hiraku(on); if (!on) $('#kadai').scrollIntoView({ block: 'start' }); };
function fill() {
  const e = $('#kotae'), v = ansOf(ID()), h = $('#hon');
  $('#toi').innerHTML = ZU.html({ ...ZU.hodoku(Q().text), Q: [] });
  if (h._y !== S.y) {
    const { P, tail } = ZU.hon(X()); h._y = S.y; hiraku(false);
    h.innerHTML = P.map((p, i) => `<p${p.gap ? ' class="gap"' : ''}><b>${i + 1}</b>${ZU.html(p)}</p>`).join('') + tail.map(t => `<p class="tail">${esc(t)}</p>`).join(''); h.scrollTop = 0;
  }
  if (e.value !== v) e.value = v; e.placeholder = HINT[S.k]; e.labels[0].textContent = S.k === 1 ? '自分の要約' : '自分の小論文';
  count(); strips(); prev(); paper(); result(); kijun();
}
function count() {
  const { min, max } = Q(), g = GRADE.genko(ansOf(ID())).n, L = GRADE.length(g, min, max), a = $('#n-kotae');
  a.textContent = !g ? '' : g + '字' + (L.ok ? `（あと${max - g}字書けます）` : `（${L.say}）`); a.classList.toggle('ng', !!g && !L.ok);
  $('#kesu').hidden = !ansOf(ID()).trim(); $('#go').classList.toggle('mae', !!g && !J[ID()]);
}
const say = (f, t, ng, b) => { const e = $('#say-' + f); e.textContent = t || ''; e.classList.toggle('ng', !!ng); if (b) { const x = document.createElement('button'); x.type = 'button'; x.className = 'btn'; x.textContent = b[0]; x.onclick = b[1]; e.append(x); } };
$('#kotae').addEventListener('input', e => { put(ID(), e.target.value); say('kotae', ''); count(); paper(); });
$('#kesu').onclick = () => { const id = ID(), v = ansOf(id); ph[id] = []; put(id, ''); fill(); say('kotae', '消しました。', false, ['元に戻す', () => { put(id, v); if (ID() === id) { fill(); say('kotae', ''); } }]); };

/* ── 答案の写真とPDF ── */
const ph = {}, rd = {}; /* ph 選んだ写真 {blob, thumb}   rd 読み取り中 {ctl, all, n, t0} */
const phs = id => ph[id] = ph[id] || [];
async function add(files) {
  files = [...files]; if (!files.length) return;
  await AI.ready; const id = ID(), P = phs(id), was = P.length, tell = (...a) => { if (ID() === id) say('kotae', ...a); };
  if (AI.S.how === 'hand') return tell('この画面からは写真を読み取れません。「採点する」を押すと出る手順で、自分の AI に写真も一緒に送ってください。', true);
  if (!AI.S.img) return tell(AI.say({ code: 'images_unavailable' }), true);
  tell('写真を開いています…');
  try { for (const x of files) P.push(...await AI.pages(x, (n, N) => N > 1 && tell(`PDF を開いています（${n}／${N}ページ）…`))); tell(''); }
  catch (e) { tell(AI.say(e), true); }
  if (P.length === 1 && !was && !ansOf(id).trim()) return readAll(id, 'set');
  if (ID() === id) strips();
}
function strips() {
  const id = ID(), P = phs(id), e = $('#strip-kotae');
  e.hidden = !P.length || !!rd[id];
  if (!e.hidden) e.innerHTML = `<p>${P.length > 1 ? '読む順に並べてください（右のページが先です）。' : 'この写真をどうしますか。'}</p><ol>${P.map((p, i) => `<li><img src="${p.thumb}" alt="${i + 1}枚めの写真"><b>${i + 1}</b><button type="button" data-m="${i},-1" aria-label="${i + 1}枚めを前へ"${i ? '' : ' disabled'}>←</button><button type="button" data-m="${i},0" aria-label="${i + 1}枚めを外す">×</button><button type="button" data-m="${i},1" aria-label="${i + 1}枚めを後ろへ"${i < P.length - 1 ? '' : ' disabled'}>→</button></li>`).join('')}</ol><div class="acts">${ansOf(id).trim() ? '<button type="button" class="btn key" data-r="set">今の文章と入れ替える</button><button type="button" class="btn" data-r="add">続きに足す</button>' : '<button type="button" class="btn key" data-r="set">この順で読み取る</button>'}</div>`;
}
const joinText = (a, b) => !a ? b : !b ? a : a + (/^[　 ]/.test(b) || (/[。」』）]$/.test(a) && /^[「『（(【]/.test(b)) ? '\n' : '') + b;
async function readAll(id, how) {
  const P = phs(id); if (!P.length || rd[id]) return true;
  const R = rd[id] = { ctl: new AbortController(), all: P.length, n: 0, t0: Date.now(), txt: [] }, was = ansOf(id), vis = () => ID() === id, one = P.length === 1 && how === 'set', ta = $('#kotae');
  strips();
  const show = () => { if (vis()) say('kotae', `写真を文字にしています${R.all > 1 ? `（${R.all}枚のうち${R.n}枚ができました）` : ''}　${Math.round((Date.now() - R.t0) / 1000)}秒`, false, ['中止', () => R.ctl.abort()]); };
  show(); const tm = setInterval(show, 1000); if (vis()) ta.readOnly = true;
  let bad = null, i = 0;
  const work = async () => { while (i < P.length && !bad) { const j = i++; try { R.txt[j] = await AI.copy(P[j].blob, { signal: R.ctl.signal, on: one ? t => { if (vis() && ta.readOnly) { ta.value = t; ta.scrollTop = ta.scrollHeight; } } : null }); R.n++; show(); } catch (e) { bad = bad || e; R.ctl.abort(); } } };
  await Promise.all([work(), work()]);
  clearInterval(tm); delete rd[id]; ta.readOnly = false;
  if (bad?.code === 'pass') aikotoba(true);
  if (bad) { if (vis()) { ta.value = ansOf(id); strips(); say('kotae', bad.code === 'cancelled' ? '中止しました。' : AI.say(bad), bad.code !== 'cancelled'); } count(); return false; }
  const t = R.txt.reduce(joinText, ''); P.length = 0;
  if (!t.trim()) { if (vis()) { ta.value = ansOf(id); say('kotae', '答案の文字が見つかりませんでした。原稿用紙の全体が、明るくまっすぐ写っている写真で試してください。', true); strips(); } return false; }
  put(id, how === 'add' ? joinText(was.trimEnd(), t) : t); fill();
  const un = (ansOf(id).match(/□/g) || []).length;
  if (vis()) say('kotae', '読み取りました。写真と見比べて、ちがう字があれば直してください。' + (un ? `読めなかった字が${un}つあります（□のところ）。` : ''), un > 0);
  return true;
}
{
  $('#file-kotae').addEventListener('change', e => { add(e.target.files); e.target.value = ''; });
  const box = $('#kotae-box'), hasFile = e => [...(e.dataTransfer?.types || [])].includes('Files');
  box.addEventListener('dragover', e => { if (hasFile(e)) { e.preventDefault(); box.classList.add('drop'); } });
  box.addEventListener('dragleave', e => { if (!box.contains(e.relatedTarget)) box.classList.remove('drop'); });
  box.addEventListener('drop', e => { if (hasFile(e)) { e.preventDefault(); box.classList.remove('drop'); add(e.dataTransfer.files); } });
  $('#kotae').addEventListener('paste', e => { const F = [...(e.clipboardData?.files || [])].filter(x => /^image|pdf$/.test(x.type)); if (F.length && !e.clipboardData.getData('text/plain')) { e.preventDefault(); add(F); } });
  $('#strip-kotae').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; const id = ID(), P = phs(id);
    if (b.dataset.r) return readAll(id, b.dataset.r);
    const [i, d] = b.dataset.m.split(',').map(Number); if (!d) P.splice(i, 1); else [P[i], P[i + d]] = [P[i + d], P[i]]; strips();
  });
}

/* ── 原稿用紙 ── */
/* 赤を入れるところ。誤字脱字も、原稿用紙の上では同じように番号を付ける */
const marksOf = (ans, items) => [...items.filter(x => x.type === 'mark'), ...GRADE.errors(ans, items).map(e => ({ q: e.q, fix: e.ok, k: '誤字脱字', kind: e.k, cut: e.cut }))].map(x => ({ ...x, at: GRADE.find(ans, x.q) })).sort((a, b) => (a.at ? a.at[0] : 1e9) - (b.at ? b.at[0] : 1e9));
function paper(live) {
  const id = ID(), r = J[id] || S.res[id], ans = r ? r.ans : ansOf(id), G = GRADE.genko(ans), { min, max } = Q();
  const rows = Math.max(Math.ceil(G.n / 20), Math.ceil(max / 20)), M = r ? marksOf(ans, r.items) : [], cls = [], tag = {};
  M.forEach((m, j) => {
    if (!m.at) return; let first = true, d = 0;
    G.cells.forEach((c, i) => { if (c && c.i.some(p => p >= m.at[0] && p < m.at[1])) { cls[i] = (cls[i] || []).concat(m.good ? 'yoi' : 'aka'); (tag[i] = tag[i] || { m: [], b: [] }).m.push(j); tag[i].d = d++; if (first) { tag[i].b.push(j); first = false; } } });
  });
  let h = '';
  for (let i = 0; i < rows * 20; i++) {
    const c = G.cells[i], T = tag[i]; let t = '', w = cls[i] ? [...new Set(cls[i])].slice(0, 1) : [];
    if (c) { const two = /^[0-9A-Za-z]{2}$/.test(c.t), a = two ? c.t : c.t[0], b = two ? '' : c.t.slice(1); if (/^[!-~]{1,2}$/.test(a)) w.push('pr'); if (b && /[、。」』）]/.test(a)) w.push('ku'); if (a === '□') w.push('un'); if (i >= max) w.push('out'); t = esc(a) + (b ? `<s>${esc(b)}</s>` : ''); }
    if (T) { if (live !== 'kept') w.push('kaku'); t += T.b.map(j => `<b class="${M[j].good ? 'ok' : ''}" data-j="${j}">${j + 1}</b>`).join(''); }
    h += `<i${w.length ? ` class="${w.join(' ')}"` : ''}${T ? ` data-m="${T.m.join(' ')}" style="--d:${T.d}"` : ''}>${t}</i>`;
  }
  const at = l => `--l:${l}`, end = { [Math.ceil(min / 20)]: min + '字', [Math.ceil(max / 20)]: max + '字' };
  for (let l = 5; l <= rows; l += 5) if (!end[l] && !end[l - 1] && !end[l + 1]) h += `<u style="${at(l)}">${l * 20}</u>`;
  for (const l in end) h += `<hr style="${at(l)}"><u class="end" style="${at(l)}">${end[l]}</u>`;
  $('#sheet').innerHTML = h; $('#sheet').style.setProperty('--n', rows);
  const g = $('#genko'); if (!g._set || !r) { g.scrollLeft = g.scrollWidth; g._set = true; }
  g.setAttribute('aria-label', `原稿用紙に写した答案。${G.n}字`);
}
new ResizeObserver(() => { const g = $('#genko'); if (g.clientWidth !== g._w) { g._w = g.clientWidth; g.scrollLeft = g.scrollWidth; } }).observe($('#genko'));

/* ── 採点 ── */
const J = {}; /* 採点中のもの */
const ref = (s, r) => esc(s).replace(/[①-⑳㉑-㉟㊱-㊿]/g, c => `<a href="#${r.to}${ZU.MARU.indexOf(c) + 1}">${c}</a>`);
const toOf = x => x.blocks ? 'p' : 'z'; /* 段落の番号の行き先。2026年度は解説、ほかの年度は読解の図 */
const fresh = (id, x) => ({ id, k: +id.slice(-1), ans: ansOf(id), items: [], raw: '', min: Q(id).min, max: Q(id).max, n: GRADE.genko(ansOf(id)).n, to: toOf(exam(id.slice(0, 4))), prev: S.prev[id.slice(-1)], P: Q(id).points || null, was: S.mae[id]?.total ?? null, ...x });
const input = (id, r) => { const x = exam(id.slice(0, 4)), q = Q(id); return { q: toAI(q), ans: r.ans, n: r.n, min: q.min, max: q.max, prev: r.prev, points: q.points, kadai: x._no = x._no || ZU.numbered(ZU.hon(x).P), ref: GRADE.guide(x, +id.slice(-1)) }; };
async function run(more, chigau) {
  const id = ID(), k = S.k; if (J[id]) return;
  say('go', ''); $('#soudan').hidden = true; await AI.ready;
  if (!aikotoba()) { const p = AI.pass.get(); const t = p ? '説明を読んで、確認のしるしを付けてください。' : '合言葉が必要です。先生から聞いた合言葉を入れてください。'; say('go', t, true); say('ai', t, true); $(p ? '#yonda' : '#aikotoba input').focus(); return; }
  if (rd[id]) while (rd[id]) await new Promise(r => setTimeout(r, 300)); else if (phs(id).length && !await readAll(id, 'set')) return;
  if (ID() !== id) return;
  if (AI.S.how === 'hand') return hand();
  const n = GRADE.genko(ansOf(id)).n;
  if (n < 40) { say('kotae', n ? '答案が短すぎて採点できません。書けたところまでを全部入れてください。' : '答案を入れてください。文章でも写真でも採点できます。', true); $('#kotae').focus(); return; }
  const tsuzuki = more && more.ans === ansOf(id); let back = () => {};
  if (!tsuzuki && !chigau) { try { back = AI.kaisu.take(); } catch (e) { return say('go', AI.say(e), true); } } /* 続きと、相談のあとの再開は数え直さない */
  const r = J[id] = fresh(id, { ctl: new AbortController(), t0: Date.now() });
  if (tsuzuki) r.raw = more.raw;
  result(); paper(); count(); top_();
  const tm = setInterval(() => { if (ID() === id) $$('#ret .secs').forEach(e => e.textContent = Math.round((Date.now() - r.t0) / 1000) + '秒'); }, 500);
  try {
    let due = 0; const on = t => { r.raw = t; if (!due) due = requestAnimationFrame(() => { due = 0; if (J[id] === r) { const n = r.items.length; r.items = GRADE.tie(GRADE.read(r.raw), r.P); if (r.items.length !== n && ID() === id) { result(); if (r.items.some(x => /^(mark|err)$/.test(x.type))) paper('live'); } } }); };
    const raw = await AI.askAll(GRADE.prompt(k, input(id, r)) + (chigau ? CHIGAU : ''), { lack: t => GRADE.lack(k, GRADE.read(t), r.P), again: GRADE.again, on, signal: r.ctl.signal, have: r.raw });
    done(r, raw); ikasu(id);
  } catch (e) {
    back(e); r.raw = e.text || r.raw; delete J[id]; if (e.code === 'pass') aikotoba(true);
    const part = GRADE.read(r.raw).length > 2 && e.code !== 'refused' ? { ans: r.ans, raw: r.raw } : null;
    if (e.code === 'soudan') { if (ID() === id) { result(); paper(); soudan(); } return; }
    if (ID() === id) { result(); paper(); if (AI.gone(e)) { hand(); say('go', AI.say(e), true); } else say('go', e.code === 'cancelled' ? '中止しました。' : AI.say(e), e.code !== 'cancelled', part ? ['続きから採点する', () => run(part)] : null); }
  } finally { clearInterval(tm); count(); }
}
function done(r, raw) {
  const { id, k } = r, items = GRADE.tie(GRADE.read(raw), r.P), len = GRADE.length(r.n, r.min, r.max), s = GRADE.score(k, items, len, r.ans, true), g = GRADE.bun(items, k);
  delete J[id];
  if (s.total == null) throw { code: 'empty_completion', text: raw };
  if (k === 1) items.sort((a, b) => a.type === 'point' && b.type === 'point' ? (+a.no || 0) - (+b.no || 0) : 0);
  S.res[id] = { ans: r.ans, items: items.filter(x => !/^(jiku|bun)$/.test(x.type)), min: r.min, max: r.max, n: r.n, s, len, to: r.to, was: r.was, at: Date.now(), kai: g.bun.length > 2 ? g : null }; delete S.mae[id]; delete NG[id];
  S.prev[k] = items.filter(x => x.type === 'next' && x.t).map(x => String(x.t)).slice(0, 3); S.mita[id.slice(0, 4)] = 1; save();
  if (ID() === id && !$('#saiten').hidden) { result(true); paper(); prev(); kijun(); top_(); }
}
const top_ = () => { const y = $('#kami').getBoundingClientRect().top; if (y < 0 || y > innerHeight * .5) scrollTo({ top: scrollY + y - 14, behavior: still ? 'auto' : 'smooth' }); };
$('#go').onclick = () => run();
/* 答案を打ち込もうとしたときに、合言葉がまだなら知らせる */
for (const t of ['focus', 'click', 'input']) $('#kotae').addEventListener(t, () => { if (!aikotoba()) say('ai', AI.pass.get() ? '採点には、確認のしるしが必要です。' : '合言葉が必要です。先生から聞いた合言葉を、上の欄に入れてください。', true); });

/* 中継サーバーを使うときの合言葉。一度入れれば、この端末に残る */
function aikotoba(open) {
  let f = $('#aikotoba'); if (AI.S.how !== 'relay') return true;
  const ok = () => !!AI.pass.get() && yonda();
  if (!f) { f = document.createElement('form'); f.id = 'aikotoba'; f.innerHTML = '<label>合言葉<input autocomplete="off" autocapitalize="off" spellcheck="false"></label><label class="yn"><input type="checkbox" id="yonda"><span><a href="#hogosha">はじめて使う人と保護者の方へ</a>を読みました。18歳未満なので保護者にも見せて、使う許可をもらいました（18歳以上の人は、読んだだけでかまいません）。</span></label><p class="say" id="say-ai" role="status"></p>'; $('#yonda', f).onchange = e => { try { localStorage.setItem('keio-shoron-yonda', e.target.checked ? '1' : ''); } catch (x) { /* 保存できなくても使える */ } aikotoba.v = e.target.checked; }; $('a', f).onclick = e => { e.preventDefault(); const d = $('#hogosha'); d.open = true; d.scrollIntoView({ behavior: still ? 'auto' : 'smooth' }); }; f.onsubmit = e => { e.preventDefault(); if (now !== 'eigo') run(); }; $('input', f).oninput = e => AI.pass.set(e.target.value.trim()); f.hidden = ok(); f.addEventListener('input', () => ok() && say('ai', '')); f.addEventListener('change', () => ok() && say('ai', '')); }
  const box = $(now === 'eigo' ? '#eg-kagi' : '#kotae-box'); if (f.parentNode !== box) box.prepend(f); /* いま見ている画面に置く */
  if (open || !ok()) { f.hidden = false; $('input', f).value = AI.pass.get(); $('#yonda', f).checked = yonda(); }
  return ok();
}
window.KAGI = aikotoba;
const yonda = () => { try { return !!localStorage.getItem('keio-shoron-yonda'); } catch (e) { return !!aikotoba.v; } };
/* 答案に、本人の危ない状況が書かれているように読めたとき。採点を止めて、相談できる所を出す */
const CHIGAU = '\n\n（この答案を書いた人は、画面の確認に「自分のいまのことではない」と答えた。ふつうに採点する。）';
function soudan() {
  const e = $('#soudan'); e.hidden = false;
  e.innerHTML = `<h2>採点はいったん止めました</h2><p>答案に、つらいことや危ないことが書かれているように読めました。もし自分のことなら、点数より、あなたのほうが大切です。ひとりで抱えずに、信頼できる大人か、下の窓口に話してください。</p>${$('#mado').outerHTML.replace(' id="mado"', '')}<p>いま危険がせまっているときは、110番か119番へ。</p><button class="btn" type="button">自分のことではないので、採点を続ける</button>`;
  $('button', e).onclick = () => { e.hidden = true; run(null, true); }; e.focus();
}

/* ── あなたの答案を生かした解答。採点のたびに、答案と採点の結果を渡して書いてもらう。字数は画面が数え、外れていたら二回まで書き直しを頼む ── */
const KJ = {}, NG = {}; /* KJ 書いている途中のもの   NG 書けなかったわけ */
async function ikasu(id) {
  const r = S.res[id], k = +id.slice(-1); if (!r || r.kai || KJ[id] || AI.S.how === 'hand') return;
  const x = input(id, r), p = GRADE.ikasu(k, x, r.items, r.s), off = g => Math.max(x.min - g.n, g.n - x.max, 0), j = KJ[id] = { ctl: new AbortController(), g: null, step: 'あなたの答案をもとに書いています' };
  let q = p, best = null; delete NG[id]; kai(id);
  try {
    for (let n = 0; n < 3 && !(best && !off(best)); n++) {
      let due = 0, t = ''; const on = v => { t = v; if (!due && !best) due = requestAnimationFrame(() => { due = 0; if (KJ[id] === j && !best) { j.g = GRADE.bun(GRADE.read(t), k); kai(id); } }); };
      const raw = await AI.ask(q, { on, signal: j.ctl.signal }), g = GRADE.bun(GRADE.read(raw), k);
      if (g.bun.length < 3) continue;
      if (!best || off(g) < off(best)) best = g;
      if (off(best)) { q = GRADE.naoshi(p, raw, g, x); j.g = best; j.step = `字数を合わせています（いま${g.n}字）`; kai(id); }
    }
    if (!best) throw { code: 'empty_completion' };
  } catch (e) { if (!best && e.code !== 'cancelled') NG[id] = AI.say(e); }
  delete KJ[id];
  if (S.res[id] === r) { if (best) { r.kai = best; save(); } kai(id); }
}
function kai(id = ID()) {
  const e = $('#ikasu'), r = S.res[id], j = KJ[id]; if (!e || !r || id !== ID()) return;
  const g = j?.g?.bun.length ? j.g : r.kai, h2 = n => `<h2>あなたの答案を生かした解答${n ? `<small>${n}</small>` : ''}</h2>`; e.hidden = false;
  if (!g) {
    if (!j && AI.S.how === 'hand') { e.hidden = true; return; }
    e.innerHTML = h2() + (j ? `<div class="wait"><i class="kei"><s></s><s></s></i><b>${j.step}</b><p>点を失ったところだけを直し、あなたの考えと言葉を残します。</p></div>` : `${NG[id] ? `<p class="say ng">${esc(NG[id])}</p>` : ''}<div class="acts"><button class="btn key" type="button" data-kai>${NG[id] ? 'もう一度作る' : '解答を作る'}</button></div>`); return;
  }
  const out = g.n > r.max ? `。${r.max}字を${g.n - r.max}字超えています` : g.n < r.min ? `。${r.min}字に${r.min - g.n}字足りません` : '';
  const bun = b => {
    const R = GRADE.onaji(r.ans, b.t), n = R.reduce((s, [a, z]) => s + z - a, 0) / b.t.length, k = n > .92 && (R.length === 1 || b.k === '残した') ? '残した' : b.k === '足した' && n < .4 ? '足した' : '直した'; let o = '', i = 0; /* 残したかどうかは、AI の申告ではなく、答案と見比べて決める */
    for (const [a, z] of R) { o += esc(b.t.slice(i, a)) + `<u>${esc(b.t.slice(a, z))}</u>`; i = z; }
    return `<div${b.dan ? ' class="dan"' : ''}><div class="j">${b.dan ? '　' : ''}${o}${esc(b.t.slice(i))}</div><div class="cm"><b class="k${'残直足'.indexOf(k[0])}">${k}</b>${ref(b.c, r)}</div></div>`;
  };
  e.innerHTML = `${h2(j ? '' : g.n + '字' + out)}${g.jiku ? `<p class="jiku">${ref(g.jiku, r)}</p>` : ''}${j ? `<p class="say"><i class="kei"><s></s><s></s></i>${j.step}</p>` : ''}<div class="ans">${g.bun.map(bun).join('')}</div>${j ? '' : `<p class="note"><u>下線</u>は、あなたの答案にある言葉です。書き方の一例なので、写すのではなく、自分の文と見比べて使ってください。</p>`}`;
}

/* ── 結果 ── */
const aka = (m, j, r) => `<li data-j="${j}"${m.good ? ' class="ok"' : ''}><button type="button" aria-label="${j + 1}番の場所を原稿用紙で見る">${j + 1}</button><p class="hd">${m.good ? 'よいところ' : m.kind ? '誤字脱字' : '直すところ'}　${esc(m.kind ? `${m.kind}　−${m.cut}点` : m.k)}</p>${m.kind ? `<p class="ji"><s>${esc(m.q)}</s><b>${esc(m.fix)}</b></p>` : `<q>${esc(String(m.q || '').replace(/^[「『]|[」』]$/g, ''))}</q><p>${ref(m.c, r)}</p>${!m.good && m.fix ? `<p class="naosu"><span>→</span>${esc(m.fix)}</p>` : ''}`}</li>`;
const H3 = ['×', '△', '○'], hantei = (g, w) => `<span class="hantei" role="img" aria-label="${w[g]}">${H3[g]}</span>`, lv = v => Math.min(2, Math.max(0, Math.round(+v || 0))), pt = v => Math.round(v * 10) / 10;
function result(isNew) {
  queueMicrotask(zuAns); queueMicrotask(yomiZu);
  const id = ID(), k = S.k, j = J[id], r = j || S.res[id], A = $('#ret'), B = $('#ret2'), K = $('#kekka'), m = S.mae[id];
  $('#kami').classList.toggle('kaeshi', !!r); $('#kami').classList.toggle('new', !!(isNew || j));
  $$('#kami>.in').forEach(e => e.hidden = !!r); A.hidden = B.hidden = !r; K.hidden = !r || !!j;
  $('#mae').hidden = !!r || !m;
  if (!r) { if (m) $('#mae').innerHTML = `<h3>前回の赤ペン（${m.total}点）</h3><ul class="akas">${m.marks.map((x, i) => aka(x, i, m)).join('')}</ul>`; A.innerHTML = B.innerHTML = K.innerHTML = ''; return; }
  const M = marksOf(r.ans, r.items), get = t => r.items.filter(x => x.type === t), list = M.map((m, i) => aka(m, i, r)).join('');
  if (j) {
    const step = get('check').length ? '採点表に沿って点を付けています' : get('mark').length ? '赤を入れています' : get('err').length ? '誤字脱字を確かめました。赤を入れています' : get('point').length ? '要点を確かめています' : '答案を読んでいます';
    if (!$('.wait', A)) A.innerHTML = `<div class="wait"><i class="kei"><s></s><s></s></i><b></b><p><span class="secs">0秒</span>　ふつう1分ほどで終わります。</p><button class="btn" type="button">中止</button></div>`;
    $('.wait b', A).textContent = step; $('.wait button', A).onclick = () => r.ctl.abort();
    const n = B.querySelectorAll('li').length; if (M.length !== n) B.innerHTML = `<ul class="akas">${list}</ul>`; return;
  }
  const s = r.s, v = get('verdict')[0], diff = r.was != null ? `前回は${r.was}点。` : '';
  A.innerHTML = `<div class="ten"><b>${s.total}</b><span>点</span><svg viewBox="0 0 250 20" preserveAspectRatio="none" aria-hidden="true"><path d="M4 7C70 2 170 3 246 6"/><path d="M12 16C80 11 180 12 238 14"/></svg></div>
<p class="memo">${r.n}字${r.len.say ? `。${r.len.say}` : ''}${s.cut ? `ので<em>${s.cut}点引きました</em>` : ''}。${s.cap ? `<em>設問の要求にほとんど応えていないので、${GRADE.CAP}点を上限にしました。</em>` : ''}${diff}</p>
${v ? `<p class="sohyo">${ref(v.t, r)}</p>` : ''}`;
  B.innerHTML = `<ul class="akas">${list}</ul><div class="acts"><button class="btn key" type="button" data-do="fix">答案を直して、もう一度採点する</button><button class="btn" type="button" data-do="copy">結果をコピー</button><button class="btn thin" type="button" data-do="del">この結果を消す</button></div><p class="say" role="status"></p>`;
  const P = get('point'), pv = get('prev'), loss = s.rows.map(x => x.full - x.got), worst = Math.max(...loss);
  const src = p => p.src ? `<p class="moto"><q>${esc(p.src)}</q>${(p.p || []).map(n => `<a href="#${r.to}${n}">${maru(n)}</a>`).join('')}</p>` : '';
  const youten = `<ul class="yoten">${P.map(p => { const g = lv(p.got); return `<li>${hantei(g, ['書かれていない', '足りない', '書けている'])}<div><b>${esc(p.t)}</b>${p.c && g < 2 ? `<p>${ref(p.c, r)}</p>` : ''}${g < 2 ? src(p) : ''}</div></li>`; }).join('')}</ul>`;
  const gun = (x, i) => `<div class="gun${loss[i] === worst && worst > 0 ? ' worst' : ''}"><div class="gh"><h3>${x.k}</h3><span>${x.got}<small>／${x.full}</small></span><i style="--p:${x.got / x.full * 100}"></i></div>${x.errs
    ? (x.errs.length ? `<ul class="koumoku">${x.errs.map(e => `<li><span class="ji"><s>${esc(e.q)}</s><b>${esc(e.ok)}</b><small>${esc(e.k)}</small></span><span class="pt">−${e.cut}</span></li>`).join('')}</ul>` : '<p class="nashi">誤字脱字は見つかりませんでした。</p>')
    : `<ul class="koumoku">${x.items.map(t => `<li>${hantei(lv(t.lv), ['できていない', '半分できている', 'できている'])}<div><b>${esc(t.t)}</b><p>${ref(t.c, r)}</p></div><span class="pt">${pt(t.got)}<small>／${t.pt}</small></span>${t.id === 'A1' && k === 1 ? youten : ''}</li>`).join('')}</ul>`}</div>`;
  const G = s.rows.map(gun), mamo = pv.length ? `<div class="gun"><div class="gh"><h3>前回の助言は守れたか</h3></div><ul class="koumoku">${pv.map(p => `<li>${hantei(lv(p.ok), ['まだ', '途中まで', '守れた'])}<div><b>${esc(p.t)}</b><p>${ref(p.c, r)}</p></div></li>`).join('')}</ul></div>` : '';
  K.innerHTML = `<section class="ikasu w" id="ikasu" aria-live="off"></section>
<section class="tsugi"><div class="w"><h2>次に書くとき</h2><ol>${get('next').slice(0, 3).map(n => `<li><b>${esc(n.t)}</b><p>${ref(n.how, r)}</p></li>`).join('')}</ol></div></section>
<section class="hyo w"><h2>採点表</h2><div class="cols"><div>${k === 1 ? G[0] : G[0] + G[1]}</div><div>${(k === 1 ? G.slice(1) : G.slice(2)).join('')}${mamo}</div></div></section>`;
  kai(id);
}
/* 採点の基準。上は grade.js の CRIT から、下の年度ごとの要点と出典は exam-20XX.js から作る */
const ITO = 'https://www.keio.ac.jp/files/77c4812d16aeeac5c9cb10026daa21e302af7e049d1aaeee112472dccdcad028';
function kijun() {
  const C = GRADE.CRIT[S.k], E = GRADE.ERR, by = {}; Object.keys(E).forEach(e => (by[E[e]] = by[E[e]] || []).push(e));
  const D = $('#kijun'), was = !!S.res[ID()]; if (D._was !== was) { D._was = was; D.open = !was; } /* 結果が出ているときは畳んでおく */
  const x = X(), q = Q(), to = { to: toOf(x) }, li = T => `<ul class="steps">${T.map(t => `<li><b>${esc(t[0])}</b>${ref(t[1], to)}</li>`).join('')}</ul>`, a = p => p.map(n => ref(maru(n), to)).join(''), H = (t, b) => b ? `<div><h4>${t}</h4>${b}</div>` : '';
  const R = x.refs.filter(r => r.k === S.k), naka = S.k === 1
    ? H('要約に入れる要点', `<ul class="omomi">${q.points.map(p => `<li><i class="w${p.w}" role="img" aria-label="重さ${p.w}"></i><b>${esc(p.t)}</b><p><q>${esc(p.src)}</q>${a(p.p)}</p></li>`).join('')}</ul>`) + H('失点しやすいところ', li(q.traps))
    : `<div>${H('求められていること', `<p>${ref(q.ask, to)}</p>`)}${H('失点しやすいところ', li(q.traps))}</div>` + H('課題文から使える考え', `<ul class="steps">${q.use.map(u => `<li>${esc(u.t)}<span class="dan">${a(u.p)}</span></li>`).join('')}</ul>`);
  D.innerHTML = `<summary><h2>採点の基準</h2></summary><div class="hai" aria-hidden="true">${C.map(c => `<span style="flex-grow:${c.full}"><b>${c.full}</b>${c.k}</span>`).join('')}</div>
<p class="ito">慶應義塾大学は、2026年度の<a href="${ITO}" target="_blank" rel="noopener">出題意図</a>で、${S.k === 1 ? '設問Iは「既定の字数内で過不足なく技術（アート）についての著者の考えを要約してまとめる読解力と表現力」を問うとしています。' : '設問IIは着想力・展開力・構想力・表現力を問い、「自説を展開できているかどうかがポイントとなる」としています。'}この基準は、それに沿って作ったものです。</p>
${C.map(c => `<div class="kj"><h3>${c.k}<small>${c.full}点　${c.d}</small></h3>${c.items ? `<ul>${c.items.map(i => `<li><b>${i.t}<small>${i.pt}点${i.by ? '。要点の重さで分ける' : ''}</small></b><p><i>○</i>${i.o}</p><p><i>△</i>${i.h}</p><p><i>×</i>${i.x}</p></li>`).join('')}</ul>` : `<p>${Object.keys(by).sort((a, b) => b - a).map(n => `${by[n].join('・')}は、一つにつき${n}点を引きます。`).join('')}同じ誤りは一回だけ数えます。</p>`}</div>`).join('')}
<p class="note">○は満点、△は半分、×は0点です。字数が指定から外れたら、足りない（はみ出した）割合だけ合計から引きます（最低5点）。「設問の要求」が三分の一に届かない答案は、合計${GRADE.CAP}点を上限にします。</p>
<details class="nendo"><summary><h3>${x.year} 設問<span class="rn">${S.k === 1 ? 'I' : 'II'}</span>の${S.k === 1 ? '要点' : '見るところ'}と、もとにした解答例</h3><small>答案を書いてから開いてください</small></summary>
<div class="naka2">${naka}</div>${R.length ? `<h4>もとにした解答例と解説</h4><ul class="moto2">${R.map(r => `<li><q>${esc(r.q)}</q><a href="${esc(r.u)}" target="_blank" rel="noopener">${esc(r.n)}</a><p>${ref(r.m, to)}</p></li>`).join('')}</ul>` : ''}${x.memo && S.k === 1 ? `<p class="note">${esc(x.memo)}</p>` : ''}</details>`;
}
const words = (id, r) => `${exam(id.slice(0, 4)).year} ${id.slice(-1) === '1' ? '設問I 要約' : '設問II 意見論述'}　${r.s.total}点／100点（${r.n}字）\n\n【総評】${r.items.find(x => x.type === 'verdict')?.t || ''}\n\n【採点表】\n${r.s.rows.map(x => `${x.k} ${x.got}／${x.full}\n${x.errs ? x.errs.map(e => `  −${e.cut} 「${e.q}」→「${e.ok}」（${e.k}）`).join('\n') || '  誤りなし' : x.items.map(t => `  ${H3[lv(t.lv)]} ${t.t}（${pt(t.got)}／${t.pt}）${t.c}`).join('\n')}`).join('\n')}\n\n【赤ペン】\n${marksOf(r.ans, r.items).map((m, i) => `${i + 1}. ${m.good ? 'よい' : '直す'}「${m.q}」${m.c || m.kind}${m.fix && !m.good ? `\n   → ${m.fix}` : ''}`).join('\n')}\n\n【次に書くとき】\n${r.items.filter(x => x.type === 'next').map((n, i) => `${i + 1}. ${n.t}：${n.how}`).join('\n')}\n\n${r.kai ? `【あなたの答案を生かした解答】（${r.kai.n}字）\n${r.kai.text}\n\n` : ''}【答案】\n${r.ans}`;
$('#ret2').addEventListener('click', e => {
  const b = e.target.closest('[data-do]'), id = ID(), r = S.res[id]; if (!b || !r) return;
  if (b.dataset.do === 'copy') { const m = $('#ret2 .say'); navigator.clipboard.writeText(words(id, r)).then(() => m.textContent = 'コピーしました。', () => m.textContent = 'コピーできませんでした。'); return; }
  if (b.dataset.do === 'fix') { S.mae[id] = { total: r.s.total, marks: marksOf(r.ans, r.items).filter(m => !m.good).map(({ q, k, c, fix, kind, cut }) => ({ q, k, c, fix, kind, cut })), to: r.to }; if (!ansOf(id).trim()) put(id, r.ans); }
  else { delete S.mae[id]; S.prev[S.k] = []; }
  KJ[id]?.ctl.abort(); delete S.res[id]; save(); fill(); top_(); if (b.dataset.do === 'fix') $('#kotae').focus({ preventScroll: true });
});
$('#kekka').addEventListener('click', e => { if (e.target.closest('[data-kai]')) ikasu(ID()); });
/* 赤ペンの一つを選ぶと、原稿用紙のその場所が光る。逆も */
function pick(j, from) {
  $$('.akas li').forEach(l => l.classList.toggle('hi', l.dataset.j === j)); $$('#sheet i').forEach(i => i.classList.toggle('hi', j != null && (i.dataset.m || '').split(' ').includes(j)));
  if (j == null) return; const c = $('#sheet i.hi'), l = $(`#ret2 li[data-j="${j}"]`), g = $('#genko');
  if (from !== 'sheet' && c) { const a = c.getBoundingClientRect(), b = g.getBoundingClientRect(); if (a.left < b.left + 40 || a.right > b.right - 40) g.scrollBy({ left: a.left - b.left - b.width / 2, behavior: still ? 'auto' : 'smooth' }); if (innerWidth <= 1000 && (b.bottom < 80 || b.top > innerHeight - 80)) g.scrollIntoView({ block: 'center', behavior: still ? 'auto' : 'smooth' }); }
  if (from === 'sheet' && l) l.scrollIntoView({ block: 'nearest', behavior: still ? 'auto' : 'smooth' });
}
$('#ret2').addEventListener('click', e => { const l = e.target.closest('li[data-j]'); if (l && !e.target.closest('a')) pick(l.classList.contains('hi') && !e.target.closest('button') ? null : l.dataset.j); });
$('#sheet').addEventListener('click', e => { const i = e.target.closest('i[data-m]'); if (!i && !S.res[ID()] && !J[ID()]) $('#kotae').focus(); if (i) pick(e.target.closest('b')?.dataset.j ?? i.dataset.m.split(' ')[0], 'sheet'); });

/* 前回の助言。次の採点で、守れたかも見る */
function prev() {
  const P = S.prev[S.k], e = $('#prev'); e.hidden = !P.length;
  e.innerHTML = `<b>前回の助言。今回は守れたかも見ます。</b><ul>${P.map(t => `<li>${esc(t)}</li>`).join('')}</ul><button class="btn thin" type="button">外す</button>`;
  $('button', e).onclick = () => { S.prev[S.k] = []; save(); prev(); };
}

/* ── この画面から AI を使えないとき。指示文を写して自分の AI に渡し、返事を貼ってもらう ── */
function hand() {
  const id = ID(), k = S.k, h = $('#hand'); $('#auto').hidden = true; h.hidden = false;
  h.innerHTML = `<p class="say">この画面からは AI に直接頼めません。自分の AI（Claude など）を使うと、同じ採点ができます。Claude を使えるのは18歳以上の人です。18歳未満の人は、先生か保護者に頼んでください。</p><ol><li>指示文をコピーする。課題文と、上の欄に入れた答案も入ります。<br><button class="btn key" type="button">採点の指示文をコピー</button> <span class="say"></span></li><li>自分の AI に貼りつけて送る。答案が写真のときは、写真も一緒に送る。</li><li>返ってきた文章を、全部ここに貼る。<textarea rows="4" aria-label="AI の返事"></textarea></li></ol><button class="go" type="button"><span>採点結果を表示</span></button><p class="say" role="status"></p>`;
  const [c, g] = $$('button', h), ta = $('textarea', h), msg = $$('.say', h);
  c.onclick = () => { const t = GRADE.prompt(k, { ...input(id, fresh(id)), kai: true }); navigator.clipboard.writeText(t).then(() => { msg[1].textContent = 'コピーしました'; }, () => { ta.value = t; ta.select(); msg[1].textContent = '下の欄に出しました。全部選んでコピーし、返事と入れかえてください。'; }); };
  g.onclick = () => {
    const raw = ta.value.replace(/[“”]/g, '"'), it = GRADE.read(raw), a = it.find(x => x.type === 'answer');
    if (a && !ansOf(id).trim()) put(id, String(a.t).replace(/\\n/g, '\n'));
    msg[2].classList.add('ng');
    if (!ansOf(id).trim()) { msg[2].textContent = '答案の文章がありません。上の欄に入れるか、写真も一緒に AI へ送ってください。'; return; }
    try { const r = J[id] = fresh(id); done(r, raw); fill(); } catch (e) { delete J[id]; msg[2].textContent = '採点のデータが見つかりません。返事を最初から最後まで貼ってください。'; }
  };
}

/* ── AI で作る図（zu-ai.js） ── */
let zuBusy = null;
function zuOpen(d) {
  const x = ZUAI.exam(d);
  $('#v-kaisetsu').hidden = true; $('#kagi').hidden = true; $('#yomitoku').hidden = false; ZUV.show(x);
  const h = d.zu.find(i => i.type === 'head'); $('#meta').textContent = x.year; $('#title').textContent = h.t; $('#lead').textContent = h.lead || '';
  $('#naka').innerHTML = ''; $('.z-next').hidden = true; $('#z-mine details').open = false;
  $('#yomitoku').scrollIntoView({ behavior: still ? 'auto' : 'smooth' });
}
function zuReady() {
  $('#z-mine').hidden = AI.S.how === 'hand' || $('#m-zu').hidden;
  const k = $('#z-kept'), make = $('#z-make'); k.hidden = !ZUAI.kept();
  k.onclick = () => zuOpen(ZUAI.kept());
  make.onclick = async () => {
    if (zuBusy) return zuBusy.abort();
    const text = $('#z-text').value.trim(), bad = ZUAI.check(text);
    if (bad) return say('z', bad, true);
    if (!aikotoba()) return say('z', '先に「小論文」の画面で、合言葉と確認のしるしを入れてください。', true);
    let back; try { back = AI.kaisu.take(); } catch (e) { return say('z', AI.say(e), true); }
    zuBusy = new AbortController(); make.textContent = '中止'; say('z', '図を作っています。1〜2分かかります。');
    try { const d = await ZUAI.passage(text, { signal: zuBusy.signal }); ZUAI.keep(d); k.hidden = false; say('z', 'できました。'); if (!$('#z-mine').hidden) zuOpen(d); }
    catch (e) { back(e); if (e.code === 'soudan') return zuSoudan('z'); if (e.code === 'pass') aikotoba(true); say('z', e.code === 'cancelled' ? '中止しました。' : AI.say(e), e.code !== 'cancelled'); }
    finally { zuBusy = null; make.textContent = '図を作る'; }
  };
}
function zuSoudan(f) {
  say(f, '図づくりは止めました。つらいことや危ないことがあるなら、ひとりで抱えずに、信頼できる大人か、下の窓口に話してください。', true);
  const e = $('#say-' + f); e.parentElement.querySelectorAll('.zu-mado').forEach(x => x.remove());
  e.insertAdjacentHTML('afterend', `<div class="zu-mado">${$('#mado').outerHTML.replace(' id="mado"', '')}</div>`);
}
const ZJ = {}; /* 答案の図を作っている最中のもの */
/* 「採点する」を押したら、その課題文の読解の図も下に出す（2026年度は図の代わりに、くわしい解説へのボタンだけ） */
function yomiZu() {
  const id = ID(), e = $('#yomi-zu'), y = S.y, x = X();
  e.hidden = !J[id] && !S.res[id]; if (e.hidden || e.dataset.y === y) return;
  e.dataset.y = y;
  let naka = '';
  if (x.zu) {
    const { P } = ZU.hon(x), z = ZU.build(P, x.zu);
    naka = `<div class="map"><div class="g">${ZUV.map(z).join('')}</div></div><div class="w"><h3 class="yz">鍵になる関係</h3><div class="zu-ans">${z.figs.map(f => ZUV.fig(f, P.length)).join('')}</div></div>`;
  }
  e.innerHTML = `<div class="w"><h2>この課題文の読解の図</h2></div>${naka}<div class="w"><a class="btn" href="#${y}-zu">${x.zu ? '段落ごとの書き込みも見る' : 'くわしい解説を見る'}</a></div>`;
  $$('a[href^="#z"]', e).forEach(a => a.removeAttribute('href')); /* 段落への移動先は「読解の図」の画面にある */
}
function zuAns() {
  const id = ID(), r = S.res[id], e = $('#kotae-zu');
  e.hidden = !r || !!J[id] || !AI.S.how || (AI.S.how === 'hand' && !r.zu); if (e.hidden) return;
  e.innerHTML = `<h2>あなたの答案の図</h2>${r.zu ? `<div class="zu-ans">${r.zu.map(f => ZUV.fig(f, 0)).join('')}</div>` : '<p>答案の流れと、課題文とのずれを図にします。</p>'}
    ${AI.S.how === 'hand' ? '' : `<button class="btn" type="button"${ZJ[id] ? ' disabled' : ''}>${ZJ[id] ? '作っています…' : r.zu ? '図を作り直す' : '自分の答案の図を作る'}</button>`}<p class="say" id="say-za" role="status"></p>`;
  const b = $('button', e); if (b) b.onclick = () => zuMake(id);
}
async function zuMake(id) {
  const r = S.res[id]; if (!r || ZJ[id]) return;
  if (!aikotoba()) return say('za', '合言葉と確認のしるしを入れてから、もう一度押してください。', true);
  let back; try { back = AI.kaisu.take(); } catch (e) { return say('za', AI.say(e), true); }
  ZJ[id] = 1; zuAns(); let bad = null;
  const x = exam(id.slice(0, 4));
  try { const zu = await ZUAI.answer(x._no = x._no || ZU.numbered(ZU.hon(x).P), toAI(Q(id)), r.ans, {}); if (S.res[id] === r) { r.zu = zu; save(); } }
  catch (e) { bad = e; back(e); }
  delete ZJ[id];
  if (ID() !== id) return;
  zuAns(); if (!bad) return;
  if (bad.code === 'soudan') return zuSoudan('za');
  if (bad.code === 'pass') aikotoba(true);
  say('za', AI.say(bad), true);
}

/* ── 画面の行き来。#2025-1（採点）と #2025-zu（読解の図）が年度の入口。#z5・#p5 は、いまの年度の段落 ── */
$('#nen').innerHTML = EX.map(x => `<a data-y="${x.id}"><b>${x.id}</b><span>${esc(x.tag)}</span></a>`).join('');
const VIEW = { saiten: ['#saiten', '#m-saiten'], zu: ['#yomitoku', '#m-zu'], eigo: ['#eigo', '#m-eigo'], kaisetsu: ['#v-kaisetsu', '#m-zu'] };
/* 読解の図は、その年度の答案を一度でも採点するまで見せない（採点の途中は見せる）。自分の文章の図は別 */
const aita = y => !!S.mita[y] || [1, 2].some(k => J[y + '-' + k] || S.res[y + '-' + k] || S.mae[y + '-' + k]);
const on = (e, v, c = 'page') => v ? e.setAttribute('aria-current', c) : e.removeAttribute('aria-current');
let now = '';
function route(first) {
  const h = location.hash.slice(1), m = h.match(/^(20\d\d)-(1|2|zu)$/), was = ID();
  if (m && exam(m[1])) { S.y = m[1]; if (m[2] !== 'zu') S.k = +m[2]; } else if (/^saiten-[12]$/.test(h)) S.k = +h.slice(-1); else if (/^(kaisetsu|passage|q[12]|[pb]\d+)$/.test(h)) S.y = '2026';
  const x = X(), v = h === 'eigo' ? 'eigo' : !h || /^(saiten|20\d\d-\d)/.test(h) ? 'saiten' : x.blocks ? 'kaisetsu' : 'zu', moved = v !== now, zu = v === 'zu' || v === 'kaisetsu'; now = v;
  if (ID() !== was) { save(); $('#hand').hidden = true; $('#auto').hidden = false; say('go', ''); say('kotae', ''); }
  for (const s of new Set(Object.values(VIEW).flat())) $(s).hidden = !VIEW[v].includes(s);
  on($('#to-sho'), v !== 'eigo'); on($('#to-saiten'), v === 'saiten'); on($('#to-zu'), zu); on($('#to-eigo'), v === 'eigo'); $('#nen').hidden = $('#ko').hidden = v === 'eigo'; $('#to-sho').href = $('#to-saiten').href = `#${ID()}`; $('#to-zu').href = `#${S.y}-zu`;
  $$('#nen a').forEach(a => { a.href = `#${a.dataset.y}-${zu ? 'zu' : S.k}`; on(a, a.dataset.y === S.y, 'true'); });
  [1, 2].forEach(k => { $('#tab' + k).href = `#${S.y}-${k}`; on($('#tab' + k), k === S.k); });
  $('#z-mine').hidden = !zu || AI.S.how === 'hand'; $('.z-next').hidden = false;
  if (v !== 'eigo' && $('#aikotoba')) aikotoba(); /* 英語の画面に移した合言葉の欄を戻す */
  if (v === 'eigo') { $('#kagi').hidden = true; if (AI.S.how === 'relay') aikotoba(); if (moved && !first) scrollTo(0, 0); return; }
  if (!zu) fill();
  else {
    const t = x.blocks ? { t: x.title, lead: x.lead } : x.zu.find(i => i.type === 'head'), J = x.blocks ? [['passage', '課題文'], ['q1', '設問<span class="rn">I</span> 要約'], ['q2', '設問<span class="rn">II</span> 意見']] : [['z-figs', '鍵になる関係'], ['z-dan', '要約に使う段落'], ['z-hon', '課題文への書き込み']];
    $('#meta').textContent = `${x.year}　${x.source}`; $('#title').textContent = t.t; $('#lead').textContent = t.lead; $('#naka').innerHTML = J.map(([i, t]) => `<a href="#${i}">${t}</a>`).join('');
    if (!x.blocks) { ZUV.show(x); $('#z-saiten').href = `#${ID()}`; }
  }
  const kagi = zu && !aita(S.y); $('#kagi').hidden = !kagi;
  if (kagi) { /* 題や要約も答えの手がかりになるので、隠す */
    for (const s of ['#yomitoku', '#v-kaisetsu']) $(s).hidden = true;
    $('#title').textContent = '読解の図は、採点すると見られます'; $('#lead').textContent = ''; $('#naka').innerHTML = ''; $('#kagi a').href = `#${ID()}`;
  }
  const to = h && !/^(saiten|zu$|kaisetsu$|20\d\d-)/.test(h) ? document.getElementById(x.blocks ? h.replace(/^z(b?)(\d+)$/, (_, b, n) => (b || 'p') + n) : h) : null;
  if (to) { to.scrollIntoView(); if (to.classList.contains('para')) { to.classList.remove('hit'); void to.offsetWidth; to.classList.add('hit'); } } else if (moved && !first) scrollTo(0, 0);
}
addEventListener('hashchange', () => route());
document.addEventListener('click', e => { const a = e.target.closest('a[href^="#"]'); if (a && a.getAttribute('href') === location.hash && !/^#(saiten|zu$|kaisetsu$|20\d\d-)/.test(location.hash)) { e.preventDefault(); route(); } }); /* 同じ段落をもう一度押したとき */

/* ── 開いたとき。大きな金の「慶」が光り、そのあと福澤諭吉の肖像が5秒出る。押すかキーを打てば、すぐ閉じる ── */
function hello() {
  if (document.getElementById('hello')) return;
  const d = document.createElement('div'); d.id = 'hello';
  d.innerHTML = '<i class="kei" aria-hidden="true"><s></s><s></s></i><figure><img src="fukuzawa.jpg?v=5" width="1144" height="1505" alt="福澤諭吉の肖像写真"><figcaption><q></q><b>福澤諭吉『学問のすすめ』</b><small>写真：1901年（明治34年）の諭吉（ウィキメディア・コモンズより）</small></figcaption></figure><button type="button">とばす</button>';
  /* 一日一言。その日のうちは同じ言葉で、日付が変わると次へ */
  const t = new Date(); d.querySelector('q').textContent = MEIGEN[Date.UTC(t.getFullYear(), t.getMonth(), t.getDate()) / 864e5 % MEIGEN.length];
  document.body.append(d);
  const img = d.querySelector('img'), ready = img.decode().then(() => true, () => false);
  let timer, gone = false;
  const close = () => { if (gone) return; gone = true; clearTimeout(timer); removeEventListener('keydown', close); d.classList.add('kieru'); setTimeout(() => d.remove(), 520); };
  d.onclick = close; addEventListener('keydown', close);
  /* 「慶」が光り終わってから肖像へ。写真が届かないときは、待たせずに閉じる */
  timer = setTimeout(async () => {
    const ok = await Promise.race([ready, new Promise(r => setTimeout(r, 4000, false))]);
    if (gone) return; if (!ok) return close();
    d.classList.add('shozo'); timer = setTimeout(close, 5000);
  }, still ? 0 : 1500);
}
/* タブのアイコンも光らせる（このページを単独で開いたときだけ。claude.ai の中では枠の外なので変えられない） */
function tabIcon() {
  if (self !== top || still) return;
  const im = new Image(); im.onload = () => {
    const F = Array.from({ length: 16 }, (_, i) => { const c = document.createElement('canvas'); c.width = c.height = 64; c.getContext('2d').drawImage(im, i * 64, 0, 64, 64, 0, 0, 64, 64); return c.toDataURL(); }), l = $('link[rel=icon]');
    const rest = l.href; let n = 0, t;
    /* 光が流れて（約1秒）、星が残った絵で少し休む。裏のタブではコマ送りが遅くなるので、光った絵で止めておく */
    const step = () => { l.href = n < 16 ? F[n] : rest; n = (n + 1) % 17; t = setTimeout(step, n ? 65 : 1500); };
    const go = () => { clearTimeout(t); n = 0; if (document.hidden) l.href = rest; else step(); };
    document.addEventListener('visibilitychange', go); go();
  }; im.src = 'icon-shine.png?v=2';
}
/* Claude のデスクトップアプリに「アプリとして入れた」ときのアイコン */
async function dock() {
  try { const d = await window.claude?.use?.('desktop'); if (!d?.app?.dock) return; const b = await (await fetch('icon-app.png')).blob(), r = new FileReader(); r.onload = () => { try { d.app.dock.setIcon(r.result); } catch (e) { /* 使えない端末 */ } }; r.readAsDataURL(b); } catch (e) { /* 使えない端末 */ }
}

/* ── 起動。新しい版に入れかわるときは、書きかけを引きつぐ ── */
function start(d) {
  if (d?.S) take(d.S);
  route(true); if (!d?.S) hello(); tabIcon(); dock();
  AI.ready.then(s => { document.documentElement.dataset.ai = s.how; aikotoba(); kai(); zuReady(); result(); });
}
const hot = window.claude?.hot;
hot?.snapshot?.(() => ({ S }));
hot?.ready ? hot.ready(start) : start(hot?.data ?? {});
}
