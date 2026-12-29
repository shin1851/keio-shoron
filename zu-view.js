/* 読解の図の画面。先に作って exam-20XX.js に入れてある図（x.zu）を描く。2026年度は、くわしい解説（app.js）のほうを見せる */
const ZUV = (() => {
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const { esc, maru } = ZU, { USE, kakikomi } = KAKI;
const str = v => typeof v === 'string' || typeof v === 'number' ? esc(v) : '', arr = v => Array.isArray(v) ? v : [];
const refs = s => str(s).replace(/[①-⑳㉑-㉟㊱-㊿]/g, c => `<a href="#z${ZU.MARU.indexOf(c) + 1}">${c}</a>`);

/* 関係の図。文字は折り返せるように HTML で置き、線と輪だけを SVG で引く */
const FIG = {
  vs(f) {
    const R = arr(f.rows).filter(r => Array.isArray(r) && r.length > 2);
    return R.length ? `<div class="z-vs"><b class="zl">${str(f.l)}</b><b class="zr">${str(f.r)}</b>${R.map(r => `<i>${str(r[0])}</i><span class="zl">${str(r[1])}</span><span class="zr">${str(r[2])}</span>`).join('')}</div>` : '';
  },
  flow(f) {
    const S = arr(f.steps).filter(Boolean), by = arr(f.by);
    return S.length > 1 ? `<ol class="z-flow">${S.map((s, i) => `<li style="--i:${i}">${i ? `<i>${str(by[i - 1])}</i>` : ''}<b>${str(s)}</b></li>`).join('')}</ol>` : '';
  },
  same(f) {
    const W = arr(f.words).filter(Boolean), n = W.length, y = i => (i + .5) / n * 100;
    return n > 1 && f.core ? `<div class="z-same"><ul>${W.map(w => `<li>${str(w)}</li>`).join('')}</ul><svg viewBox="0 0 10 100" preserveAspectRatio="none" aria-hidden="true">${W.map((w, i) => `<path d="M0 ${y(i)}C6 ${y(i)} 4 50 10 50"/>`).join('')}</svg><b>${str(f.core)}</b></div>` : '';
  },
  move: f => f.from && f.to ? `<div class="z-move"><p class="from">${str(f.from)}</p><p class="by">${str(f.by)}</p><p class="to">${str(f.to)}</p></div>` : '',
  tree(f) {
    const r = arr(f.root), L = arr(f.leaf).filter(l => arr(l).length).slice(0, 4), n = L.length, x = i => (i + .5) / n * 100;
    return r[0] && n > 1 ? `<div class="z-tree" style="--n:${n}"><p><b>${str(r[0])}</b>${str(r[1])}</p><svg viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true">${L.map((l, i) => `<path d="M50 0C50 7 ${x(i)} 3 ${x(i)} 10"/>`).join('')}</svg>${L.map(l => `<p><b>${str(l[0])}</b>${str(l[1])}</p>`).join('')}</div>` : '';
  },
  wa(f) {
    const l = arr(f.l), r = arr(f.r);
    return l[0] && r[0] ? `<div class="z-wa"><svg viewBox="0 0 360 224" aria-hidden="true"><circle class="fb" cx="122" cy="112" r="110"/><circle class="fo" cx="238" cy="112" r="110"/><path class="pa" d="M180 18.5A110 110 0 0 1 180 205.5A110 110 0 0 1 180 18.5z"/></svg><p><b>${str(l[0])}</b>${str(l[1])}</p><p><b>${str(f.m)}</b></p><p><b>${str(r[0])}</b>${str(r[1])}</p></div>` : '';
  }
};
const chips = (n, N) => [...new Set(arr(n).map(Number))].filter(k => k > 0 && k <= N).sort((a, b) => a - b).map(k => `<a href="#z${k}" aria-label="第${k}段落へ">${maru(k)}</a>`).join('');
const fig = (f, N) => { const b = FIG[f.kind](f); return b ? `<figure class="zf"><h3>${str(f.t)}</h3>${b}<figcaption><span class="z-ref">${chips(f.n, N)}</span>${refs(f.say)}</figcaption></figure>` : ''; };

/* 骨組みの図。形は解説のページと同じ */
const map = x => [`<div class="lf hd">${str(x.head.a)}</div>`, `<div class="rt hd">${str(x.head.b)}</div>`,
  ...x.blocks.flatMap((b, i) => [`<a class="t" href="#zb${i + 1}">${b.id} ${str(b.t)}<small>${maru(b.from)}${b.to > b.from ? '–' + maru(b.to) : ''}</small></a>`, `<div class="lf">${str(b.a)}</div>`, `<div class="rt">${str(b.b)}</div>`]),
  `<div class="end"><b>${str(x.end.t)}</b>${str(x.end.d)}</div>`];

/* 段落の地図。帯の長さは字数、塗りは要約での扱い */
const chizu = x => {
  const B = x.blocks, sum = b => x.paras.slice(b.from - 1, b.to).reduce((s, p) => s + p.t.length, 0), max = Math.max(...B.map(sum));
  return B.map((b, i) => `<li><span><b>${b.id}</b>${str(b.t)}</span><div style="--w:${Math.round(sum(b) / max * 100)}">${x.paras.slice(b.from - 1, b.to).map(p => `<a href="#z${p.n}" class="u${p.use}" style="--n:${p.t.length}" aria-label="第${p.n}段落、${USE[p.use]}">${p.n}</a>`).join('')}</div></li>`);
};

const honbun = x => x.paras.map(p => {
  const k = x.blocks.findIndex(b => b.from === p.n), b = x.blocks[k];
  return `<div>${b ? `<div class="blk" id="zb${k + 1}"><div class="no">${b.id}</div><div><h3>${str(b.t)}</h3><p>${str(b.gist)}</p></div></div>` : ''}<article class="para" id="z${p.n}"><div class="ph"><span class="n">${p.n}</span><span class="s">${str(p.sum)}</span><span class="u u${p.use}">${USE[p.use]}</span></div>
<div class="txt" data-l='${JSON.stringify(p.links || [])}'>　${p.html}<svg aria-hidden="true"></svg></div><aside class="side"><div><p class="r">${str(p.role)}</p><p>${refs(p.memo)}</p></div></aside></article></div>`;
});

let now = '', wire = null;
function show(x) {
  const body = $('#z-body');
  if (now === x.id) { requestAnimationFrame(() => wire()); return; } /* 隠れている間は線の位置を測れないので、出したときに引き直す */
  const { P, tail } = ZU.hon(x), z = ZU.build(P, x.zu); now = x.id;
  $('#z-map').innerHTML = map(z).join('');
  $('#z-fig').innerHTML = z.figs.map(f => fig(f, P.length)).join('');
  $('#z-chi').innerHTML = chizu(z).join('');
  body.innerHTML = honbun(z).join('') + `<div class="src">${tail.map(t => `<span>${str(t)}</span>`).join('')}</div>`;
  if (!wire) wire = kakikomi($('#z-bar'), body);
  requestAnimationFrame(() => wire());
}

return { show, fig, map };
})();
