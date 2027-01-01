// Display only. The race phase, physics, input gate and start epoch are server owned.
// Submit the remaining opacity transitions to the compositor in one task. If the
// tab is throttled, seek to server time, never replay a missed number.
export function intervals(ms) {
  const cue=[]
  for(let n=4;n>=0;n--){
    const from=Math.max(0,ms-n*1000),to=ms+(n?-(n-1)*1000:770)
    if(to>from)cue.push({label:n||'СТАРТ',from,to})
  }
  return cue
}
export function startLights(node) {
  let target=0,animations=[],overlay
  function reset(){
    for(const a of animations)a.cancel()
    animations=[]
    overlay?.remove()
    overlay=null
    node.style.opacity=''
    target=0
  }
  function sync(phase,ms) {
    if(!node.animate||!Number.isFinite(ms)||ms<=-770||!['countdown','live'].includes(phase)) {
      if(overlay)reset()
      return
    }
    const now=performance.now()
    const offset=phase==='live'?Math.min(ms,0):ms
    if(overlay&&Math.abs(now+offset-target)<52&&!(phase==='live'&&target>now))return
    reset()
    target=now+offset
    overlay=document.createElement('div')
    overlay.className='start-lamps'
    overlay.setAttribute('aria-hidden','true')
    node.after(overlay)
    for(const {label,from,to} of intervals(offset)){
      const pane=document.createElement('span')
      pane.textContent=label
      if(typeof label==='number')pane.className='digit'
      overlay.append(pane)
      const a=pane.animate([{opacity:1},{opacity:1}],{delay:from,duration:to-from})
      if(document.timeline.currentTime!=null)a.startTime=document.timeline.currentTime
      animations.push(a)
    }
    node.style.opacity='0'
  }
  return {sync,reset}
}
