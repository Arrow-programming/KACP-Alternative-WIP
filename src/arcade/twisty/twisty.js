// Twisty Road by Isaac Emerald. Browser adapter for the Spektor v1 playtest.
// Changed for CloverCode: connects to `server` (an https:// origin) instead of the page's own origin.
import { createRenderer } from './render.js'
import { playSnapshots } from './playback.js'

const keys = new Map([
  ['KeyA', 'left'], ['ArrowLeft', 'left'],
  ['KeyD', 'right'], ['ArrowRight', 'right'],
])

async function sessionFor(supabase, userId) {
  const { data, error } = await supabase.auth.getSession()
  const session = data?.session
  if (error || !session?.access_token || session.user.id !== userId || session.user.is_anonymous) {
    throw new Error('Sign in to play Twisty Road.')
  }
  return session
}

// Pass the active account ID for a personal best. Omit it for the public board.
export async function getScores({ supabase, userId, signal, server } = {}) {
  const headers = {}
  if (userId) {
    const session = await sessionFor(supabase, userId)
    headers.Authorization = 'Bearer ' + session.access_token
  }
  const response = await fetch(new URL('/scores', server), {
    headers, signal, cache: 'no-store', redirect: 'error', mode: 'cors',
  })
  if (!response.ok) throw new Error('Scores unavailable (' + response.status + ').')
  return response.json()
}

// Returns immediately so the caller can stop even during the session lookup.
export function startRun({
  canvas, supabase, userId, server,
  onReady = () => {}, onHud = () => {}, onCue = () => {},
  onEnd = () => {}, onError = console.error,
}) {
  let ws, playback, stopped = false, started = false, seq = 0, direction = 'neutral'
  const held = new Map()
  const events = new AbortController()
  const timeout = setTimeout(() => fail('No response from the game server.'), 10000)

  function stop() {
    if (stopped) return
    stopped = true
    clearTimeout(timeout)
    events.abort()
    playback?.stop()
    ws?.close()
  }
  function fail(message) {
    if (stopped) return
    stop()
    onError(message)
  }
  function steer(id, dir) {
    if (stopped || !started || ws.readyState !== WebSocket.OPEN) return
    if (dir === 'left' || dir === 'right') held.set(id, dir)
    else held.delete(id)
    const next = Array.from(held.values()).at(-1) ?? 'neutral'
    if (next === direction) return
    direction = next
    ws.send(JSON.stringify({ type: 'input', seq: ++seq, dir: next }))
  }
  function clear() {
    held.clear()
    steer(null, null)
  }
  function listen(target, event, callback) {
    target.addEventListener(event, callback, { signal: events.signal })
  }
  listen(window, 'pagehide', stop)
  listen(window, 'blur', clear)
  listen(document, 'visibilitychange', () => { if (document.hidden) clear() })
  listen(window, 'keydown', e => {
    if (!started || !keys.has(e.code) || e.altKey || e.metaKey || e.ctrlKey ||
        e.target.isContentEditable || e.target.closest?.('input, textarea, select')) return
    e.preventDefault()
    if (!e.repeat) steer(e.code, keys.get(e.code))
  })
  listen(window, 'keyup', e => { if (keys.has(e.code)) steer(e.code, null) })
  listen(canvas, 'pointerdown', e => {
    if (!started || e.button !== 0) return
    canvas.setPointerCapture(e.pointerId)
    const rect = canvas.getBoundingClientRect()
    steer(e.pointerId, e.clientX < rect.left + rect.width / 2 ? 'left' : 'right')
  })
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    listen(canvas, name, e => steer(e.pointerId, null))
  }

  async function connect() {
    if (!userId) throw new Error('Sign in to play Twisty Road.')
    const session = await sessionFor(supabase, userId)
    if (stopped) return
    const endpoint = new URL('/arcade', server)
    endpoint.protocol = endpoint.protocol === 'https:' ? 'wss:' : 'ws:'
    playback = playSnapshots(createRenderer(canvas), onHud, onCue)
    ws = new WebSocket(endpoint, ['clover.arcade.v1', 'jwt.' + session.access_token])
    ws.onopen = () => {
      if (stopped) return
      if (ws.protocol !== 'clover.arcade.v1') return fail('Unexpected Arcade protocol.')
      ws.send(JSON.stringify({ type: 'start_game', game_id: 'twisty-road' }))
      started = true
    }
    ws.onmessage = event => {
      if (stopped) return
      let msg
      try { msg = JSON.parse(event.data) } catch { return fail('Invalid Arcade response.') }
      if (msg.type === 'state') {
        playback.push(msg)
        if (msg.tick === 1) {
          clearTimeout(timeout)
          onReady()
        }
      } else if (msg.type === 'game_over') {
        stop()
        onEnd(msg)
      } else if (msg.type === 'error') fail(msg.message)
    }
    ws.onclose = () => fail(started ? 'Disconnected. Refresh scores to check your result.'
      : 'Could not connect. Check your sign-in and the Arcade origin.')
  }
  connect().catch(error => fail(error.message))
  return { stop, steer }
}
