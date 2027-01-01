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

// A submitted frame may still be seconds away from presentation on a saturated
// GPU. Signal readiness once the first real grid reaches the end of the queue.
// Never wait for a live session, lost context or unresponsive fence.
export async function gridPresent(gl, waiting, now = () => performance.now(), pause = () => new Promise(resolve=>setTimeout(resolve,14))) {
  if(!gl?.fenceSync || !waiting()) return false
  const started=now(), fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0)
  if(!fence)return false
  try {
    gl.flush()
    while(waiting() && now()-started < 4000 && gl.clientWaitSync(fence,0,0)===gl.TIMEOUT_EXPIRED)
      await pause()
    return now()-started>120
  } finally { gl.deleteSync(fence) }
}

// Reuse the actual stationary WebGL frame only during a slow network grid.
// Repaint on camera/input changes, resize, a changed roster or green light.
export function gridFrame(slow, phase, seconds, previousView, view) {
  return !slow || (phase!=='loading' && phase!=='countdown') || seconds<=0 || previousView!==view
}

// The race canvas becomes visible before the first GPU fence can resolve.
// Record press AND release during that interval. Simulation and commands
// (pause, change view, reset) still wait for the real race state.
export function gridInput(state, hidden, remote) {
  return state === 'race' || (state === 'loading' && remote && !hidden)
}
