// 그림그래프·표를 그리는 공통 도구

export const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));
export const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
export const pick = arr => arr[Math.floor(Math.random() * arr.length)];
export const shuffle = arr => { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

// units: 큰 수부터 [10,1], [5,1], [100,10], [10,5,1] ...
export const sizes = units => units.length === 3 ? [46, 32, 20] : [44, 22];
export const decompose = (n, units) => units.map(u => { const c = Math.floor(n / u); n -= c * u; return c; });
export const valueOf = (counts, units) => counts.reduce((a, c, i) => a + c * units[i], 0);
export const iconTotal = counts => counts.reduce((a, b) => a + b, 0);
export const minimal = (counts, units) => counts.join() === decompose(valueOf(counts, units), units).join();

// 자료 은행의 이모지 중 직접 그린 그림이 있는 것들은 그 그림으로 대신 보여줌(없으면 이모지 글자 그대로)
const EMOJI_IMG = { '☂️': 'mat-umbrella', '🍎': 'mat-apple', '👣': 'mat-footprint', '🧤': 'mat-glove', '🐈': 'mat-cat', '📚': 'mat-books', '🔍': 'mat-magnifier', '🔑': 'mat-key' };
function glyph(emoji, px) {
  const key = EMOJI_IMG[String(emoji).trim()];
  return key ? `<img src="img/${key}.png" alt="" style="height:${px}px;width:auto;vertical-align:bottom">` : esc(emoji);
}

export function icons(counts, units, emoji, opts = {}) {
  const sz = sizes(units);
  let h = '';
  counts.forEach((c, k) => { for (let i = 0; i < c; i++) h += `<span class="ic" style="font-size:${sz[k]}px">${glyph(emoji, sz[k])}</span>`; });
  return h || (opts.empty ?? '');
}

export function legendHTML(units, emoji, unitWord) {
  const sz = sizes(units);
  return `<div class="legend">${units.map((u, k) => `<span><b style="font-size:${sz[k]}px">${glyph(emoji, sz[k])}</b>${u}${esc(unitWord)}</span>`).join('')}</div>`;
}

/* 그림그래프
   g = { title, itemWord, qtyWord, names[], rows: [[counts per unit], ...], units, emoji, unitWord,
         hidden: [idx...], stamp: bool, pickRow: bool, picked: idx, marks: {idx:'ok'|'bad'} } */
export function graphHTML(g) {
  const hidden = new Set(g.hidden || []);
  const sz = sizes(g.units);
  // 도장 칸의 그림 크기도 범례와 같은 비율로 줄여서, 큰/작은 도장이 거기서도 또렷이 구분되게 함
  const maxSz = Math.max(...sz);
  const dispSz = sz.map(s => Math.max(14, Math.round(s / maxSz * 30)));
  const body = g.names.map((n, i) => {
    let cell;
    if (hidden.has(i)) cell = `<span class="hide">?</span>`;
    else cell = icons(g.rows[i] || g.units.map(() => 0), g.units, g.emoji);
    const stamp = g.stamp ? `<td class="st">${g.units.map((u, k) => `<div class="sp"><span class="spi" style="font-size:${dispSz[k]}px">${glyph(g.emoji, dispSz[k])}</span><span class="spv">${u}${esc(g.unitWord)}</span><button class="spb" data-act="stamp" data-r="${i}" data-k="${k}" data-d="1" aria-label="${esc(n)}에 ${u}${esc(g.unitWord)} 도장 찍기"><img src="img/icon-stamp-add.png" alt="＋"></button><b>${(g.rows[i] || [])[k] || 0}</b><button class="spb minus" data-act="stamp" data-r="${i}" data-k="${k}" data-d="-1" aria-label="${esc(n)}에서 ${u}${esc(g.unitWord)} 도장 지우기"><img src="img/icon-eraser-remove.png" alt="−"></button></div>`).join('')}</td>` : '';
    const mark = g.marks && g.marks[i] ? ` ${g.marks[i]}` : '';
    const rowTag = g.pickRow ? `<tr class="pickrow${g.picked === i ? ' on' : ''}${mark}" data-act="pickrow" data-r="${i}" tabindex="0" role="button" aria-label="${esc(n)} 줄 고르기">` : `<tr class="${mark}">`;
    return `${rowTag}<th>${esc(n)}</th><td><div class="icons">${cell}</div></td>${stamp}</tr>`;
  }).join('');
  return `<div class="pg">${g.title ? `<p class="pgtitle">${esc(g.title)}</p>` : ''}
  <div class="scroll"><table class="pgt"><thead><tr><th>${esc(g.itemWord)}</th><th>${esc(g.qtyWord)}</th>${g.stamp ? '<th class="st">도장</th>' : ''}</tr></thead><tbody>${body}</tbody></table></div>
  ${legendHTML(g.units, g.emoji, g.unitWord)}</div>`;
}

/* 가로 표. values: 숫자 배열(또는 null=입력칸). inputs: {idPrefix, vals, marks}  */
export function tableHTML({ itemWord, qtyWord, unitWord, names, values, sum, inputs, hiddenIdx }) {
  // 입력칸이 있는 표는 가로 폭이 좁으면 뒤쪽 칸이 옆으로 밀려 숨어버려서, 세로로 쌓아 전부 한눈에 보이게 함
  if (inputs) {
    const row = (label, key) => {
      const v = inputs.vals[key] ?? '', m = inputs.marks ? (inputs.marks[key] || '') : '';
      return `<div class="tinrow ${m}"><span class="tinlabel">${esc(label)}</span><input id="${inputs.id}-${key}" type="text" inputmode="numeric" pattern="[0-9]*" data-f="tin" data-k="${key}" value="${esc(v)}" aria-label="${esc(label)} ${esc(qtyWord)}"></div>`;
    };
    const sumRow = sum === 'input' ? row('합계', 'sum') : '';
    return `<div class="tinlist">${names.map((n, i) => row(n, i)).join('')}${sumRow}</div>`;
  }
  const cell = (i) => {
    if (hiddenIdx && hiddenIdx.includes(i)) return '<td><span class="hide sm">?</span></td>';
    return `<td>${esc(values[i])}</td>`;
  };
  const sumCell = sum === undefined ? '' : `<td>${esc(sum)}</td>`;
  return `<div class="scroll"><table class="tbl"><thead><tr><th>${esc(itemWord)}</th>${names.map(n => `<th>${esc(n)}</th>`).join('')}${sum === undefined ? '' : '<th>합계</th>'}</tr></thead>
  <tbody><tr><th>${esc(qtyWord)}(${esc(unitWord)})</th>${names.map((_, i) => cell(i)).join('')}${sumCell}</tr></tbody></table></div>`;
}
