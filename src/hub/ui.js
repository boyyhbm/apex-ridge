export const $ = (id) => document.getElementById(id)
export const esc = (v) =>
  String(v).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  )
export const button = (id, label, primary = false) =>
  `<button id="${id}" class="action ${primary ? 'launch' : ''}">${label}</button>`
export const select = (id, label, values, current) =>
  `<label class="field">${label}<select id="${id}">${values.map(([k, n]) => `<option value="${esc(k)}" ${k == current ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>`
export function outline(t) {
  const xs = t.outline.map((p) => p[0]),
    zs = t.outline.map((p) => p[2]),
    x = Math.min(...xs),
    z = Math.min(...zs)
  const k = Math.min(450 / (Math.max(...xs) - x), 254 / (Math.max(...zs) - z))
  const midX = (Math.max(...xs) + x) / 2,
    midZ = (Math.max(...zs) + z) / 2
  const xy = (i) => [(250 + (xs[i] - midX) * k).toFixed(1), (145 + (zs[i] - midZ) * k).toFixed(1)]
  return `<svg class="outline" viewBox="0 0 500 290" fill="none"><path d="M${xs.map((_, i) => xy(i)).join('L')}Z" stroke="currentColor" stroke-width="4" stroke-linejoin="round"/><circle cx="${xy(0)[0]}" cy="${xy(0)[1]}" r="7" stroke="#15191b" fill="var(--red)" stroke-width="2"/></svg>`
}
