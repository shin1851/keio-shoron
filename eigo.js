/* 英語の解説の画面。問題と解説は、合言葉を入れた人にだけ中継（api/eigo.js）から届く。#top ／ #sfc-2000-1-text ／ -q ／ -sum */
const $ = (s, el = document) => el.querySelector(s);
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const md = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
const qn = id => '[' + esc(String(id)) + ']';
const store = (k, v) => { try { if (v === undefined) return JSON.parse(localStorage.getItem(k)); localStorage.setItem(k, JSON.stringify(v)); } catch (e) { return null; } };
const done = store('eigo-done') || {};          /* 解いた問題 { "Ⅰ:3": "a" } */
const off = store('eigo-off') || { ja: 1 }; /* 消している表示 */

/* 本文の書き方を HTML にする */
function body(src) {
  const close = []; let out = '', last = 0;
  src.replace(/\{([^|{}]+)\||\}|<([^<>]+)>/g, (m, tag, sig, i) => {
    out += esc(src.slice(last, i)); last = i + m.length;
    if (sig && sig[0] === '@') out += `<b class="who">${esc(sig.slice(1))}</b>`;
    else if (sig) out += `<span class="sig">${esc(sig)}</span>`;
    else if (tag === undefined) out += close.pop() || '';
    else if (tag[0] === '=') { out += '<span class="ref">'; close.push(`</span><span class="eq">＝${esc(tag.slice(1))}</span>`); }
    else if (tag[0] === 'q') {
      const [, id, mark] = tag.match(/^q(.+?)(\*|\.\d)$/) || [, tag.slice(1), '*'];
      out += `<span class="q${mark === '*' ? ' star' : ''}" data-q="${esc(id)}" tabindex="0" role="button"><sup>${qn(id)}${mark === '*' ? '★' : '①②③'[mark[1] - 1]}</sup>`; close.push('</span>');
    } else { out += `<span class="${esc(tag)}">`; close.push('</span>'); }
    return m;
  });
  return out + esc(src.slice(last));
}

/* 設問1つ。panel では本文の横（スマホは下）に出す */
function card(d, q) {
  const el = document.createElement('section'); el.className = 'card';
  const key = d.key + ':' + q.id;
  el.innerHTML = `<h3>${qn(q.id)}　<span lang="en">${esc(q.t)}</span></h3><p class="meta"><span class="tag">${esc(q.tag)}</span>${esc(q.k)}　${q.at ? '根拠：' + esc(q.at) : ''}</p>
    ${q.ch ? `<div class="ch">${q.ch.map(([l, t, why]) => `<button data-l="${esc(l)}" data-ok="${l === q.ok ? 1 : 0}"><b>${esc(l)}</b><span>${esc(t)}</span><span class="why">${l === q.ok ? '○' : '×'} ${md(why)}</span></button>`).join('')}</div>` : ''}
    <ol class="steps"></ol>
    <div class="act"><button class="main next">ヒントを1つ見る</button><button class="all">答えと解説を見る</button></div>
    <div class="exp" hidden><p>${md(q.ex)}</p>${q.pt ? `<p class="pt"><b>ポイント</b>　${md(q.pt)}</p>` : ''}</div>`;
  let n = 0;
  const ol = $('.steps', el), step = () => ol.insertAdjacentHTML('beforeend', `<li><b>STEP ${n + 1}</b>${esc(q.steps[n++])}</li>`);
  if (!q.steps.length) $('.next', el).remove();
  const reveal = () => {
    while (n < q.steps.length) step();
    if (!$('.ans', ol)) ol.insertAdjacentHTML('beforeend', `<li class="ans"><b>答え</b>${esc(q.ans)}</li>`);
    $('.exp', el).hidden = false; $('.act', el).hidden = true; $('.ch', el)?.classList.add('done');
  };
  if (q.steps.length) $('.next', el).onclick = e => { step(); if (n >= q.steps.length) e.target.hidden = true; };
  $('.all', el).onclick = reveal;
  el.querySelectorAll('.ch button').forEach(b => b.onclick = () => {
    if (b.parentNode.classList.contains('done')) return;
    if (b.dataset.ok !== '1') b.classList.add('miss');
    done[key] = b.dataset.l; store('eigo-done', done); reveal();
  });
  if (done[key] && q.ch) { $(`[data-l="${CSS.escape(done[key])}"][data-ok="0"]`, el)?.classList.add('miss'); reveal(); }
  return el;
}

function shut() { $('#panel').hidden = true; document.body.classList.remove('open'); document.querySelectorAll('.q.on').forEach(e => e.classList.remove('on')); }
function open(d, id) {
  const q = d.qs.find(x => x.id === id), p = $('#panel'); if (!q) return;
  shut(); p.innerHTML = '<button class="x">閉じる</button>'; p.append(card(d, q)); p.hidden = false; p.scrollTop = 0; document.body.classList.add('open');
  $('.x', p).onclick = shut;
  document.querySelectorAll(`.q[data-q="${CSS.escape(id)}"]`).forEach(e => e.classList.add('on'));
}

const kinds = k => [...k].map(c => `<span class="k c${c}">${c === 'r' ? '抽象' : '具体'}</span>`).join('');
const TOG = [['r', '抽象', 'var(--red)'], ['b', '具体', 'var(--blue)'], ['ref', '指示語', 'var(--green)'], ['q', '設問と根拠', 'var(--or)'], ['sig', '論理と対比', 'var(--ink)'], ['ja', '日本語の要約', 'var(--sub)']];

const views = {
  text(d, m) {
    m.insertAdjacentHTML('beforeend', `<div class="tgl">${TOG.map(([k, t, c]) => `<button data-k="${k}" aria-pressed="${!off[k]}"><i style="--c:${c}"></i>${t}</button>`).join('')}</div><p class="meta">オレンジの枠を押すと、その設問の解き方が出ます。★が問われている所、①②が根拠。波線は対比の相手側。</p>
      <div id="honbun">${d.paras.map(([, , ja, en, vs], i) => `<div class="para">${vs ? vs.split('／').map(v => `<span class="vs">${esc(v)}</span>`).join('') : ''}<p class="en" lang="en"><span class="pn">¶${i + 1}</span>${body(en)}</p><p class="ja" lang="ja">${esc(ja)}</p></div>`).join('')}</div>`);
    const h = $('#honbun', m), paint = () => TOG.forEach(([k]) => h.classList.toggle('no-' + k, !!off[k]));
    paint();
    m.querySelectorAll('.tgl button').forEach(b => b.onclick = () => { const k = b.dataset.k; off[k] = off[k] ? 0 : 1; b.setAttribute('aria-pressed', !off[k]); store('eigo-off', off); paint(); if (k === 'q') shut(); });
    const pick = e => { const t = e.target.closest('.q'); if (t && !off.q) { e.preventDefault(); open(d, t.dataset.q); } };
    h.onclick = pick; h.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') pick(e); };
  },
  q(d, m) {
    m.insertAdjacentHTML('beforeend', '<p class="meta">先に自分で選んでから、解き方を確かめます。</p><div class="act"><button id="reset">この大問の記録を消して解き直す</button></div>');
    d.qs.forEach(q => m.append(card(d, q)));
    $('#reset', m).onclick = () => { d.qs.forEach(q => delete done[d.key + ':' + q.id]); store('eigo-done', done); route(); };
  },
  sum(d, m) {
    m.insertAdjacentHTML('beforeend', `<h2>文章全体の論理マップ</h2><div class="map">${d.map.map(([k, t, x, arrow]) => `${arrow ? `<span>${esc(arrow)}</span>` : ''}<div class="c${esc(k)}"><b>${esc(t)}</b>${esc(x)}</div>`).join('')}</div><p><b>要旨</b>　${esc(d.gist)}</p>
      <h2>段落の要約</h2><div class="scroll"><table><tr><th>段落</th><th>種類</th><th>要約</th><th>前との関係</th></tr>${d.paras.map(([k, rel, ja], i) => `<tr><td>¶${i + 1}</td><td>${kinds(k)}</td><td>${esc(ja)}</td><td>${esc(rel)}</td></tr>`).join('')}</table></div>
      <h2>おさえたい構文</h2><dl class="kobun">${d.kobun.map(([a, b]) => `<dt lang="en">${md(a)}</dt><dd>${md(b)}</dd>`).join('')}</dl>
      <h2>重要語句</h2><ul class="words">${d.words.map(([a, b]) => `<li><b lang="en">${esc(a)}</b>　${esc(b)}</li>`).join('')}</ul>`);
  }
};

const URL_ = document.querySelector('meta[name="relay"]').content;
const NAME = { sfc: '慶應SFC 総合政策', bun: '慶應 文学部' };
const pass = () => { try { return localStorage.getItem('keio-shoron-pass') || ''; } catch (e) { return pass.v || ''; } };
const ERR = { pass: '合言葉がちがいます。', busy: 'ほかの人がいま作っています。少し待ってから、もう一度押してください。', rate_limited: '混み合っています。少し待ってから試してください。', usage_limit: 'AI の利用が上限に達しました。先生に知らせてください。', refused: 'この部分は AI が解説を作れませんでした。', too_long: '長すぎて作れませんでした。先生に知らせてください。' };
const say = e => ERR[e.message] || '通信がうまくいきませんでした。時間をおいて、もう一度試してください。';
const cache = {};
let exams = null;

async function api(body) {
  const r = await fetch(URL_, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pass: pass(), ...body }) });
  const o = JSON.parse((await r.text()).trim() || '{}');
  if (!r.ok || o.code) throw new Error(o.code || 'upstream_error');
  return o;
}

async function load(id) {
  const x = await api({ action: 'get', id });
  x.daimon.forEach((d, i) => { d.key = id + ':' + i; d.no ||= String(i + 1); d.qs ||= []; d.paras ||= []; d.map ||= []; d.kobun ||= []; d.words ||= []; });
  return (cache[id] = x);
}

/* まだ無い部分を、順に作らせる。大問の一覧 → 本文 → 設問 */
async function build(id, note) {
  const step = async (part, i, label) => { const from = Date.now(), tick = setInterval(() => note(`${label}を作っています…（${Math.round((Date.now() - from) / 1000)}秒）`), 1000); try { await api({ action: 'make', id, part, i }); } finally { clearInterval(tick); } };
  let x = await load(id);
  if (!x.daimon.length) { await step('plan', 0, '大問の一覧'); x = await load(id); }
  for (const [i, d] of x.daimon.entries()) {
    if (d.reading && !d.has?.text) await step('text', i, `大問${d.no}の本文の解説`);
    if (!d.has?.q) await step('q', i, `大問${d.no}の設問の解説`);
    if (d.has) await load(id);
  }
}

function gate(m, msg = '') {
  m.innerHTML = `<h1>慶應 英語の過去問解説</h1><form id="mon"><label>合言葉<input type="password" autocomplete="off"></label>
    <label class="yn"><input type="checkbox"> <a href="index.html#hogosha" target="_blank">はじめて使う人と保護者の方へ</a>を読みました。18歳未満なので保護者にも見せて、使う許可をもらいました（18歳以上の人は、読んだだけでかまいません）。</label>
    <button class="main-b">入る</button><p class="say" role="status">${esc(msg)}</p></form>`;
  const f = $('#mon', m), [p, c] = f.querySelectorAll('input');
  p.value = pass(); c.checked = !!store('keio-shoron-yonda');
  f.onsubmit = e => {
    e.preventDefault();
    if (!p.value.trim() || !c.checked) { $('.say', f).textContent = '合言葉を入れて、確認のしるしを付けてください。'; return; }
    pass.v = p.value.trim(); try { localStorage.setItem('keio-shoron-pass', pass.v); localStorage.setItem('keio-shoron-yonda', '1'); } catch (x) { /* 保存できなくても使える */ }
    exams = null; route();
  };
}

function top_(m) {
  m.innerHTML = `<h1>慶應 英語の過去問解説</h1><p class="meta">年度を選んでください。解説はこのページで独自に作ったもので、大学の公式解答ではありません。</p>
    ${['bun', 'sfc'].map(s => `<h2>${NAME[s]}</h2>${exams.filter(x => x.school === s).sort((a, b) => b.year - a.year).map(x => `<a class="go" href="#${x.id}-1-text"><b>${x.year}年度</b><small>${x.ready ? '解説あり' : '開くと解説を作れます'}</small></a>`).join('')}`).join('')}
    <h2>線と記号の見方</h2><div class="scroll"><table>
    <tr><td><span class="r">赤の線</span></td><td>抽象。主張、一般論、まとめ</td></tr><tr><td><span class="b">青の線</span></td><td>具体。例、数字、体験</td></tr><tr><td><span class="rw">波線</span></td><td>対比の相手側</td></tr><tr><td><span class="ref">緑の枠</span></td><td>指示語。「＝」の後が中身</td></tr><tr><td><span class="q star">オレンジの枠</span></td><td>設問と根拠。★が空所、①が内容一致の根拠</td></tr><tr><td><span class="sig">逆接</span></td><td>接続の関係</td></tr></table></div>`;
}

let turn = 0, working = '';
async function route() {
  const m = $('#main'), me = ++turn, [, id, i, v] = location.hash.match(/^#((?:sfc|bun)-\d{4})-(\d+)-(text|q|sum)$/) || [];
  shut(); $('#daimon').innerHTML = '';
  if (!pass() || !store('keio-shoron-yonda') && !pass.v) return gate(m);
  try {
    if (!exams) { m.innerHTML = '<p class="meta">読み込んでいます…</p>'; exams = (await api({ action: 'list' })).exams; }
    if (me !== turn) return;
    if (!id) return top_(m);
    const meta = exams.find(x => x.id === id); if (!meta) return top_(m);
    if (!cache[id]) { m.innerHTML = '<p class="meta">読み込んでいます…</p>'; await load(id); }
    if (me !== turn) return;
    const x = cache[id], d = x.daimon[i - 1] || x.daimon[0], n = x.daimon.indexOf(d) + 1;
    const missing = !meta.ready && (!d || x.daimon.some(a => !a.has.q || a.reading && !a.has.text));
    $('#daimon').innerHTML = x.daimon.map((a, k) => `<a href="#${id}-${k + 1}-text"${a === d ? ' aria-current="page"' : ''}>${esc(a.no)}</a>`).join('');
    m.innerHTML = `<p class="meta">${NAME[meta.school]}　${meta.year}年度</p>${d ? `<h1>〔${esc(d.no)}〕${esc(d.title || '')}</h1><p class="meta">${esc(d.axis || '')}</p>` : '<h1>解説はまだありません</h1>'}
      ${x.note ? `<p class="meta">${esc(x.note)}</p>` : ''}
      ${missing ? '<div class="act"><button class="main-b" id="make">この年度の解説を作る</button></div><p class="meta">5〜10分ほどかかります。このページは開いたままにしてください。</p><p class="say" id="say" role="status"></p>' : ''}`;
    if (missing) $('#make', m).onclick = async e => {
      if (working) return; working = id; e.target.disabled = true;
      const note = t => { const el = $('#say'); if (el && location.hash.startsWith('#' + id + '-')) el.textContent = t; };
      try { await build(id, note); working = ''; route(); }
      catch (err) { working = ''; if (err.message === 'pass') return gate(m, say(err)); await load(id).catch(() => {}); note(say(err)); e.target.disabled = false; }
    };
    if (!d || !d.has && !meta.ready) return;
    const view = v === 'text' && !d.paras.length || v === 'sum' && !d.paras.length ? 'q' : v;
    m.insertAdjacentHTML('beforeend', `<div class="tabs">${[['text', '書き込み本文'], ['q', '設問を解く'], ['sum', 'まとめ']].filter(([k]) => k === 'q' || d.paras.length).map(([k, t]) => `<a href="#${id}-${n}-${k}"${k === view ? ' aria-current="page"' : ''}>${t}</a>`).join('')}</div>`);
    views[view](d, m);
    scrollTo(0, 0);
  } catch (e) {
    if (me !== turn) return;
    if (e.message === 'pass') return gate(m, say(e));
    m.innerHTML = `<p class="say">${esc(say(e))}</p><div class="act"><button id="again">もう一度読み込む</button></div>`; $('#again', m).onclick = () => { exams = null; route(); };
  }
}
addEventListener('hashchange', route);
addEventListener('keydown', e => { if (e.key === 'Escape') shut(); });
route();
