import { assetURL } from '../asset-url.js'
export function navigation({ menu, modal, back, change, prefs }) {
  const hints = document.getElementById('hints')
  const music = new Audio()
  music.loop = true
  let ctx,
    device = ''
  const hint = (type) => {
    const clean = document.querySelector('#cleanCar kbd')
    if (clean) clean.textContent = type === 'ps' ? '△' : type === 'pad' ? 'Y' : 'H'
    if (device === type) return
    device = type
    menu.dataset.device = type
    if (type === 'touch') {
      hints.textContent = ''
      return
    }
    const [a, b] = type === 'pad' ? ['A', 'B'] : type === 'ps' ? ['×', '○'] : ['Enter', 'Esc']
    hints.innerHTML =
      '<kbd>' +
      a +
      '</kbd> Выбор <kbd>' +
      b +
      '</kbd> Назад' +
      '<span class="switchHint"><kbd>' +
      (type === 'key' ? 'Q / E' : type === 'ps' ? 'L1 / R1' : 'LB / RB') +
      '</kbd> Автомобиль</span>'
  }
  hint(matchMedia('(pointer:coarse)').matches ? 'touch' : 'key')
  window.addEventListener('pointerdown', e => {
    if (e.pointerType === 'touch') hint('touch')
    else if (e.pointerType === 'mouse') hint('key')
  }, {passive:true})
  function sound(yes) {
    if (!prefs.sound || menu.hidden || menu.classList.contains('loading') || (menu.dataset.screen === 'home' && document.getElementById('park'))) return
    if (!music.src) music.src = assetURL('grid.mp3')
    music.volume = (prefs.music ?? 0.27) * prefs.volume
    if (music.paused && music.volume) music.play().catch(() => {})
    if (!window.AudioContext || !navigator.userActivation.hasBeenActive) return
    ctx ??= new AudioContext()
    const o = ctx.createOscillator(),
      g = ctx.createGain(),
      now = ctx.currentTime
    o.type = 'sine'
    o.frequency.value = yes ? 670 : 380
    o.frequency.exponentialRampToValueAtTime(yes ? 1240 : 220, now + 0.05)
    g.gain.setValueAtTime(0.052 * prefs.volume, now)
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.07)
    o.connect(g).connect(ctx.destination)
    o.start()
    o.stop(now + 0.08)
  }
  // Returning with Escape or a controller never emits a document click.
  new MutationObserver(() => {
    if (menu.hidden || menu.dataset.screen === 'home' && document.getElementById('park')) music.pause()
  }).observe(menu, {attributes:true, attributeFilter:['hidden','data-screen']})
  const focused = () => document.activeElement
  function navigate(key, pad) {
    if (menu.hidden && !modal.open) return
    if (document.getElementById('opening')) {
      document.getElementById('opening').click()
      return true
    }
    const el = focused(),
      dialog = modal.open
    if (!pad && el.matches('input:not([type=checkbox],[type=range])') && !['Escape','ArrowDown','ArrowUp'].includes(key)) return
    if (key === 'Escape') {
      if (dialog) document.getElementById('close')?.click()
      else back()
      return true
    }
    if (!dialog && menu.hasAttribute('data-inspect')) {
      if (key === 'Enter') document.getElementById('cleanCar').click()
      return key === 'Enter' || key === 'Tab' || key.startsWith('Arrow')
    }
    if (key === 'Enter' && pad) {
      if (el.matches('select')) {
        if (el.options.length < 2) return true
        el.selectedIndex = (el.selectedIndex+1) % el.options.length
        for (const e of ['input','change']) el.dispatchEvent(new Event(e,{bubbles:true}))
      } else el.click()
      return true
    }
    const dx = +(key === 'ArrowRight') - +(key === 'ArrowLeft'),
      dy = +(key === 'ArrowDown') - +(key === 'ArrowUp')
    if (!dx && !dy) return
    if (dx && el.matches('select,input[type=range]')) {
      const before = el.value
      if (el.matches('select'))
        el.selectedIndex = Math.min(el.options.length - 1, Math.max(0, el.selectedIndex + dx))
      else dx > 0 ? el.stepUp() : el.stepDown()
      if (el.value !== before) {
        for (const e of ['input', 'change']) el.dispatchEvent(new Event(e, { bubbles: true }))
        return true
      }
      // When this value is already at its limit, allow focus into the next
      // column. A lone track configuration must not trap the direction pad.
    }
    if (el.closest('.dock')) {
      const col = [...el.closest('.dock').children]
      const d = dx || dy
      if (d < 0 && col[0] === el && dy < 0) {
        document.getElementById('pilot').focus()
        return true
      }
      col[(col.indexOf(el) + d + col.length) % col.length].focus()
      sound(false)
      return true
    }
    const list = [...(dialog ? modal : menu).querySelectorAll('button,a[href],input,select,summary')].filter(
      (n) => n.getClientRects().length && !n.disabled && n.tabIndex !== -1,
    )
    const pos = (n) => {
      const r = n.getBoundingClientRect()
      return [r.x + r.width / 2, r.y + r.height / 2]
    }
    const [x, y] = pos(el)
    let best = Infinity,
      chosen
    for (const n of list) {
      const [a, b] = pos(n),
        d = (a - x) * dx + (b - y) * dy
      const cost = d + Math.abs(dx * (b - y) + dy * (a - x)) * 3
      if (d > 3 && cost < best) {
        best = cost
        chosen = n
      }
    }
    ;(chosen || list[0])?.focus()
    sound(false)
    return true
  }
  window.addEventListener(
    'keydown',
    (e) => {
      if (menu.hidden && !modal.open) return
      hint('key')
      if (!modal.open && menu.dataset.screen === 'studio' && !e.altKey && !e.metaKey && !e.ctrlKey) {
        const orbit = document.getElementById('turntable')
        if (e.code === 'KeyH') {
          if (!e.repeat) document.getElementById('cleanCar').click()
        } else if (e.code === 'KeyR') orbit?.resetView?.()
        else if (e.code === 'KeyF') document.getElementById('full').click()
        else if (e.code === 'Equal' || e.code === 'Minus') orbit?.rotateBy?.(0,0,e.code==='Equal'?-.09:.09)
        else if (['KeyA','KeyD','KeyS','KeyW'].includes(e.code)) {
          orbit?.rotateBy?.((+(e.code==='KeyD')-+(e.code==='KeyA'))*.059,(+(e.code==='KeyS')-+(e.code==='KeyW'))*.045)
        } else if (!['KeyQ','KeyE'].includes(e.code)) {
          if (!navigate(e.key,false)) return
        } else change(e.code==='KeyQ'?-1:1)
        e.preventDefault()
        e.stopImmediatePropagation()
        return
      }
      if (
        !modal.open &&
        ['home', 'studio'].includes(menu.dataset.screen) &&
        ['KeyQ', 'KeyE'].includes(e.code)
      ) {
        change(e.code === 'KeyQ' ? -1 : 1)
        e.preventDefault()
        return
      }
      if (navigate(e.key, false)) {
        e.stopImmediatePropagation()
        e.preventDefault()
      }
    },
    true,
  )
  document.addEventListener('click', () => {
    if (menu.hidden || menu.classList.contains('loading') || !prefs.sound) music.pause()
    else sound(true)
  })
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) music.pause()
  })
  modal.addEventListener('close', () => {
    if (!menu.hidden) document.querySelector('#stage button:not(:disabled)')?.focus()
  })
  const previous = new Map()
  window.addEventListener('gamepaddisconnected', e => previous.delete(e.gamepad.index))
  setInterval(() => {
    if (document.hidden) return
    for (const p of navigator.getGamepads?.() || []) {
      if (!p) continue
      if (menu.hidden && !modal.open) {
        previous.delete(p.index)
        continue
      }
      if (p.mapping === 'standard' && menu.dataset.screen === 'studio' && !modal.open) {
        const motion = v => Math.abs(v) > .16 ? Math.sign(v)*(Math.abs(v)-.16)/.84 : 0
        const x=motion(p.axes[2]), y=motion(p.axes[3])
        const z=motion((p.buttons[6]?.value||0)-(p.buttons[7]?.value||0))
        const action=p.buttons[3]?.pressed ? 3 : p.buttons[11]?.pressed ? 11 : null
        if (x||y||z||action) {
          const ps=/sony|duals|054c/i.test(p.id)
          hint(ps ? 'ps' : 'pad')
          const canvas=document.getElementById('turntable')
          if (action) {
            if (previous.get(p.index)!==action) {
              if (action===3) document.getElementById('cleanCar').click()
              else canvas?.resetView?.()
            }
            previous.set(p.index,action)
            continue
          }
          canvas?.rotateBy?.(x*.098,y*.074,z*.063)
        }
      }
      const key = [0, 1, 12, 13, 14, 15, 4, 5].find((i) => p.buttons[i]?.pressed)
      if ((key === 4 || key === 5) && !modal.open && ['home', 'studio'].includes(menu.dataset.screen)) {
        if (previous.get(p.index) !== key) {
          hint(/sony|duals|054c/i.test(p.id) ? 'ps' : 'pad')
          change(key === 4 ? -1 : 1)
        }
        previous.set(p.index, key)
        continue
      }
      const k =
        {
          0: 'Enter',
          1: 'Escape',
          12: 'ArrowUp',
          13: 'ArrowDown',
          14: 'ArrowLeft',
          15: 'ArrowRight',
          4: 'ArrowLeft',
          5: 'ArrowRight',
        }[key] ||
        (p.mapping === 'standard'
          ? Math.abs(p.axes[1]) > 0.65
            ? p.axes[1] > 0
              ? 'ArrowDown'
              : 'ArrowUp'
            : Math.abs(p.axes[0]) > 0.65
              ? p.axes[0] > 0
                ? 'ArrowRight'
                : 'ArrowLeft'
              : ''
          : '')
      if (k && k !== previous.get(p.index)) {
        hint(/sony|duals|054c/i.test(p.id) ? 'ps' : 'pad')
        navigate(k, true)
      }
      previous.set(p.index, k)
    }
  }, 45)
  return () => music.pause()
}
