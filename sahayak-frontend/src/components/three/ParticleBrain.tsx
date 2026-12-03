import { useEffect, useRef } from "react"

type Point = { x: number; y: number; z: number; hue: number; scale: number }

function inBrain(x: number, y: number, z: number) {
  const e = (x / 0.98) ** 2 + ((y - 0.12) / 0.86) ** 2 + (z / 1.18) ** 2
  if (e <= 1) {
    if (Math.abs(x) < 0.055 && z > -0.15) return false
    const fold = Math.sin(x * 13.5) * Math.cos(y * 11.2) * Math.sin(z * 12.4)
    return e > 0.58 || (e > 0.32 && fold > 0.28)
  }
  const cb = (x / 0.7) ** 2 + ((y + 0.78) / 0.4) ** 2 + ((z + 0.98) / 0.52) ** 2
  if (cb < 1) return true
  return Math.abs(x) < 0.2 && y < -0.5 && y > -1.45 && z < -0.05 && z > -0.62
}

function makePoints(): Point[] {
  const pts: Point[] = []
  let guard = 0
  while (pts.length < 1900 && guard < 80000) {
    guard += 1
    const x = (Math.random() - 0.5) * 2.3
    const y = (Math.random() - 0.5) * 2.9
    const z = (Math.random() - 0.5) * 2.8
    if (!inBrain(x, y, z)) continue
    const height = (y + 1.3) / 2.6
    const roll = Math.random()
    const hue = roll > 0.82
      ? 292 + Math.random() * 36
      : roll > 0.58
        ? 168 + Math.random() * 28
        : 38 + (1 - height) * 28 + Math.random() * 14
    pts.push({
      x, y, z,
      hue,
      scale: 0.65 + Math.random() * 1.6,
    })
  }
  return pts
}

export default function ParticleBrain() {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const ctx = canvas.getContext("2d")
    if (!ctx) return
    const pts = makePoints()
    const mouse = { x: 0.15, y: -0.05 }
    let frame = 0

    const onMove = (event: MouseEvent) => {
      const box = canvas.getBoundingClientRect()
      mouse.x = (event.clientX - box.left) / box.width - 0.5
      mouse.y = (event.clientY - box.top) / box.height - 0.5
    }
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.75)
      canvas.width = Math.max(1, canvas.clientWidth) * dpr
      canvas.height = Math.max(1, canvas.clientHeight) * dpr
    }
    resize()
    window.addEventListener("mousemove", onMove)
    window.addEventListener("resize", resize)

    const draw = (time: number) => {
      const w = canvas.width
      const h = canvas.height
      ctx.clearRect(0, 0, w, h)
      const yaw = time * 0.00018 + mouse.x * 0.7
      const pitch = mouse.y * 0.35
      const cy = Math.cos(yaw)
      const sy = Math.sin(yaw)
      const cp = Math.cos(pitch)
      const sp = Math.sin(pitch)
      const drawn = pts.map((p) => {
        const x1 = p.x * cy + p.z * sy
        const z1 = -p.x * sy + p.z * cy
        const y2 = p.y * cp - z1 * sp
        const z2 = p.y * sp + z1 * cp
        return { x: x1, y: y2, z: z2, hue: p.hue, scale: p.scale }
      })
      drawn.sort((a, b) => a.z - b.z)
      const scale = Math.min(w, h) * 0.34
      for (const p of drawn) {
        const depth = (p.z + 1.6) / 3.2
        const sx = w * 0.52 + p.x * scale
        const sy0 = h * 0.48 - p.y * scale
        const size = (2.2 + depth * 7.5) * p.scale * (w / 1400)
        ctx.save()
        ctx.translate(sx, sy0)
        ctx.rotate(p.hue)
        ctx.beginPath()
        ctx.moveTo(0, -size)
        ctx.lineTo(size * 0.86, size * 0.7)
        ctx.lineTo(-size * 0.86, size * 0.7)
        ctx.closePath()
        ctx.fillStyle = `hsla(${p.hue}, 88%, ${52 + depth * 18}%, ${0.55 + depth * 0.45})`
        ctx.fill()
        ctx.restore()
      }
      frame = requestAnimationFrame(draw)
    }
    frame = requestAnimationFrame(draw)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener("mousemove", onMove)
      window.removeEventListener("resize", resize)
    }
  }, [])

  return <canvas ref={ref} className="h-full w-full" />
}
