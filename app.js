/* 2026年度の解説と、課題文への書き込み（線と印の出し入れ。読解の図と共通） */
{
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const MARU = '①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳';
const USE = ['要約では落としてよい', '要約では一言で', '要約に必ず入れる'];

/* 記法 {種類=値#id~注:本文} をHTMLにする */
function mark(s) {
  let i = 0;
  const go = () => {
    let o = '';
    while (i < s.length) {
      const ch = s[i];
      if (ch === '}') { i++; return o; }
      if (ch !== '{') { o += ch; i++; continue; }
      const c = s.indexOf(':', i), [, t, v, id, nt] = s.slice(i + 1, c).match(/^([a-z])(?:=([^#~]*))?(?:#(\w+))?(?:~(.*))?$/);
      i = c + 1;
      const inner = go();
      if (t === 'r') o += `<ruby>${inner}<rt>${v}</rt></ruby>`;
      else if (t === 'c') o += `<span class="c"><i>${v}</i>${inner}</span>`;
      else o += `<span class="${t}"${id ? ` data-i="${id}"` : ''}>${nt ? `<span class="nt">${nt}</span>` : ''}${inner}</span>`;
    }
    return o;
  };
  return go();
}
const plain = GRADE.plain;
const refs = s => s.replace(/[①-⑱]/g, c => `<a href="#p${MARU.indexOf(c) + 1}">${c}</a>`);
const chips = p => p.length ? `<div class="chips">根拠 ${p.map(n => `<a href="#p${n}" aria-label="第${n}段落へ">${MARU[n - 1]}</a>`).join('')}</div>` : '<div class="chips">自分の考え</div>';

/* 書き込みの切り替え。解説と「読解の図」で共通に使う。bar にボタンを並べ、body の中の書き込みを出し入れする */
const LAYERS = [['m', '主張（赤線）'], ['v', '対比（青と橙）'], ['k', '定義と問い（紫）'], ['c', '接続語'], ['e', '具体例'], ['l', '結ぶ線'], ['s', '要約・図・メモ']];
function kakikomi(bar, body) {
  const off = new Set();
  const draw = () => { if (!off.has('l') && body.offsetWidth) $$('.txt', body).forEach(wire); }; /* 隠れている間は測れないので描かない */
  const set = () => {
    LAYERS.forEach(([k]) => body.classList.toggle('no-' + k, off.has(k)));
    $$('[data-k]', bar).forEach(b => b.setAttribute('aria-pressed', !off.has(b.dataset.k)));
    $('.all', bar).textContent = off.size === LAYERS.length ? '書き込みを戻す' : '白文にする';
    draw();
  };
  bar.innerHTML = '<button class="all" type="button"></button>' + LAYERS.map(([k, t]) => `<button type="button" data-k="${k}">${t}</button>`).join('');
  bar.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.classList.contains('all')) { const clear = off.size < LAYERS.length; off.clear(); if (clear) LAYERS.forEach(([k]) => off.add(k)); }
    else off.has(b.dataset.k) ? off.delete(b.dataset.k) : off.add(b.dataset.k);
    set();
  });
  const ro = new ResizeObserver(draw); ro.observe(body);
  document.fonts?.ready.then(draw);
  document.fonts?.addEventListener?.('loadingdone', draw);
  set();
  return draw;
}
window.KAKI = { kakikomi, USE };

/* 語と語を結ぶ線。行間と右の余白だけを通し、本文には重ねない */
const LINK = { vs: 'var(--ink)', eq: 'var(--vio)', ans: 'var(--red)' };
function wire(box) {
  const svg = $('svg', box), R = box.getBoundingClientRect(), links = JSON.parse(box.dataset.l);
  const right = R.width - parseFloat(getComputedStyle(box).paddingRight);
  const lh = parseFloat(getComputedStyle(box).lineHeight);
  let lastN = null;
  $$('.nt', box).forEach(n => {
    n.style.marginLeft = 0;
    let r = n.getBoundingClientRect();
    if (!r.width) return;
    let dx = Math.min(0, right - (r.right - R.left));
    if (lastN && Math.abs(lastN.top - r.top) < 8 && r.left + dx < lastN.right + 8) dx = lastN.right + 8 - r.left;
    n.style.marginLeft = dx + 'px';
    lastN = n.getBoundingClientRect();
  });
  let out = '', lane = 0;
  for (const [a, b, kind, label] of links) {
    const rect = (id, last) => { const rs = [...$(`[data-i="${id}"]`, box).getClientRects()].filter(r => r.width > 6); const r = last ? rs.at(-1) : rs[0]; return { l: r.left - R.left, r: r.right - R.left, t: r.top - R.top, b: r.bottom - R.top }; };
    const A = rect(a, true), B = rect(b, false), h = B.b - B.t, gap = lh - h;
    const note = $(`[data-i="${b}"]>.nt`, box), nr = note && note.offsetWidth ? note.getBoundingClientRect().right - R.left : 0;
    const xa = (A.l + A.r) / 2;
    let xb = (B.l + B.r) / 2;
    if (nr && nr > B.l && xb < nr + 6) xb = Math.min(B.r - 6, Math.max(xb, nr + 8));
    const col = LINK[kind], line = Math.round((B.t - A.t) / lh), off1 = 5;
    const head = (x, y, up) => `<path d="M${x - 4} ${y + (up ? 6 : -6)}L${x} ${y}L${x + 4} ${y + (up ? 6 : -6)}" fill="none" stroke="${col}" stroke-width="1.8"/>`;
    const tail = kind === 'vs' ? head(xa, A.b + 1, true) : '';
    let d, tx, ty;
    if (line === 0) { const y = A.b + off1 + 2; d = `M${xa} ${A.b + 1}V${y}H${xb}V${B.b + 1}`; tx = (xa + xb) / 2; ty = y; out += head(xb, B.b + 1, true); }
    else if (line === 1) { const y = A.b + off1; d = `M${xa} ${A.b + 1}V${y}H${xb}V${B.t - 1}`; tx = (xa + xb) / 2; ty = y; out += head(xb, B.t - 1, false); }
    else { const y1 = A.b + off1, y2 = B.t - gap + off1, x = right + 11 + (lane++ % 2) * 9; d = `M${xa} ${A.b + 1}V${y1}H${x}V${y2}H${xb}V${B.t - 1}`; tx = x; ty = (y1 + y2) / 2; out += head(xb, B.t - 1, false); }
    out += tail + `<path d="${d}" fill="none" stroke="${col}" stroke-width="1.6" stroke-linejoin="round"/>`;
    const st = `font-family="Klee One,sans-serif" font-weight="600" font-size="13" fill="${col}" text-anchor="middle"`;
    if (line > 1) {
      const cs = [...label], H = cs.length * 14;
      out += `<rect x="${tx - 8}" y="${ty - H / 2 - 3}" width="16" height="${H + 6}" fill="var(--bg)"/>` + cs.map((c, k) => `<text x="${tx}" y="${ty - H / 2 + 11 + k * 14}" ${st}>${c}</text>`).join('');
    } else if (Math.abs(xb - xa) > label.length * 13 + 24) {
      const W = label.length * 13 + 6;
      out += `<rect x="${tx - W / 2}" y="${ty - 7}" width="${W}" height="14" fill="var(--bg)"/><text x="${tx}" y="${ty + 5}" ${st}>${label}</text>`;
    }
  }
  svg.innerHTML = out;
}
function show(x) {
  $('#map').innerHTML = `<div class="lf hd">${x.ladderHead[0]}</div><div class="rt hd">${x.ladderHead[1]}</div>` +
    x.ladder.map((r, k) => `<a class="t" href="#b${k + 1}">${r.b} ${r.t}<small>${r.p}</small></a><div class="lf">${r.a}</div><div class="rt">${r.o}</div>`).join('') +
    `<div class="end"><b>${x.ladderEnd.t}</b>${x.ladderEnd.d}</div>`;

  $('#body').innerHTML = x.blocks.map((b, k) => `<div class="blk" id="b${k + 1}"><div class="no">${b.id}</div><div><h3>${b.title}</h3><p>${b.gist}</p></div></div>` +
    b.paras.map(p => {
      const f = p.fig && x.figs[p.fig];
      return `<article class="para" id="p${p.n}"><div class="ph"><span class="n">${p.n}</span><span class="s">${p.sum}</span><span class="u u${p.use}">${USE[p.use]}</span></div>
<div class="txt" data-l='${JSON.stringify(p.links)}'>　${mark(p.text)}<svg aria-hidden="true"></svg></div>
<aside class="side"><div><p class="r">${p.role}</p><p>${refs(p.memo)}</p></div>${f ? `<figure><svg viewBox="0 0 ${f.w} ${f.h}" role="img" aria-label="${f.cap}">${f.svg}</svg><figcaption>${refs(f.cap)}</figcaption></figure>` : ''}</aside></article>`;
    }).join('')).join('') + `<div class="src"><span>（${x.source}より）</span><span>${x.notes}</span></div>`;

  /* 設問Ⅰ：本文の分量と要約の配分を実際の字数から計算する */
  const len = x.blocks.map(b => b.paras.reduce((s, p) => s + plain(p.text).length, 0)), all = len.reduce((a, b) => a + b);
  const q = x.q1, al = q.answer.map(a => a.t.length), at = al.reduce((a, b) => a + b);
  const share = x.blocks.map((_, k) => q.answer.reduce((s, a, j) => s + (a.b === k ? al[j] : 0), 0));
  const dup = al[0] + al.at(-1);
  $('#q1').innerHTML = `<div class="task"><div class="w"><h2>設問<span class="rn">I</span></h2><p>${mark(q.text)}</p><a class="mine" href="#${x.id}-1">自分の要約を採点する</a></div></div><div class="w">
<div class="two"><div><h3>要約の作り方</h3><ol class="steps o">${q.steps.map(s => `<li><b>${s[0]}</b>${refs(s[1])}</li>`).join('')}</ol></div>
<div><h3>後ろの大段落ほど、字数を多く使う</h3><div class="cmp">${x.blocks.map((b, k) => `<div class="row"><b>${b.id} ${x.ladder[k].t}</b><span>本文</span><i style="--p:${len[k] / all * 100}">${Math.round(len[k] / all * 100)}％</i><span class="now">模範解答</span><span class="now"><i style="--p:${share[k] / at * 100}">${Math.round(share[k] / at * 100)}％</i></span></div>`).join('')}</div>
<p class="note">課題文 約${Math.round(all / 100) * 100}字、模範解答 ${at}字の内訳です。最初と最後の結論の文は${x.blocks.at(-1).id}に数えています。</p></div></div>
<div class="sec3"><h3>模範解答を一文ずつ本文に戻す（${q.stated}字）</h3><div class="ans">${q.answer.map(a => `<div><div class="j">${mark(a.t)}</div><div class="cm">${chips(a.p)}${refs(a.c)}</div></div>`).join('')}</div></div>
<div class="two"><div><h3>失点しやすいところ</h3><ul class="steps">${q.traps.map(s => `<li><b>${s[0]}</b>${refs(s[1])}</li>`).join('')}</ul></div>
<div><h3>さらに良くするなら</h3><p class="note" style="margin-top:14px">${refs(q.better.replace('{dup}', dup).replace('{pct}', Math.round(dup / at * 100)))}</p></div></div></div>`;

  const r = x.q2;
  $('#q2').innerHTML = `<div class="task"><div class="w"><h2>設問<span class="rn">II</span></h2><p>${mark(r.text)}</p><a class="mine" href="#${x.id}-2">自分の小論文を採点する</a></div></div><div class="w">
<div class="sec3"><h3>模範解答の組み立て（原稿用紙換算 ${r.stated}字）</h3><div class="ans">${r.answer.map(a => `<div><div class="j"><span class="role">${a.role}</span><br>${mark(a.t)}</div><div class="cm">${chips(a.p)}${refs(a.c)}</div></div>`).join('')}</div></div>
<div class="sec3"><h3>さらに良くするなら</h3><ul class="steps">${r.better.map(s => `<li><b>${s[0]}</b>${refs(s[1])}</li>`).join('')}</ul></div>
<div class="sec3"><h3>別の切り口</h3><div class="alt">${r.alts.map(a => `<div><h4>${a.t}</h4><dl><dt>主張</dt><dd>${refs(a.claim)}</dd><dt>具体例</dt><dd>${refs(a.ex)}</dd><dt>本文とのつなぎ</dt><dd>${refs(a.p.map(n => MARU[n - 1]).join('・'))}</dd><dt>気をつけること</dt><dd>${refs(a.warn)}</dd></dl></div>`).join('')}</div></div></div>`;
  $('#foot').textContent = `問題：慶應義塾大学 ${x.year} 文学部 小論文。課題文：${x.source}。書き込み、図、解説、「別の切り口」はこの学習用ページのもので、大学公式の採点基準ではありません。`;
}

/* 起動。解説（blocks）のある年度だけをここで描く。見出しと年度の行き来は saiten.js */
show(window.EXAMS.find(x => x.blocks));
kakikomi($('#bar'), $('#body'));
}
