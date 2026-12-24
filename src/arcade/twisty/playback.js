// Render poses between real snapshots. Never simulate past the latest server tick.
const period = 1000 / 30
const bufferMs = period + 6
const blend = (a,b,t) => a.map((v,i) => v + (b[i]-v)*t)

export function createTimeline() {
  const frames = []
  let origin, lastTick = 0
  return {
    push(state, now) {
      const base = now - state.tick * period
      // Track the fastest delivery, allowing slow clock drift. A late packet
      // should not move the presentation clock backward by its network delay.
      origin = origin == null ? base : Math.min(base, origin + 0.08)
      frames.push(state)
      if (frames.length > 8) frames.shift()
    },
    sample(now) {
      if (!frames.length) return
      const tick = Math.max(frames[0].tick, Math.min(frames.at(-1).tick, (now-origin-bufferMs)/period))
      if (tick <= lastTick) return
      lastTick = tick
      while (frames.length > 1 && frames[1].tick <= tick) frames.shift()
      const [a,b] = frames
      if (!b || tick === a.tick) return a
      const t = (tick-a.tick)/(b.tick-a.tick)
      return { ...a, tick, payload: {
        ...a.payload,
        ball: blend(a.payload.ball,b.payload.ball,t),
        camera: blend(a.payload.camera,b.payload.camera,t),
      } }
    },
  }
}

// The server runs two physics steps per tick. The opening drop lasts 18 steps.
export function playCues(previous, frame, play) {
  const { tick, score, payload: { coins, fall } } = frame
  if (tick >= 9 && (!previous || previous.tick < 9)) play('land')
  if (!previous) return
  const landing = previous.payload.fall != null && fall == null
  if (landing) play('land')
  if (previous.payload.fall == null && fall != null) play('fall')
  // A shortcut awards points on landing without breaking a gate.
  if (!landing && score > previous.score) play('gate')
  if (coins > previous.payload.coins) play('coin')
}

export function playSnapshots(renderer, updateHud, play = () => {}) {
  const timeline = createTimeline()
  let animation, previous
  function paint() {
    const frame = timeline.sample(performance.now())
    if (frame) {
      renderer.draw(frame)
      playCues(previous, frame, play)
      const {score, payload:{coins, fall}} = frame
      if (!previous || previous.score !== score || previous.payload.coins !== coins || previous.payload.fall !== fall) {
        updateHud({score, coins, fall})
      }
      previous = frame
    }
    animation = requestAnimationFrame(paint)
  }
  return {
    push(frame) {
      renderer.cache(frame.payload)
      timeline.push(frame,performance.now())
      if (animation == null) animation = requestAnimationFrame(paint)
    },
    stop() { cancelAnimationFrame(animation) },
  }
}
