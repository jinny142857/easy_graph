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

export function icons(counts, units, emoji, opts = {}) {
  const sz = sizes(units), E = esc(emoji);
  let h = '';
  counts.forEach((c, k) => { for (let i = 0; i < c; i++) h += `<span class="ic" style="font-size:${sz[k]}px">${E}</span>`; });
  return h || (opts.empty ?? '');
}

export function legendHTML(units, emoji, unitWord) {
  const sz = sizes(units), E = esc(emoji);
  return `<div class="legend">${units.map((u, k) => `<span><b style="font-size:${sz[k]}px">${E}</b>${u}${esc(unitWord)}</span>`).join('')}</div>`;
}

/* 그림그래프
   g = { title, itemWord, qtyWord, names[], rows: [[counts per unit], ...], units, emoji, unitWord,
         hidden: [idx...], stamp: bool, pickRow: bool, picked: idx, marks: {idx:'ok'|'bad'} } */
export function graphHTML(g) {
  const hidden = new Set(g.hidden || []);
  const sz = sizes(g.units), E = esc(g.emoji);
  const body = g.names.map((n, i) => {
    let cell;
    if (hidden.has(i)) cell = `<span class="hide">?</span>`;
    else cell = icons(g.rows[i] || g.units.map(() => 0), g.units, g.emoji);
    const stamp = g.stamp ? `<td class="st">${g.units.map((u, k) => `<div class="sp"><span class="spi" style="font-size:${Math.min(sz[k], 28)}px">${E}</span><button class="spb" data-act="stamp" data-r="${i}" data-k="${k}" data-d="1" aria-label="${esc(n)}에 ${u}${esc(g.unitWord)} 도장 찍기">＋</button><b>${(g.rows[i] || [])[k] || 0}</b><button class="spb minus" data-act="stamp" data-r="${i}" data-k="${k}" data-d="-1" aria-label="${esc(n)}에서 ${u}${esc(g.unitWord)} 도장 지우기">−</button></div>`).join('')}</td>` : '';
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
  const cell = (i) => {
    if (inputs) {
      const v = inputs.vals[i] ?? '', m = inputs.marks ? (inputs.marks[i] || '') : '';
      return `<td class="${m}"><input id="${inputs.id}-${i}" type="number" inputmode="numeric" min="0" data-f="tin" data-k="${i}" value="${esc(v)}" aria-label="${esc(names[i])} ${esc(qtyWord)}"></td>`;
    }
    if (hiddenIdx && hiddenIdx.includes(i)) return '<td><span class="hide sm">?</span></td>';
    return `<td>${esc(values[i])}</td>`;
  };
  const sumCell = sum === undefined ? '' : inputs && sum === 'input'
    ? (() => { const v = inputs.vals.sum ?? '', m = inputs.marks ? (inputs.marks.sum || '') : ''; return `<td class="${m}"><input id="${inputs.id}-sum" type="number" inputmode="numeric" min="0" data-f="tin" data-k="sum" value="${esc(v)}" aria-label="합계"></td>`; })()
    : `<td>${esc(sum)}</td>`;
  return `<div class="scroll"><table class="tbl"><thead><tr><th>${esc(itemWord)}</th>${names.map(n => `<th>${esc(n)}</th>`).join('')}${sum === undefined ? '' : '<th>합계</th>'}</tr></thead>
  <tbody><tr><th>${esc(qtyWord)}(${esc(unitWord)})</th>${names.map((_, i) => cell(i)).join('')}${sumCell}</tr></tbody></table></div>`;
}
