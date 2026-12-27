// Fixed order. SI units on the road frame. A wheel can cross the angular seam.
export const fields =
  's x v dx heading omega delta steer wheelAngle ratio brake gas lap roll pitch heave ax ay fuel grime slip'.split(
    ' ',
  )
export const hz = 20
export function sample(frames, at) {
  let i = frames.findIndex((f) => f.t >= at)
  if (i === 0) return frames[0]
  if (i === -1) {
    const last = frames.at(-1),
      dt = Math.min(0.09, (at - last.t) / 1000)
    return { ...last, cars: last.cars.map((c) => ({ ...c, s: c.s + c.v * dt, x: c.x + c.dx * dt })) }
  }
  const a = frames[i - 1],
    b = frames[i],
    alpha = (at - a.t) / (b.t - a.t)
  return {
    ...b,
    cars: b.cars.map((c) => {
      const old = a.cars.find((o) => o.id === c.id)
      if (!old || Math.abs(old.s - c.s) > 30) return c
      const now = { ...c }
      for (const field of fields) {
        if (field === 'lap' || field === 'ratio') continue
        let d = c[field] - old[field]
        if (field === 'heading' || field === 'wheelAngle') d = Math.atan2(Math.sin(d), Math.cos(d))
        now[field] = old[field] + alpha * d
      }
      return now
    }),
  }
}
