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

// Long section of the actual driving surface. Distance along XZ, not sample
// index, so unevenly spaced centre lines and closed curves share the scale.
export function elevation(track) {
  const points = track.outline
  const heights = points.map(p => p[1])
  const low = Math.min(...heights), high = Math.max(...heights)
  if (points.length < 2 || !(high-low > 0.1)) return ''
  let run = 0
  const path = points.map((p,i) => {
    const prev = points[i-1]
    if (i) run += Math.hypot(p[0]-prev[0],p[2]-prev[2])
    return [run, p[1]]
  })
  if (!run) return ''
  const stride = Math.max(1,Math.floor(points.length/400))
  const profile = path.filter(([x],i) => i%stride===0 || x===run)
    .map(([x,y]) => (x*560/run).toFixed(1)+','+(52-(y-low)*48/(high-low)).toFixed(1)).join('L')
  const label = 'Перепад высот'
  const value = Math.round(high-low)+' м'
  return '<figure class="elevation"><svg aria-hidden="true" viewBox="0 0 560 55" preserveAspectRatio="none">' +
    '<path d="M'+profile+'V55H0Z" fill="currentColor" opacity=".14"/>' +
    '<path d="M'+profile+'" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linejoin="round"/>' +
    '</svg><figcaption>'+label+' <b>'+value+'</b></figcaption></figure>'
}
