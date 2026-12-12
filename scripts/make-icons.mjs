import { deflateSync } from 'node:zlib'
import { mkdirSync, writeFileSync } from 'node:fs'

const outDir = new URL('../public/icons/', import.meta.url)
mkdirSync(outDir, { recursive: true })

const crcTable = new Uint32Array(256)
for (let n = 0; n < 256; n += 1) {
  let c = n
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  crcTable[n] = c >>> 0
}

function crc32(buffer) {
  let c = 0xffffffff
  for (const byte of buffer) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function chunk(type, data) {
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length, 0)
  const name = Buffer.from(type, 'ascii')
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(Buffer.concat([name, data])), 0)
  return Buffer.concat([length, name, data, crc])
}

function encodePng(width, height, rgba) {
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8
  ihdr[9] = 6
  const raw = Buffer.alloc((width * 4 + 1) * height)
  for (let y = 0; y < height; y += 1) {
    raw[y * (width * 4 + 1)] = 0
    rgba.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4)
  }
  return Buffer.concat([
    signature,
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0))
  ])
}

const GREEN = [22, 56, 22]
const CREAM = [250, 249, 244]
const LIGHT = [211, 252, 202]

function distanceToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax
  const dy = by - ay
  const lengthSq = dx * dx + dy * dy
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lengthSq))
  const cx = ax + t * dx
  const cy = ay + t * dy
  return Math.hypot(px - cx, py - cy)
}

function insideRoundedRect(x, y, radius) {
  const r = radius
  const dx = Math.max(r - x, 0, x - (1 - r))
  const dy = Math.max(r - y, 0, y - (1 - r))
  if (x < r && y < r) return Math.hypot(x - r, y - r) <= r
  if (x > 1 - r && y < r) return Math.hypot(x - (1 - r), y - r) <= r
  if (x < r && y > 1 - r) return Math.hypot(x - r, y - (1 - r)) <= r
  if (x > 1 - r && y > 1 - r) return Math.hypot(x - (1 - r), y - (1 - r)) <= r
  return dx === 0 && dy === 0
}

function paint(x, y, maskable) {
  const scale = maskable ? 0.78 : 1
  const cx = 0.5
  const cy = 0.5
  const sx = (x - cx) / scale + cx
  const sy = (y - cy) / scale + cy

  if (!maskable && !insideRoundedRect(x, y, 0.22)) return [0, 0, 0, 0]

  // sun top-right
  if (Math.hypot(sx - 0.71, sy - 0.27) <= 0.105) return [...CREAM, 255]

  // furrows bottom-left
  const furrows = [
    [0.17, 0.58, 0.58, 0.49],
    [0.17, 0.7, 0.66, 0.59],
    [0.17, 0.82, 0.58, 0.69]
  ]
  for (const [ax, ay, bx, by] of furrows) {
    if (distanceToSegment(sx, sy, ax, ay, bx, by) <= 0.035) return [...CREAM, 255]
  }

  // small sprout left of sun
  if (distanceToSegment(sx, sy, 0.47, 0.35, 0.47, 0.45) <= 0.018) return [...LIGHT, 255]
  if (Math.hypot(sx - 0.43, sy - 0.34) <= 0.045) return [...LIGHT, 255]
  if (Math.hypot(sx - 0.51, sy - 0.32) <= 0.045) return [...LIGHT, 255]

  return [...GREEN, 255]
}

function render(size, maskable = false) {
  const supersample = 3
  const rgba = Buffer.alloc(size * size * 4)
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      let r = 0
      let g = 0
      let b = 0
      let a = 0
      for (let sy = 0; sy < supersample; sy += 1) {
        for (let sx = 0; sx < supersample; sx += 1) {
          const px = (x + (sx + 0.5) / supersample) / size
          const py = (y + (sy + 0.5) / supersample) / size
          const [cr, cg, cb, ca] = paint(px, py, maskable)
          r += cr * ca
          g += cg * ca
          b += cb * ca
          a += ca
        }
      }
      const count = supersample * supersample
      const offset = (y * size + x) * 4
      if (a === 0) {
        rgba[offset + 3] = 0
      } else {
        rgba[offset] = Math.round(r / a)
        rgba[offset + 1] = Math.round(g / a)
        rgba[offset + 2] = Math.round(b / a)
        rgba[offset + 3] = Math.round(a / count)
      }
    }
  }
  return encodePng(size, size, rgba)
}

writeFileSync(new URL('icon-192.png', outDir), render(192))
writeFileSync(new URL('icon-512.png', outDir), render(512))
writeFileSync(new URL('maskable-512.png', outDir), render(512, true))
writeFileSync(new URL('apple-touch-icon.png', outDir), render(180))

const favicon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="112" fill="#163816"/>
  <circle cx="364" cy="138" r="54" fill="#FAF9F4"/>
  <g stroke="#FAF9F4" stroke-width="18" stroke-linecap="round">
    <path d="M87 297 297 251"/>
    <path d="M87 358 338 302"/>
    <path d="M87 420 297 353"/>
  </g>
  <g stroke="#D3FCCA" stroke-width="10" stroke-linecap="round">
    <path d="M241 179v52"/>
  </g>
  <ellipse cx="220" cy="175" rx="24" ry="13" fill="#D3FCCA" transform="rotate(-24 220 175)"/>
  <ellipse cx="261" cy="165" rx="24" ry="13" fill="#D3FCCA" transform="rotate(24 261 165)"/>
</svg>`
writeFileSync(new URL('../favicon.svg', outDir), favicon)

console.log('Icons generated')