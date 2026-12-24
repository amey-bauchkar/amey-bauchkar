// node city/build.mjs [login] [out folder]      fetches a year of contributions and films the city they make
// Needs: a GitHub token in GITHUB_TOKEN, Chrome, and ffmpeg with WebP. No other packages than three.
import http from 'node:http'
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url)), login = process.argv[2] ?? 'amey-bauchkar', out = process.argv[3] ?? join(here, 'dist')
const W = +(process.env.W ?? 1600), H = +(process.env.H ?? 800), N = +(process.env.FRAMES ?? 60), FPS = 12
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms))
mkdirSync(out, { recursive: true })

// ---- the year
const query = 'query($l:String!){user(login:$l){contributionsCollection{contributionCalendar{totalContributions weeks{contributionDays{date contributionCount weekday}}}}}}'
const res = await fetch('https://api.github.com/graphql', { method: 'POST', headers: { authorization: `bearer ${process.env.GITHUB_TOKEN}`, 'content-type': 'application/json', 'user-agent': 'contribution-city' }, body: JSON.stringify({ query, variables: { l: login } }) })
const cal = (await res.json()).data?.user?.contributionsCollection.contributionCalendar
if (!cal) throw new Error(`GitHub did not send the calendar (${res.status})`)
// the city starts where the work starts (but never shows less than half a year)
const first = cal.weeks.findIndex((w) => w.contributionDays.some((d) => d.contributionCount)), skip = Math.max(0, Math.min(first - 1, cal.weeks.length - 26))
const days = cal.weeks.slice(skip).flatMap((w, week) => w.contributionDays.map((d) => ({ date: d.date, count: d.contributionCount, week, day: d.weekday })))
console.log(cal.totalContributions, 'contributions on', days.filter((d) => d.count).length, 'days')

// ---- the page that draws it
const page = `<!doctype html><canvas id="c"></canvas><script type="importmap">{"imports":{"three":"/three/three.module.js"}}</script><script type="module">
import { makeCity } from '/city.js'
const cv = document.createElement('canvas'), city = makeCity(cv, ${JSON.stringify(days)}, ${W}, ${H})
const c = document.getElementById('c'); c.width = ${W}; c.height = ${H}; const g = c.getContext('2d'), roof = new Image(); roof.src = '/roof.png'; await roof.decode()
const layer = document.createElement('canvas'); layer.width = ${W}; layer.height = ${H}; const l = layer.getContext('2d')
// the city, then the roof of the building in front of it, then the glow of the name
const paint = (i) => {
  city.draw(i / ${N}); g.globalCompositeOperation = 'copy'; g.drawImage(cv, 0, 0); g.globalCompositeOperation = 'source-over'
  const u = i / ${N}, off = [31, 32, 34, 35, 36].includes(i)
  const halo = g.createRadialGradient(800, 455, 0, 800, 455, 640); const k = .20 + .03 * Math.sin(u * Math.PI * 4); halo.addColorStop(0, 'rgba(255,50,20,' + k + ')'); halo.addColorStop(1, 'rgba(255,50,20,0)')
  const dim = g.createLinearGradient(0, 330, 0, 590); dim.addColorStop(0, 'rgba(8,6,10,0)'); dim.addColorStop(.3, 'rgba(8,6,10,.72)'); dim.addColorStop(1, 'rgba(8,6,10,.72)')
  g.globalCompositeOperation = 'source-atop'; g.fillStyle = dim; g.fillRect(120, 330, 1160, 260)
  g.save(); g.translate(0, 455 * .72); g.scale(1, .28); g.globalCompositeOperation = 'source-atop'; g.fillStyle = halo; g.fillRect(0, -1200, 1600, 3600); g.restore()
  l.globalCompositeOperation = 'copy'; l.drawImage(roof, 0, 0)
  if (off) { l.globalCompositeOperation = 'source-atop'; l.fillStyle = 'rgba(20,6,4,.78)'; l.fillRect(938, 380, 78, 145) } // one letter has a loose wire
  g.globalCompositeOperation = 'source-over'; g.drawImage(layer, 0, 0)
}
window.shoot = async (i) => { paint(i); const b = await new Promise((ok) => c.toBlob(ok, 'image/png')); await fetch('/put/' + i, { method: 'POST', body: b }); return true }
window.ready = true
</script>`
const three = [join(here, '../node_modules/three/build'), join(here, 'node_modules/three/build'), process.env.THREE_DIR].find((p) => p && existsSync(p))
if (!three) throw new Error('three is not installed')
const tmp = mkdtempSync(join(tmpdir(), 'city-')), put = (i) => join(tmp, `${String(i).padStart(4, '0')}.png`)
const server = http.createServer((q, r) => {
  if (q.url.startsWith('/put/')) { const b = []; q.on('data', (d) => b.push(d)); q.on('end', () => { writeFileSync(put(+q.url.slice(5)), Buffer.concat(b)); r.end() }); return }
  if (q.url === '/') { r.setHeader('content-type', 'text/html'); return r.end(page) }
  if (q.url === '/roof.png') { r.setHeader('content-type', 'image/png'); return r.end(readFileSync(join(here, 'roof.png'))) }
  const f = q.url === '/city.js' ? join(here, 'city.js') : /^\/three\/[\w.]+\.js$/.test(q.url) ? join(three, q.url.slice(7)) : null
  if (!f || !existsSync(f)) { r.statusCode = 404; return r.end() }
  r.setHeader('content-type', 'text/javascript'); r.end(readFileSync(f))
})
await new Promise((ok) => server.listen(0, '127.0.0.1', ok))

// ---- the camera: any Chrome, no graphics card needed
const chrome = [process.env.CHROME, '/usr/bin/google-chrome', '/usr/bin/chromium', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find((p) => p && existsSync(p))
const prof = mkdtempSync(join(tmpdir(), 'city-chrome-'))
const run = spawn(chrome, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${prof}`, '--no-first-run', '--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] })
const ws = await new Promise((ok, no) => { let s = ''; run.stderr.on('data', (d) => { s += d; const m = s.match(/ws:\/\/\S+/); if (m) ok(m[0]) }); run.on('exit', () => no(new Error('Chrome stopped: ' + s.slice(-400)))) })
const port = new URL(ws).port, tab = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page')
const sock = new WebSocket(tab.webSocketDebuggerUrl); await new Promise((ok) => { sock.onopen = ok })
let id = 0; const wait = new Map(), wrong = []
sock.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id) { wait.get(d.id)?.(d); wait.delete(d.id) } else if (d.method === 'Runtime.exceptionThrown') wrong.push(d.params.exceptionDetails.exception?.description); else if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') wrong.push(d.params.args.map((a) => a.value).join(' ')) }
const send = (method, params = {}) => new Promise((ok) => { wait.set(++id, ok); sock.send(JSON.stringify({ id, method, params })) })
const js = async (expression) => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result?.result?.value
await send('Runtime.enable'); await send('Page.navigate', { url: `http://127.0.0.1:${server.address().port}/` })
for (let i = 0; i < 120 && !(await js('!!window.ready')); i++) await sleep(250)
const t0 = Date.now()
for (let i = 0; i < N; i++) if (!(await js(`shoot(${i})`))) throw new Error(`picture ${i}: ${wrong.join('; ')}`)
if (wrong.length) throw new Error(wrong.join('; '))
console.log(N, 'pictures in', ((Date.now() - t0) / 1000).toFixed(0), 's')
sock.close(); run.kill(); server.close()

// ---- the film
const ff = (a) => { const r = spawnSync('ffmpeg', ['-y', '-v', 'error', ...a], { stdio: 'inherit' }); if (r.status) throw new Error('ffmpeg failed') }
if (N > 1) ff(['-framerate', String(FPS), '-i', join(tmp, '%04d.png'), '-c:v', 'libwebp_anim', '-pix_fmt', 'yuva420p', '-quality', '40', '-compression_level', '4', '-loop', '0', join(out, 'city.webp')])
ff(['-i', put(0), '-c:v', 'libwebp', '-quality', '82', join(out, 'city-still.webp')])
writeFileSync(join(out, 'city.json'), JSON.stringify({ total: cal.totalContributions, days: days.filter((d) => d.count).length, until: days.at(-1).date }))
await sleep(500); for (const d of [tmp, prof]) try { rmSync(d, { recursive: true, force: true }) } catch {}
process.exit(0)
