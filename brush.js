// One unbroken brushstroke. It writes a name, then runs down the whole page,
// drawing as it goes, and only moves on when you scroll. The line is not an image:
// it is a ribbon of triangles, and the shader decides where ink pools, where the
// brush runs dry and how much colour it has picked up from the last thing it crossed.
{
  const root = document.documentElement
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
  const hero = document.getElementById('name')
  const paper = document.getElementById('paper')
  let dark = root.classList.contains('dark')
  const repaint = []      // whatever has to be drawn again when the paper changes colour

  /* ---------- The name, as one line ---------- */

  // Points the brush passes through. 0 is the baseline, 1 is the height of an "a".
  const NAME = [
    // a
    [1.02, 0.80], [0.72, 1.0], [0.30, 0.86], [0.04, 0.46], [0.16, 0.06], [0.52, 0.04], [0.86, 0.42], [1.06, 0.94],
    [1.00, 0.46], [1.08, 0.06], [1.36, 0.06],
    // g
    [1.80, 0.52], [2.28, 0.92], [2.02, 1.0], [1.66, 0.82], [1.46, 0.44], [1.58, 0.07], [1.92, 0.06], [2.22, 0.44], [2.42, 0.94],
    [2.34, 0.20], [2.20, -0.62], [1.90, -1.06], [1.56, -0.92], [1.66, -0.52], [2.16, -0.16], [2.66, 0.24],
    // n
    [2.96, 0.78], [3.10, 0.96], [3.10, 0.50], [3.05, 0.02], [3.18, 0.50], [3.46, 0.92], [3.72, 0.86], [3.74, 0.42], [3.80, 0.05], [4.06, 0.06],
    // i
    [4.32, 0.48], [4.50, 0.96], [4.44, 0.42], [4.52, 0.05], [4.78, 0.07],
    // s
    [5.10, 0.52], [5.36, 1.08], [5.42, 0.72], [5.60, 0.34], [5.46, 0.01], [5.12, 0.05], [5.42, -0.03], [5.86, 0.14],
    // h
    [6.24, 0.74], [6.56, 1.62], [6.52, 2.08], [6.32, 1.94], [6.24, 1.30], [6.20, 0.56], [6.16, 0.02], [6.30, 0.52], [6.58, 0.90], [6.84, 0.82], [6.86, 0.38], [6.94, 0.04], [7.24, 0.06],
  ]
  const LEFT = 0, RIGHT = 7.24, TOP = 2.12, BOTTOM = -1.1
  const DOT = [4.62, 1.46]
  const RED = '#d3381c', MOON = '#f1f4ff'

  /* ---------- Curves ---------- */

  // A smooth curve through every point, without the overshoot plain splines have.
  function curve(points, spacing) {
    const out = []
    const p = [points[0], ...points, points.at(-1)]
    for (let i = 1; i < p.length - 2; i++) {
      const [a, b, c, d] = [p[i - 1], p[i], p[i + 1], p[i + 2]]
      const gap = (u, v) => Math.max(Math.sqrt(Math.hypot(u[0] - v[0], u[1] - v[1])), 1e-3)
      const t1 = gap(a, b), t2 = t1 + gap(b, c), t3 = t2 + gap(c, d)
      const n = Math.max(2, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / spacing))
      for (let k = 0; k < n; k++) {
        const t = t1 + ((t2 - t1) * k) / n
        const mix = (u, v, s, e) => [0, 1].map((j) => (u[j] * (e - t) + v[j] * (t - s)) / (e - s))
        const A = mix(a, b, 0, t1), B = mix(b, c, t1, t2), C = mix(c, d, t2, t3)
        out.push(mix(mix(A, B, 0, t2), mix(B, C, t1, t3), t1, t2))
      }
    }
    out.push(points.at(-1))
    return out
  }

  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))
  const ease = (x) => { x = clamp(x); return x * x * (3 - 2 * x) }
  const toward = (a, b) => { const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / d, (b[1] - a[1]) / d] }
  const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)

  function smooth(values, radius) {
    let sum = 0
    const total = [0]
    for (const v of values) total.push((sum += v))
    return values.map((_, i) => {
      const a = Math.max(0, i - radius), b = Math.min(values.length, i + radius + 1)
      return (total[b] - total[a]) / (b - a)
    })
  }

  // The drawings are ordinary paths in the page, and the brush follows them. Reading
  // the few commands they use is about a hundred times faster than getPointAtLength.
  function trace(path) {
    const out = []
    let at, pull
    const draw = (a, b, to) => {
      const long = (Math.hypot(a[0] - at[0], a[1] - at[1]) + Math.hypot(b[0] - a[0], b[1] - a[1]) + Math.hypot(to[0] - b[0], to[1] - b[1]) + Math.hypot(to[0] - at[0], to[1] - at[1])) / 2
      const n = Math.max(1, Math.ceil(long / 4))
      for (let i = 1; i <= n; i++) {
        const t = i / n, u = 1 - t
        out.push([0, 1].map((j) => u * u * u * at[j] + 3 * u * u * t * a[j] + 3 * u * t * t * b[j] + t * t * t * to[j]))
      }
      at = to
      pull = b
    }
    const line = (to) => draw(at.map((v, j) => v + (to[j] - v) / 3), at.map((v, j) => v + ((to[j] - v) * 2) / 3), to)
    for (const [, command, rest] of path.getAttribute('d').matchAll(/([MLHCS])([^MLHCS]*)/g)) {
      const v = rest.match(/-?\d*\.?\d+/g).map(Number)
      if (command === 'M') out.push((at = v.splice(0, 2)))
      while (v.length) {
        if (command === 'C') draw(v.splice(0, 2), v.splice(0, 2), v.splice(0, 2))
        else if (command === 'S') draw([at[0] * 2 - pull[0], at[1] * 2 - pull[1]], v.splice(0, 2), v.splice(0, 2))
        else if (command === 'H') line([v.shift(), at[1]])
        else line(v.splice(0, 2))
      }
    }
    return out
  }

  /* ---------- The route ---------- */

  let stroke = null       // the whole line: vertices, length, where the name ends
  let head = 0            // how far the brush has travelled

  function build() {
    const page = { w: root.clientWidth, h: paper.parentElement.scrollHeight }
    const phone = page.w <= 760
    const box = hero.getBoundingClientRect(), topOfPage = box.top + scrollY
    const side = phone ? 14 : page.w * 0.05
    const unit = Math.min((page.w - side * 2) / (RIGHT - LEFT + 0.5), box.height / (TOP - BOTTOM + 0.25))
    const x0 = phone ? (page.w - (RIGHT - LEFT) * unit) / 2 : side + unit * 0.2
    const y0 = topOfPage + (TOP + 0.12) * unit
    const place = ([x, y]) => [x0 + x * unit, y0 - y * unit]
    const wide = phone ? 13 : Math.min(38, page.w * 0.024)

    // Every point carries how thin and how thick the line may get there, and
    // whether it is drawing (1) or sweeping from one drawing to the next (0).
    const points = [], thin = [], thick = [], fine = []
    const put = (p, lo, hi, f) => { points.push(p); thin.push(lo); thick.push(hi); fine.push(f) }
    const drawings = []

    for (const p of curve(NAME.map(place), 3)) put(p, unit * 0.05, unit * 0.165, 1)
    const named = points.length
    let going = toward(points.at(-3), points.at(-1))

    const words = [...document.querySelectorAll('.text > *')].map((el) => {
      const range = document.createRange()
      range.selectNodeContents(el)
      const r = range.getBoundingClientRect()
      return [r.left, r.top + scrollY, r.right, r.bottom + scrollY]
    })
    const room = wide * 1.3, clear = ([x, y]) => words.every((r) => x < r[0] - room || x > r[2] + room || y < r[1] - room || y > r[3] + room)

    // Sweep to a point and arrive there in a given direction.
    function bend(to, arrive) {
      const from = points.at(-1), far = Math.hypot(to[0] - from[0], to[1] - from[1])
      const turn = (1 - (going[0] * arrive[0] + going[1] * arrive[1])) / 2
      const pull = far * (0.36 + 0.28 * turn), run = Math.abs((to[0] - from[0]) * arrive[0] + (to[1] - from[1]) * arrive[1])
      const land = turn > 0.3 && turn < 0.7 ? clamp(run * 0.8, far * 0.24, pull) : pull
      const inside = (x, end) => (end < 0 || end > page.w ? x : clamp(x, Math.min(end, wide * 1.3), Math.max(end, page.w - wide * 1.3)))
      const a = [to[0] < 0 || to[0] > page.w ? from[0] + going[0] * pull : inside(from[0] + going[0] * pull, from[0]), from[1] + going[1] * pull]
      const b = [inside(to[0] - arrive[0] * land, to[0]), to[1] - arrive[1] * land]
      const n = Math.max(2, Math.ceil((far * 1.15) / 5))
      return Array.from({ length: n }, (_, i) => {
        const t = (i + 1) / n, u = 1 - t
        return [0, 1].map((j) => u * u * u * from[j] + 3 * u * u * t * a[j] + 3 * u * t * t * b[j] + t * t * t * to[j])
      })
    }
    function sweep(to, arrive, fat = wide * 0.8) {
      for (const p of bend(to, arrive)) put(p, fat, fat, 0)
      going = arrive
    }
    // Off the edge of the screen it just runs straight to where it comes back.
    function hop(to) {
      const from = points.at(-1), n = Math.max(1, Math.ceil(Math.abs(to[1] - from[1]) / 24))
      for (let i = 1; i <= n; i++) put([to[0], from[1] + ((to[1] - from[1]) * i) / n], wide * 0.8, wide * 0.8, 0)
    }

    const ways = [...document.querySelectorAll('.way')].filter((el) => el.getClientRects().length)
    let bottom = 0
    for (const [i, el] of ways.entries()) {
      const r = el.getBoundingClientRect(), top = r.top + scrollY, cx = r.left + r.width / 2, cy = top + r.height / 2
      const art = el.querySelector('.ink'), last = points.at(-1)
      const range = el.classList.contains('range'), out = page.w + 46
      const fromRight = last[0] > cx && !range                           // the mountains always climb to the right

      if (!art) {
        if (phone) {
          const [a, b] = fromRight || i === 0 ? [out, -46] : [-46, out], s = Math.sign(b - a)
          if (i === 0) sweep([out, last[1] + unit * 0.5], [1, 0.2])
          hop([a, top + r.height * 0.26])
          going = [s, 0.1]
          sweep([b, top + r.height * 0.7], [s, 0.25])
        } else if (el.classList.contains('under')) {
          // Turn down before the words, then pass beneath the practice sheet.
          sweep([last[0] + going[0] * page.w * 0.055, last[1] + page.w * 0.08], [0, 1])
          sweep([cx, cy], [-0.25, 0.97])
        } else {
          // Round the shoulder of the last letter first, so the turn is never tight.
          if (i === 0) sweep([Math.min(last[0] + unit * 0.5, page.w - wide * 1.2), last[1] + unit * 0.62], [-0.08, 1])
          sweep([cx, cy], [fromRight ? -0.3 : 0.2, 0.96])
        }
        bottom = top + r.height
        continue
      }

      // Turn the drawing round when the brush comes in from the right.
      el.classList.toggle('mirror', fromRight)
      const svg = art.ownerSVGElement, s = svg.parentElement.getBoundingClientRect(), v = svg.viewBox.baseVal
      const style = getComputedStyle(svg), w = parseFloat(style.width), h = parseFloat(style.height)
      const stretch = svg.preserveAspectRatio.baseVal.align === SVGPreserveAspectRatio.SVG_PRESERVEASPECTRATIO_NONE
      const fit = Math.min(w / v.width, h / v.height), sx = stretch ? w / v.width : fit, sy = stretch ? h / v.height : fit
      const mx = s.left + s.width / 2, my = top + parseFloat(getComputedStyle(el).paddingTop) + h / 2
      const flip = fromRight ? -1 : 1
      const line = trace(art).map(([x, y]) => [mx + (x - v.x - v.width / 2) * sx * flip, my + (y - v.y - v.height / 2) * sy])
      // A drawing that loops back to where it began can be left from there.
      const loop = !phone && 'loop' in el.dataset
      if (loop) {
        const near = line.map((p) => Math.hypot(p[0] - line[0][0], p[1] - line[0][1])), later = near.slice(near.length >> 1)
        line.length = near.length - later.length + later.indexOf(Math.min(...later)) + 1
      }
      const enter = toward(line[0], line[2]), leave = toward(line.at(-3), line.at(-1))
      const card = art.closest('section, footer').getBoundingClientRect().top + scrollY

      if (phone && !stretch) {
        const a = fromRight ? out : -46
        hop([a, line[0][1] - 10])
        going = [flip, 0]
      } else if (phone) {
        // Cross above the heading if the last drawing left on the wrong side.
        if (last[0] > cx) {
          hop([out, card + 14])
          going = [-1, 0.1]
          sweep([-46, card + 36], [-1, 0.1])
        }
        hop([-46, line[0][1]])
        going = [1, 0]
      } else if (last[0] < 0 || last[0] > page.w) {
        hop([last[0], line[0][1] - 60])
        going = [flip, 0.1]
      } else if (stretch) {
        // Wind down out of the last row and into the valley on the left.
        if (last[0] > page.w / 2) {
          sweep([page.w * 0.72, card - wide * 1.9], [-1, 0.08])
          sweep([page.w * 0.3, card + wide * 1.2], [-0.86, 0.5])
        } else {
          sweep([page.w * 0.24, card - wide * 1.6], [1, 0.12])
          sweep([page.w * 0.39, card + page.w * 0.05], [0, 1])
        }
        sweep([page.w * 0.055, top + r.height * 0.5], [0, 1])
      }
      // Curve into the drawing, unless it starts with a sharp corner: come at that straight.
      const aim = () => ('sharp' in el.dataset ? toward(points.at(-1), line[0]) : enter)
      // If the words are in the way, cross in the gap between two rows instead.
      if (!phone && !stretch && !bend(line[0], aim()).every(clear)) sweep([page.w / 2, Math.max((bottom + top) / 2, last[1] + 30)], toward([0, 0], [flip, 0.72]))
      sweep(line[0], aim())

      const weight = +el.dataset.weight || 1
      const lo = stretch ? wide * 0.26 : fit * (weight > 1 ? 2.1 * weight : 2.5), hi = stretch ? wide * 0.7 : fit * (weight > 1 ? 2.6 * weight : 6.4)
      const begin = points.length
      for (const p of line.slice(1)) put(p, lo, hi, weight > 1 ? 0.4 : 1)
      drawings.push({ a: begin, b: points.length - 1, paint: el.dataset.paint })
      going = loop ? [-flip * 0.2, 0.98] : leave
      if ((phone || stretch) && i < ways.length - 1) sweep([flip > 0 ? out : -46, points.at(-1)[1] + (phone ? 12 : 16)], [flip, 0.1], stretch ? lo * 1.6 : undefined)
      bottom = top + r.height
    }

    /* Width, wetness and colour along the whole line. */

    const down = [], length = [0]
    for (let i = 0; i < points.length; i++) {
      const a = points[Math.max(0, i - 1)], b = points[Math.min(points.length - 1, i + 1)]
      down.push(Math.max(0, (b[1] - a[1]) / (Math.hypot(b[0] - a[0], b[1] - a[1]) || 1)))
      if (i) length.push(length[i - 1] + Math.hypot(points[i][0] - a[0], points[i][1] - a[1]))
    }
    const nameEnd = length[named - 1], end = length.at(-1)
    const press = smooth(down, Math.round((unit * 0.14) / 3))
    const slow = phone ? 7 : 24
    const lows = smooth(thin, slow), highs = smooth(thick, slow), drawn = smooth(fine, slow), pictured = smooth(fine.map((f, i) => (i < named ? 0 : f)), slow)

    // The brush keeps the colour of the last thing it crossed until it wears off.
    const dips = [{ a: nameEnd, b: nameEnd, paint: dark ? MOON : RED }, ...drawings.map((d) => ({ a: length[d.a], b: length[d.b], paint: d.paint }))]
    dips.forEach((d, i) => { d.next = dips[i + 1]?.a ?? end; d.color = d.paint === 'all' ? [-1, -1, -1] : d.paint ? rgb(d.paint) : null })
    let dip = -1
    const colour = (s) => {
      while (dip < dips.length - 1 && s >= dips[dip + 1].a) dip++
      const d = dips[dip]
      if (!d?.color) return [0, 0, 0, 0]
      const full = d.b > d.a ? 0.3 : 0                                   // soaked up while drawing
      if (s < d.b) return [...d.color, full * ease((s - d.a) / (d.b - d.a))]
      return [...d.color, (full + (0.68 - full) * ease((s - d.b) / (phone ? 60 : full ? 160 : 300))) * Math.pow(1 - (s - d.b) / Math.max(1, d.next - d.b), 0.7)]
    }

    // Two edge vertices per sample. Where the brush turns sharply it pivots, so there
    // several samples share one point and fan the edge round the corner.
    const heading = (i) => Math.atan2(points[i + 1][1] - points[i][1], points[i + 1][0] - points[i][0])
    const verts = [], along = [], reach = []
    const fade = phone ? 300 : 620
    let furthest = 0
    for (let i = 0; i < points.length; i++) {
      const [x, y] = points[i], s = length[i], left = end - s
      let half = lows[i] + (highs[i] - lows[i]) * press[i]
      half *= 1 + (1 - drawn[i]) * (0.32 * Math.sin(s * 0.0031 + 1) + 0.14 * Math.sin(s * 0.0107))
      half *= Math.min(1, 0.55 + s / (unit * 0.5))                       // the brush lands
      if (left < fade) half *= 0.7 + 0.3 * (left / fade)                 // and lifts
      // 0 is soaked, 1 is nearly dry
      const spent = s / nameEnd
      let dry = i < named ? 0.08 + 0.4 * spent * spent + 0.14 * spent * (1 - press[i])
        : 0.5 + 0.1 * Math.max(0, 1 - (s - nameEnd) / 300) + 0.17 * Math.sin((s - nameEnd) * 0.0026) + 0.09 * Math.sin((s - nameEnd) * 0.0071)
      dry += (0.26 + 0.08 * Math.sin(s * 0.012) - dry) * pictured[i]
      if (left < fade) dry = Math.max(dry, 0.98 - 0.72 * (left / fade))
      const paint = colour(s)

      const from = heading(Math.max(0, i - 1)), to = heading(Math.min(points.length - 2, i))
      const turn = Math.atan2(Math.sin(to - from), Math.cos(to - from))
      const steps = Math.abs(turn) > 0.2 ? Math.ceil(Math.abs(turn) / 0.14) : 0
      furthest = Math.max(furthest, y)
      for (let j = 0; j <= steps; j++) {
        const angle = steps ? from + (turn * j) / steps : from + turn / 2
        const nx = -Math.sin(angle) * half, ny = Math.cos(angle) * half
        const facing = Math.abs(turn) > 0.8 ? angle : from + turn / 2, way = [Math.cos(facing), Math.sin(facing)]
        verts.push(x - nx, y - ny, s, -1, half, dry, ...paint, ...way, x + nx, y + ny, s, 1, half, dry, ...paint, ...way)
        along.push(s)
        reach.push(furthest)
      }
    }
    // On the indigo paper the ink turns white.
    const night = document.getElementById('path').getBoundingClientRect()
    stroke = { data: new Float32Array(verts), count: along.length * 2, length: along, reach, nameEnd, end, page, night: [night.top + scrollY, night.bottom + scrollY], dust: dark ? sprinkle(points, length, page) : new Float32Array() }

    const dot = document.getElementById('dot'), [dx, dy] = place(DOT)
    dot.style.cssText = `left:${dx}px;top:${dy}px;width:${unit * 0.42}px;height:${unit * 0.42}px`
  }

  // After dark the brush sheds gold dust as it goes, and there are a few stars, which fade
  // towards dawn at the foot of the page. None of it may fall on the words or the drawings.
  function sprinkle(points, length, page) {
    const out = []
    const busy = [...document.querySelectorAll('header a, header button, .text > *, .path h2, .path li > *, .turn-text > *, .about > *, .way svg [class]:not(.ink, .ridge), .sun')].map((el) => {
      const r = el.getBoundingClientRect()
      return [r.left - 10, r.top + scrollY - 8, r.right + 10, r.bottom + scrollY + 8]
    })
    const hills = document.querySelector('.range').getBoundingClientRect(), sky = hills.top + scrollY + hills.height * 0.3
    let seed = 7
    const any = () => (seed = (seed * 16807) % 2147483647) / 2147483647   // the same dust every time
    const bell = () => any() + any() + any() - 1.5
    const drop = (x, y, size, at, shine) => {
      if (x < 2 || x > page.w - 2 || busy.some((r) => x > r[0] && x < r[2] && y > r[1] && y < r[3])) return
      out.push(x, y, size, at, any() * 6.283, shine)
    }
    const spread = page.w <= 760 ? 45 : 110
    for (let i = 4; i < points.length - 4; i += 2) {
      const [x, y] = points[i], way = toward(points[i - 3], points[i + 3]), off = bell() * spread
      drop(x - way[1] * off + bell() * 20, y + way[0] * off + bell() * 20, any() < 0.05 ? 3 + any() * 4 : 0.8 + any() * any() * 2.4, length[i], 0.35 + any() * 0.5)
    }
    for (let i = (page.w * page.h) / 13000; i > 0; i--) {
      const x = any() * page.w, y = any() * page.h
      if (any() > (1 - y / page.h) * 4 || (y > sky && y < sky + hills.height)) continue
      drop(x, y, 0.7 + any() * any() * 1.6, -1e4, 0.2 + any() * 0.5)
    }
    return new Float32Array(out)
  }

  /* ---------- Ink ---------- */

  const FLOATS = 12
  const VERTEX = `#version 300 es
  in vec2 at; in vec4 ink; in vec4 paint; in vec2 way; uniform vec2 size; uniform float top;
  out float s; out float t; out float half_; out float dry; out float y; out vec4 pot; out vec2 dir;
  void main() {
    s = ink.x; t = ink.y; half_ = ink.z; dry = ink.w; y = at.y; pot = paint; dir = way;
    vec2 p = vec2(at.x, at.y - top) / size * 2. - 1.;
    gl_Position = vec4(p.x, -p.y, 0., 1.);
  }`
  const FRAGMENT = `#version 300 es
  precision highp float;
  in float s; in float t; in float half_; in float dry; in float y; in vec4 pot; in vec2 dir;
  uniform float head; uniform float fine; uniform vec2 night; uniform float gilt; uniform vec2 lamp; out vec4 color;
  const vec3 POTS[6] = vec3[6](vec3(.827,.22,.11), vec3(1.,.95,.86), vec3(.31,.71,.494), vec3(.153,.573,.765), vec3(.56,.5,.753), vec3(.933,.56,.66));
  float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  void main() {
    float across = t * half_;
    float round_ = half_ * (1. - sqrt(max(0., 1. - t * t)));
    float hair = noise(vec2(across * .5 + 40., 3.));
    float tip = head - s - round_ * .8 - hair * half_ * 1.5;           // bristles end unevenly
    float start = s - round_ * .7;
    if (tip < 0. || start < 0.) discard;
    float streak = noise(vec2(across * .36 + 70., s * .004)) * .5 + noise(vec2(across * fine + 9., s * .009)) * .35 + noise(vec2(across * .4 + 3., s * .03)) * .15;
    float patchy = noise(vec2(t * 1.6 + 5., s * .009));
    float thirst = dry * 1.12 + (patchy - .5) * .7 * smoothstep(.1, .5, dry) + pow(abs(t), 3.) * .3 * dry;
    thirst = min(thirst, mix(.8, 1.4, smoothstep(.8, .95, dry)));      // some hairs always carry through
    float wet = smoothstep(thirst - .1, thirst + .1, streak + .16 + .3 * (1. - dry));
    float wobble = (noise(vec2(s * .022, t > 0. ? 7. : 31.)) - .5) * .2 + (noise(vec2(s * .09, t > 0. ? 17. : 41.)) - .5) * .1 + (noise(vec2(s * .35, t > 0. ? 3. : 13.)) - .5) * .12 * dry;
    float edge = 1. - smoothstep(.9 - 1.2 / half_, .9 + .6 / half_, abs(t) + wobble);
    float pool = noise(vec2(across * .04 + 2., s * .006 + 8.)) * .6 + streak * .4;
    float light = smoothstep(.45, .95, pool) * .55;
    vec3 body = y > night.x && y < night.y ? mix(vec3(1.), vec3(.74, .8, .92), light) : mix(vec3(.082, .098, .114), vec3(.28, .31, .34), light);
    // Colour sits in some of the hairs, not in the ink as a whole.
    float grain = noise(vec2(across * .33 + 11., s * .0021 + 4.)) * .65 + noise(vec2(across * fine + 2., s * .005)) * .35;
    vec3 pigment = pot.r < 0. ? POTS[int(hash(vec2(floor(across * .3) + 50., 9.)) * 5.99)] : pot.rgb;
    // After dark the ink is gold. Every hair of it lies at its own angle, so each catches the light at its own moment.
    float lie = noise(vec2(across * fine * 1.3 + 21., s * .007)) * .6 + noise(vec2(across * .22 + 5., s * .004)) * .4 - .5;
    float off = dot(dir / max(length(dir), .01), lamp) + lie * 1.7;
    float sheen = exp(-off * off * 4.5);
    if (gilt > .5) {
      float leaf = smoothstep(.1, .8, streak * .55 + pool * .25 + sheen * .5);
      body = mix(vec3(.56, .36, .13), vec3(.93, .72, .34), leaf);
      body = mix(body, vec3(1., .95, .78), smoothstep(.3, 1., sheen) * .92);
      pigment *= .82 + .5 * sheen;
    }
    vec3 ink = mix(body, pigment, smoothstep(grain - .07, grain + .07, pot.a) * step(.001, pot.a));
    float a = wet * edge * min(1., tip * .8) * min(1., start * .8);
    color = vec4(ink * a, a);
  }`
  // Gold dust: specks, and now and then a square of leaf. Each has its own facet, and glints as the light goes by.
  const DUST_VERTEX = `#version 300 es
  in vec4 at; in vec2 facet; uniform vec2 size; uniform float top; uniform float scale; uniform float head; uniform float angle;
  out float glint; out float shown; out float turn; out float big;
  void main() {
    vec2 p = vec2(at.x, at.y - top) / size * 2. - 1.;
    gl_Position = vec4(p.x, -p.y, 0., 1.);
    gl_PointSize = at.z * scale * 1.5;
    big = at.z; turn = facet.x; shown = facet.y * smoothstep(0., 120., head - at.w);
    glint = pow(max(0., cos(facet.x * 3. + angle * 2.5)), 5.);
  }`
  const DUST_FRAGMENT = `#version 300 es
  precision highp float;
  in float glint; in float shown; in float turn; in float big; out vec4 color;
  void main() {
    vec2 p = gl_PointCoord * 2. - 1.;
    p = vec2(p.x * cos(turn) - p.y * sin(turn), p.x * sin(turn) + p.y * cos(turn));
    float far = big > 2.9 ? max(abs(p.x), abs(p.y)) * 1.5 : length(p);
    float a = (1. - smoothstep(.72, 1., far)) * min(1., shown + glint * .7 * step(.01, shown));
    color = vec4(mix(vec3(.87, .67, .33), vec3(1., .96, .82), glint) * a, a);
  }`

  function createInk() {
    const canvas = document.createElement('canvas')
    const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: true, preserveDrawingBuffer: true })
    if (!gl) return null
    // A shader program, the numbers it reads for each point, and a way to set its dials.
    function tool(vertex, fragment, floats, slots) {
      const program = gl.createProgram()
      for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
        const shader = gl.createShader(type)
        gl.shaderSource(shader, source)
        gl.compileShader(shader)
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) console.warn(gl.getShaderInfoLog(shader))
        gl.attachShader(program, shader)
      }
      gl.linkProgram(program)
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { console.warn(gl.getProgramInfoLog(program)); return null }
      const points = gl.createVertexArray(), buffer = gl.createBuffer(), dials = {}
      gl.bindVertexArray(points)
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
      for (const [name, size, offset] of slots) {
        const slot = gl.getAttribLocation(program, name)
        gl.enableVertexAttribArray(slot)
        gl.vertexAttribPointer(slot, size, gl.FLOAT, false, floats * 4, offset * 4)
      }
      return {
        load(data) { gl.bindBuffer(gl.ARRAY_BUFFER, buffer); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW) },
        draw(shape, count, values) {
          gl.useProgram(program)
          gl.bindVertexArray(points)
          for (const [name, value] of Object.entries(values)) {
            const dial = (dials[name] ??= gl.getUniformLocation(program, name))
            if (Array.isArray(value)) gl.uniform2f(dial, ...value)
            else gl.uniform1f(dial, value)
          }
          gl.drawArrays(shape, 0, count)
        },
      }
    }
    const line = tool(VERTEX, FRAGMENT, FLOATS, [['at', 2, 0], ['ink', 4, 2], ['paint', 4, 6], ['way', 2, 10]])
    const dust = tool(DUST_VERTEX, DUST_FRAGMENT, 6, [['at', 4, 0], ['facet', 2, 4]])
    if (!line || !dust) return null
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    return {
      load() { line.load(stroke.data); dust.load(stroke.dust) },
      paint(view, y, w, h, scale, light) {
        const W = Math.round(w * scale), H = Math.round(h * scale)
        if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H }
        gl.viewport(0, 0, W, H)
        gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT)
        const sheet = { size: [w, h], top: y, head }
        if (dark) dust.draw(gl.POINTS, stroke.dust.length / 6, { ...sheet, scale, angle: light })
        line.draw(gl.TRIANGLE_STRIP, stroke.count, { ...sheet, fine: 0.58 * scale, night: stroke.night, gilt: +dark, lamp: [Math.cos(light), Math.sin(light)] })
        const ctx = view.getContext('2d')
        if (view.width !== W || view.height !== H) { view.width = W; view.height = H } else ctx.clearRect(0, 0, W, H)
        ctx.drawImage(canvas, 0, 0)
      },
    }
  }

  /* ---------- Sheets of paper down the page ---------- */

  // The page is covered by sheets that scroll with it, so the line never lags.
  // Only sheets near the screen hold any pixels.
  const TALL = 640
  const ink = createInk()
  if (!ink) root.classList.add('flat')
  else {
    let sheets = [], lean = 0
    const scale = Math.min(devicePixelRatio || 1, innerWidth > 1100 ? 1.75 : 2)

    function layout() {
      build()
      ink.load()
      paper.replaceChildren()
      sheets = []
      for (let y = 0; y < stroke.page.h; y += TALL) {
        const view = document.createElement('canvas')
        const h = Math.min(TALL, stroke.page.h - y)
        view.width = view.height = 0
        view.style.cssText = `top:${y}px;height:${h}px`
        paper.append(view)
        sheets.push({ view, y, h, drawn: -1 })
      }
    }

    function paint() {
      // Gold catches the light differently as it moves past, so what is on screen is painted again.
      const light = calm ? 2 : 2 + scrollY * 0.0022 + lean + Math.min(1, head / stroke.nameEnd)
      for (const sheet of sheets) {
        const above = scrollY - sheet.y - sheet.h, below = sheet.y - scrollY - innerHeight
        if (above >= TALL || below >= TALL) {
          if (sheet.drawn >= 0) { sheet.view.width = sheet.view.height = 0; sheet.drawn = -1 }
        } else if (sheet.drawn < 0 || (dark && above < 0 && below < 0 && sheet.light !== light) || (sheet.drawn < head && touched(sheet))) {
          ink.paint(sheet.view, sheet.y, stroke.page.w, sheet.h, scale, light)
          sheet.drawn = head
          sheet.light = light
        }
      }
    }

    // Did the brush pass over this sheet since it was last painted?
    function touched(sheet) {
      const { length, data } = stroke, pad = 80
      for (let i = find(length, sheet.drawn - 200); i < length.length && length[i] <= head + 10; i++) {
        const y = data[i * 2 * FLOATS + 1]
        if (y > sheet.y - pad && y < sheet.y + sheet.h + pad) return true
      }
      sheet.drawn = head
      return false
    }
    // The first place in a rising list that is at least this big.
    function find(list, value) {
      let a = 0, b = list.length - 1
      while (a < b) { const m = (a + b) >> 1; if (list[m] < value) a = m + 1; else b = m }
      return a
    }

    // The brush keeps just ahead of the reader, and never goes backwards.
    function goal() {
      if (scrollY + innerHeight >= stroke.page.h - 40) return stroke.end + 200
      return Math.max(stroke.nameEnd, stroke.length[find(stroke.reach, scrollY + innerHeight * 0.82)])
    }

    let running = false, before = 0
    function move(now) {
      const dt = Math.min(0.05, (now - before) / 1000)
      before = now
      const target = goal()
      // Whatever is already off the top of the screen needn't be waited for.
      if (scrollY > 60) head = Math.max(head, stroke.length[find(stroke.reach, scrollY - 60)])
      if (head < target) {
        const writing = head < stroke.nameEnd
        const speed = writing ? stroke.nameEnd / 3.1 : Math.max(stroke.page.w * 0.5, (target - head) * 2.2)
        head = calm ? target : Math.min(target, head + speed * dt)
      }
      root.classList.toggle('dotted', head >= stroke.nameEnd)
      paint()
      if (head < target) requestAnimationFrame(move)
      else running = false
    }
    function wake() {
      if (running) return
      running = true
      before = performance.now()
      requestAnimationFrame(move)
    }

    layout()
    wake()
    repaint.push(() => { layout(); paint() })
    addEventListener('scroll', wake, { passive: true })
    addEventListener('pointermove', (e) => { if (dark && e.pointerType === 'mouse') { lean = e.clientX / innerWidth; wake() } }, { passive: true })

    // Text settling, fonts arriving or the window changing all move the route.
    // The page can keep its height while the gaps inside it shift, so compare those.
    const gaps = () => [root.clientWidth, paper.parentElement.scrollHeight, ...[...document.querySelectorAll('#name, .way')].map((el) => {
      const r = el.getBoundingClientRect()
      return Math.round(r.top + scrollY) + ':' + Math.round(r.height)
    })].join()
    let timer, known = gaps()
    function settle() {
      clearTimeout(timer)
      timer = setTimeout(() => {
        const now = gaps()
        if (now === known) return
        known = now
        const wrote = head >= stroke.nameEnd
        layout()
        if (wrote) head = Math.max(stroke.nameEnd, goal())
        wake()
      }, 120)
    }
    new ResizeObserver(settle).observe(paper.parentElement)
    document.fonts.ready.then(settle)
    document.fonts.addEventListener('loadingdone', settle)
  }

  /* ---------- Your turn ---------- */

  const sheet = document.getElementById('practice')
  if (sheet) {
    const ctx = sheet.getContext('2d')
    // The first pot is ink: black on white paper, gold on indigo.
    const first = document.querySelector('.pots input'), label = first.nextElementSibling
    const pot = () => { const picked = document.querySelector('.pots :checked'); return picked === first ? 'ink' : picked.value }
    const GOLD = ['#8f5f25', '#b98641', '#dfb05a', '#f4d48b', '#fff4d0']
    const gold = (lie, x, y) => { const off = (y * 0.9 - x * 0.4) / (Math.hypot(x, y) || 1) + (lie - 0.5) * 1.7; return GOLD[Math.round(4 * Math.exp(-off * off * 2.4))] }
    const mark = ([color, width, ax, ay, bx, by, lie]) => {
      ctx.strokeStyle = color !== 'ink' ? color : dark ? gold(lie, bx - ax, by - ay) : first.value
      ctx.lineWidth = width
      ctx.beginPath()
      ctx.moveTo(ax, ay)
      ctx.lineTo(bx, by)
      ctx.stroke()
    }
    let marks = []        // kept, so a drawing survives the paper changing colour
    const hairs = Array.from({ length: 110 }, () => {
      const r = Math.sqrt(Math.random()), a = Math.random() * 6.283
      return { x: r * Math.cos(a), y: r * Math.sin(a), thirst: Math.random(), size: 0.6 + Math.random() * 1.5, lie: Math.random(), color: pot() }
    })
    let last = null
    const fit = () => {
      const scale = Math.min(devicePixelRatio || 1, 2)
      sheet.width = sheet.clientWidth * scale; sheet.height = sheet.clientHeight * scale
      ctx.scale(scale, scale); ctx.lineCap = 'round'
      marks = []
      for (const hair of hairs) hair.color = pot()
    }
    const spot = (e) => { const r = sheet.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top, time: e.timeStamp } }
    // Slow strokes press down and stay wet. Fast ones skim and go dry.
    const press = (to) => {
      const far = Math.hypot(to.x - last.x, to.y - last.y), speed = last.speed + (far / Math.max(1, to.time - last.time) - last.speed) * 0.25
      last.gone += far
      const size = last.size + (Math.max(6, 24 - speed * 7) - last.size) * 0.25
      const dry = Math.min(0.92, last.gone / 1900 + speed * 0.14)
      // The hairs at the back of the brush pass over the ones in front.
      const lead = (hair) => hair.x * (to.x - last.x) + hair.y * (to.y - last.y)
      hairs.sort((a, b) => lead(b) - lead(a))
      for (const hair of hairs) {
        if (hair.thirst < dry) continue
        marks.push([hair.color, hair.size * (size / 9), last.x + hair.x * last.size, last.y + hair.y * last.size, to.x + hair.x * size, to.y + hair.y * size, hair.lie])
        mark(marks.at(-1))
      }
      last = { ...to, size, speed, gone: last.gone }
    }
    sheet.addEventListener('pointerdown', (e) => {
      sheet.setPointerCapture(e.pointerId)
      // A dip rarely covers every hair, so a little of the last colour comes along.
      for (const hair of hairs) if (Math.random() < 0.82) hair.color = pot()
      last = { ...spot(e), size: 8, speed: 0, gone: 0 }
      press({ ...spot(e), x: spot(e).x + 0.5 })
    })
    sheet.addEventListener('pointermove', (e) => { if (last && sheet.hasPointerCapture(e.pointerId)) for (const p of e.getCoalescedEvents?.() ?? [e]) press(spot(p)) })
    for (const type of ['pointerup', 'pointercancel']) sheet.addEventListener(type, () => { last = null })
    document.getElementById('fresh').addEventListener('click', fit)
    const relabel = () => { label.textContent = dark ? 'Gold' : 'Black' }
    relabel()
    repaint.push(() => { relabel(); ctx.clearRect(0, 0, sheet.width, sheet.height); marks.forEach(mark) })
    let across = 0
    new ResizeObserver(() => { if (sheet.clientWidth !== across) { across = sheet.clientWidth; fit() } }).observe(sheet)
  }

  /* ---------- Day and night ---------- */

  // Light, unless the visitor has pressed the button. Their choice is remembered.
  const button = document.getElementById('theme')
  button.setAttribute('aria-pressed', dark)
  button.addEventListener('click', () => {
    const change = () => {
      dark = !dark
      root.classList.toggle('dark', dark)
      button.setAttribute('aria-pressed', dark)
      document.querySelector('[name=theme-color]').content = dark ? '#060a1c' : '#ffffff'
      for (const again of repaint) again()
    }
    try { localStorage.setItem('theme', dark ? 'light' : 'dark') } catch {}
    if (calm || !document.startViewTransition) change()
    else document.startViewTransition(change)                            // the new page is brushed over the old one
  })

  /* ---------- Contact ---------- */

  const copy = document.getElementById('copy'), address = document.getElementById('address')
  copy?.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(address.textContent)
      copy.textContent = 'Address copied'
    } catch {
      getSelection().selectAllChildren(address)
      copy.textContent = 'Selected, press copy'
    }
    setTimeout(() => { copy.textContent = 'Copy address' }, 2500)
  })
}
