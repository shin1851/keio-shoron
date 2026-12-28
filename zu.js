/* 課題文と読解の図の中身（画面を持たない部分）。課題文を段落に分け、図のデータを画面に出せる形に組み立てる。図を描くのは zu-view.js。
   図のデータは年度ごとに先に作って exam-20XX.js に入れてある（作り方は README.md） */
const ZU = (() => {
const MARU = [...'①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳㉑㉒㉓㉔㉕㉖㉗㉘㉙㉚㉛㉜㉝㉞㉟㊱㊲㊳㊴㊵㊶㊷㊸㊹㊺㊻㊼㊽㊾㊿'];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

const maru = n => MARU[n - 1] || `(${n})`;

/* 課題文のデータ（exam-20XX.js の text）を段落に分ける。一行が一段落。行の頭の ＞ は前の段落に含まれる引用、＋ は引用のあとの続き、※ は出典と注。
   空行は一行あき。漢字《かな》と ｜語《かな》はふりがな、｛ ｝は傍点。
   戻り値の P は段落 {t 本文（引用の前後は \n で切る）, R ふりがなと傍点 [{s,e,t,v}], Q 引用にあたる切れめの番号, gap 前が一行あき} */
function gyo(l) {
  let t = '', st = []; const R = [];
  for (let i = 0; i < l.length; i++) {
    const c = l[i];
    if (c === '｜') st.push(t.length);
    else if (c === '《' && (st.length || /[一-龠々]$/.test(t))) { const j = l.indexOf('》', i), s = st.length ? st.pop() : t.length - t.match(/[一-龠々]+$/)[0].length; R.push({ s, e: t.length, t: 'r', v: l.slice(i + 1, j) }); i = j; }
    else if (c === '｛') R.push({ s: t.length, e: 0, t: 'y' });
    else if (c === '｝') R.find(r => r.t === 'y' && !r.e).e = t.length;
    else t += c;
  }
  return { t, R };
}
function yomu(text) {
  const P = [], tail = []; let gap = false;
  for (const raw of text.split('\n')) {
    const l = raw.trim(); if (!l) { gap = true; continue; }
    const k = l[0]; if (k === '※') { tail.push(gyo(l.slice(1)).t); continue; }
    const p = P[P.length - 1], x = gyo(/[＞＋]/.test(k) ? l.slice(1) : l);
    if (/[＞＋]/.test(k)) { const o = p.t.length + 1; if (k === '＞') p.Q.push(p.t.split('\n').length); p.t += '\n' + x.t; p.R.push(...x.R.map(r => ({ ...r, s: r.s + o, e: r.e + o }))); }
    else P.push({ t: x.t, R: x.R, Q: [], gap });
    gap = false;
  }
  return { P, tail };
}
/* AI に渡す課題文。本文の中の ①②③ は、段落の番号とまぎれないように（1）に替える */
const numbered = P => P.map((p, i) => maru(i + 1) + p.t.replace(/[①-⑳]/g, c => `（${MARU.indexOf(c) + 1}）`)).join('\n');

/* 文の頭にある接続語を拾う（AI には頼まない） */
const CONJ = {
  逆: 'しかしながら しかし けれども だが ところが とはいえ それでも にもかかわらず', 換: 'つまり すなわち 言い換えれば 言いかえれば 要するに', 因: 'なぜならば なぜなら というのも というのは',
  結: 'したがって それゆえ だからこそ だから ゆえに こうして このように そのため', 例: 'たとえば 例えば', 対: 'これに対して それに対して 一方 他方 逆に 反対に むしろ',
  加: 'さらに しかも そのうえ 加えて また', 譲: 'もちろん たしかに 確かに なるほど', 転: 'さて ところで それでは では'
};
const CJ = Object.entries(CONJ).flatMap(([k, v]) => v.split(' ').map(w => [w, k])).sort((a, b) => b[0].length - a[0].length);
function conj(t) {
  const out = [];
  for (let i = 0; i < t.length; i++) if (!i || /[。！？]/.test(t[i - 1]) || (/[」』）]/.test(t[i - 1]) && /[。！？]/.test(t[i - 2]))) {
    const c = CJ.find(([w]) => t.startsWith(w, i));
    if (c && !/^[のはがを]/.test(t.slice(i + c[0].length))) out.push({ s: i, e: i + c[0].length, t: 'c', v: c[1] });
  }
  return out;
}

/* 印を本文の位置に直す。食い違って重なる印と、引用の切れめをまたぐ印は捨て、入れ子は残す */
function spans({ t, R }, mk, pre) {
  const S = [];
  (Array.isArray(mk) ? mk : []).forEach((m, i) => {
    if (!Array.isArray(m) || !/^[mkqabxe]$/.test(m[0])) return;
    const f = GRADE.find(t, String(m[1] || ''));
    if (f) S.push({ s: f[0], e: f[1], t: m[0], id: pre + (i + 1), nt: String(m[2] || '').slice(0, 8) });
  });
  const ok = [], kiru = (x, y) => (x.s < y.s && x.e > y.s && x.e < y.e) || (x.s > y.s && x.s < y.e && x.e > y.e);
  for (const x of [...S, ...conj(t)]) if (!t.slice(x.s, x.e).includes('\n') && !R.some(y => kiru(x, y)) && !ok.some(y => kiru(x, y) || (x.s === y.s && x.e === y.e) || (y.t === 'c' && x.s < y.e && x.e > y.s && !(x.s <= y.s && x.e >= y.e)))) ok.push(x);
  return ok.sort((a, b) => a.s - b.s || b.e - a.e);
}
const TAG = { r: x => [`<ruby>`, `<rt>${x.v}</rt></ruby>`], y: () => ['<em class="bo">', '</em>'], c: x => [`<span class="c"><i>${x.v}</i>`, '</span>'] };
const tagOf = x => TAG[x.t] ? TAG[x.t](x) : [`<span class="${x.t}" data-i="${x.id}">${x.nt ? `<span class="nt">${esc(x.nt)}</span>` : ''}`, '</span>'];
function html(p, S = []) {
  const all = [...S, ...p.R].sort((a, b) => a.s - b.s || b.e - a.e), t = p.t; let at = 0;
  return t.split('\n').map((g, n) => {
    const from = at, to = at + g.length; at = to + 1;
    let o = '', i = from; const st = [];
    const flush = z => { while (st.length && st[st.length - 1].e <= z) { const x = st.pop(); o += esc(t.slice(i, x.e)) + tagOf(x)[1]; i = x.e; } o += esc(t.slice(i, z)); i = z; };
    for (const x of all) if (x.s >= from && x.e <= to) { flush(x.s); o += tagOf(x)[0]; st.push(x); }
    flush(to);
    return !n ? o : p.Q.includes(n) ? `<span class="in">${o}</span>` : `<span class="tsu">${o}</span>`;
  }).join('');
}

/* 図のデータ（x.zu）と段落を、図を描ける形に組み立てる */
const RUI = { 対比: 'vs', 言い換え: 'eq', 答え: 'ans' };
function build(P, items) {
  const of = t => items.filter(x => x.type === t), N = P.length, num = (v, a, b) => Math.min(b, Math.max(a, Math.round(+v) || a));
  const B = of('block').map(b => ({ ...b, from: num(b.from, 1, N), to: num(b.to, 1, N) })).sort((a, b) => a.from - b.from);
  B.forEach((b, i) => { b.id = 'ABCDEFGH'[i]; b.from = i ? B[i - 1].to + 1 : 1; b.to = Math.max(b.from, i === B.length - 1 && of('end').length ? N : b.to); });
  const D = {}; of('para').forEach(p => { D[+p.n] = p; });
  return {
    head: of('head')[0] || null, end: of('end')[0] || null, blocks: B.filter(b => b.from <= N),
    figs: of('fig').filter(f => /^(vs|flow|same|move|tree|wa)$/.test(f.kind)),
    paras: P.map((q, i) => {
      const p = D[i + 1], t = q.t;
      const s = spans(q, p.mk, `z${i + 1}_`), has = k => s.some(x => x.id === `z${i + 1}_${k}`);
      const ln = (Array.isArray(p.ln) ? p.ln : []).filter(l => Array.isArray(l) && +l[0] !== +l[1] && has(+l[0]) && has(+l[1])).slice(0, 3)
        .map(l => { const a = s.find(x => x.id === `z${i + 1}_${+l[0]}`), b = s.find(x => x.id === `z${i + 1}_${+l[1]}`), k = RUI[l[2]] || 'vs'; return a.s < b.s ? [a.id, b.id, k, RUI[l[2]] ? l[2] : '対比'] : [b.id, a.id, k, RUI[l[2]] ? l[2] : '対比']; });
      return { n: i + 1, t, role: p.role, sum: p.sum, use: num(p.use, 0, 2), memo: p.memo, html: html(q, s), links: ln };
    })
  };
}
/* 年度のデータから、段落と出典を取り出す。解説のある年度（blocks を持つ）は、本文の記法 {種類=値#id~注:本文} からふりがなだけを拾う */
function hodoku(s) {
  const R = [], st = []; let t = '';
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '{') { const j = s.indexOf(':', i), m = s.slice(i + 1, j).match(/^r=(.*)$/); st.push(m && { s: t.length, t: 'r', v: m[1] }); i = j; }
    else if (s[i] === '}') { const r = st.pop(); if (r) R.push({ ...r, e: t.length }); }
    else t += s[i];
  }
  return { t, R };
}
const hon = x => x._hon = x._hon || (x.blocks ? { P: x.blocks.flatMap((b, k) => b.paras.map((p, i) => ({ ...hodoku(p.text), Q: [], gap: k > 0 && !i }))), tail: [`（${x.source}より）`, x.notes].filter(Boolean) } : yomu(x.text));

return { MARU, maru, esc, yomu, hodoku, hon, numbered, conj, spans, html, build };
})();
