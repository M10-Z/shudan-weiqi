import { forwardRef, memo, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent, PointerEvent } from 'react'
import { BLACK, columnName, groupAt, neighborsFor, pointName, starPoints } from '@shudan/go-engine'
import type { BoardSize, Color, Game, Influence } from '@shudan/go-engine'

export type Material = 'kaya' | 'bamboo' | 'paper' | 'walnut'
export type Theme = 'paper' | 'celadon' | 'night'
export type MoveNumbers = 0 | 1 | 5 | 'all'
export type BoardMarkKind = 'circle' | 'triangle' | 'cross' | 'square' | 'liberty' | 'target' | 'wrong'
export interface BoardMark {
  point: number
  kind: BoardMarkKind
  label?: string
  color?: string
}
export interface GoBoardHandle {
  exportPng: (filename?: string) => void
}

interface Props {
  game: Game
  material: Material
  theme: Theme
  coordinates: boolean
  numbers: MoveNumbers
  influence: Influence | null
  hint: number | null
  mode: 'play' | 'scoring' | 'look'
  onPoint: (point: number) => void
  legal: (point: number) => boolean
  marks?: readonly BoardMark[]
  showAtari?: boolean
  pendingPoint?: number | null
  onHoverChange?: (point: number | null) => void
}

const grainCache = new Map<string, HTMLCanvasElement>()
const palette: Record<Theme, Record<Material, [string, string]>> = {
  paper: {
    kaya: ['#e5be84', '#ce9c5e'],
    bamboo: ['#c8ca9b', '#a6ad75'],
    paper: ['#efe6d0', '#dfd0b0'],
    walnut: ['#9a724d', '#7a5637'],
  },
  celadon: {
    kaya: ['#e0bc85', '#c89b60'],
    bamboo: ['#c3cbb1', '#9fac8a'],
    paper: ['#e7ece2', '#d2dbc9'],
    walnut: ['#8b694d', '#6d4e36'],
  },
  night: {
    kaya: ['#a0764a', '#7f5836'],
    bamboo: ['#858c68', '#606846'],
    paper: ['#a7977e', '#86755b'],
    walnut: ['#684e39', '#4d3726'],
  },
}

function grain(material: Material, theme: Theme) {
  const key = material + ':' + theme
  const saved = grainCache.get(key)
  if (saved) return saved
  const layer = document.createElement('canvas')
  layer.width = layer.height = 640
  const ctx = layer.getContext('2d')!
  const [a, b] = palette[theme][material]
  const fill = ctx.createLinearGradient(0, 0, 640, 690)
  fill.addColorStop(0, a)
  fill.addColorStop(1, b)
  ctx.fillStyle = fill
  ctx.fillRect(0, 0, 640, 640)
  let seed = 14017
  function noise() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const pixels = ctx.getImageData(0, 0, 640, 640)
  const { data } = pixels
  for (let y = 0; y < 640; y++) {
    for (let x = 0; x < 640; x++) {
      const at = 4 * (y * 640 + x)
      const line = material === 'bamboo' ? x : y
      const cross = material === 'bamboo' ? y : x
      const perturbation = Math.sin(cross / 130 + line / 75) * 3 + Math.sin(cross / 60) * 1.3
      const vein = material === 'paper'
        ? 0
        : Math.sin((line + perturbation) * 0.9) * (material === 'walnut' ? 2.1 : 1.6)
          + Math.sin((line + perturbation) * 0.23) * (material === 'walnut' ? 1.5 : 1.1)
          + Math.pow(Math.sin((line + perturbation) * 0.053), 10) * (material === 'bamboo' ? -8 : material === 'walnut' ? -5.5 : -3)
      const fleck = vein + (noise() - 0.5) * (material === 'paper' ? 8 : 5)
      data[at] = Math.max(0, Math.min(255, data[at] + fleck))
      data[at + 1] = Math.max(0, Math.min(255, data[at + 1] + fleck))
      data[at + 2] = Math.max(0, Math.min(255, data[at + 2] + fleck))
    }
  }
  ctx.putImageData(pixels, 0, 0)
  const vignette = ctx.createRadialGradient(320, 320, 190, 320, 320, 460)
  vignette.addColorStop(0, 'rgba(0,0,0,0)')
  vignette.addColorStop(1, theme === 'night' ? 'rgba(0,0,0,0.22)' : 'rgba(42,26,10,0.09)')
  ctx.fillStyle = vignette
  ctx.fillRect(0, 0, 640, 640)
  grainCache.set(key, layer)
  return layer
}

function geometry(width: number, count: BoardSize) {
  const inset = width * (count === 19 ? 0.054 : 0.075)
  return { inset, spacing: (width - 2 * inset) / (count - 1) }
}

function drawStone(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: Color, opacity = 1) {
  ctx.save()
  ctx.globalAlpha = opacity
  ctx.shadowColor = color === BLACK ? '#1a130870' : '#24180c58'
  ctx.shadowBlur = r * 0.31
  ctx.shadowOffsetX = r * 0.07
  ctx.shadowOffsetY = r * 0.17
  const gradient = ctx.createRadialGradient(x - r * 0.36, y - r * 0.4, r * 0.06, x + r * 0.1, y + r * 0.13, r * 1.05)
  if (color === BLACK) {
    gradient.addColorStop(0, '#6a655e')
    gradient.addColorStop(0.42, '#2d2a27')
    gradient.addColorStop(0.84, '#171615')
    gradient.addColorStop(1, '#0c0b0a')
  } else {
    gradient.addColorStop(0, '#fffefa')
    gradient.addColorStop(0.6, '#f3efe5')
    gradient.addColorStop(0.86, '#dfd8c9')
    gradient.addColorStop(1, '#b5aa97')
  }
  ctx.beginPath()
  ctx.arc(x, y, r, 0, 2 * Math.PI)
  ctx.fillStyle = gradient
  ctx.fill()
  ctx.shadowColor = 'transparent'
  if (color !== BLACK && r > 7) {
    ctx.save()
    ctx.beginPath()
    ctx.arc(x, y, r * 0.92, 0, Math.PI * 2)
    ctx.clip()
    ctx.strokeStyle = 'rgba(182, 168, 144, 0.22)'
    ctx.lineWidth = Math.max(0.5, r * 0.045)
    for (const shift of [-0.28, 0.05, 0.36]) {
      ctx.beginPath()
      ctx.arc(x + r * 0.65, y + r * 0.65, r * (0.95 + shift), Math.PI * 0.96, Math.PI * 1.54)
      ctx.stroke()
    }
    ctx.restore()
  }
  ctx.lineWidth = Math.max(0.6, r * 0.048)
  ctx.strokeStyle = color === BLACK ? '#0e0c0ab8' : '#7b6b5064'
  ctx.stroke()
  ctx.restore()
}

function drawRoundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, radius: number) {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, radius)
}

function displayNumbers(game: Game) {
  const stamps = new Map<number, number>()
  let turn = 0
  for (const [index, step] of game.steps.entries()) {
    if ('edit' in step) {
      for (const point of [...step.edit.black, ...step.edit.white, ...step.edit.clear]) stamps.delete(point)
    } else {
      const move = game.moves[turn++]
      for (const capture of move.captures) stamps.delete(capture)
      if (move.point !== null) stamps.set(move.point, turn)
    }
    if (!game.frames[index + 1]) break
  }
  return stamps
}

function findAtariPoints(board: Uint8Array, size: BoardSize): Set<number> {
  const result = new Set<number>()
  const visited = new Uint8Array(board.length)
  const neighbors = neighborsFor(size)
  for (let p = 0; p < board.length; p++) {
    if (!board[p] || visited[p]) continue
    const group = groupAt(board, p, neighbors)
    for (const s of group.stones) visited[s] = 1
    if (group.liberties.length === 1) {
      for (const s of group.stones) result.add(s)
    }
  }
  return result
}

function drawMark(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  mark: BoardMark,
  stone: Color | 0,
  theme: Theme,
) {
  const defaultColor = mark.color ?? (
    mark.kind === 'liberty' || mark.kind === 'target'
      ? (stone === BLACK ? '#8ad2b3' : '#2b6a55')
      : mark.kind === 'wrong'
        ? (stone === BLACK ? '#f79784' : '#b83c2a')
        : stone === BLACK
          ? '#f8f2e4'
          : stone
            ? '#231f1b'
            : theme === 'night'
              ? '#f3eadc'
              : '#9b3525'
  )
  ctx.save()
  ctx.strokeStyle = defaultColor
  ctx.fillStyle = defaultColor
  ctx.lineWidth = Math.max(1.4, r * 0.14)
  if (mark.kind === 'liberty') {
    ctx.globalAlpha = 0.92
    ctx.beginPath()
    ctx.arc(x, y, Math.max(3, r * 0.24), 0, Math.PI * 2)
    ctx.fill()
    ctx.lineWidth = Math.max(1.2, r * 0.1)
    ctx.globalAlpha = 0.45
    ctx.beginPath()
    ctx.arc(x, y, Math.max(5, r * 0.44), 0, Math.PI * 2)
    ctx.stroke()
  } else if (mark.kind === 'target') {
    ctx.lineWidth = Math.max(1.8, r * 0.16)
    ctx.beginPath()
    ctx.arc(x, y, r * 0.46, 0, Math.PI * 2)
    ctx.stroke()
    ctx.globalAlpha = 0.22
    ctx.fill()
  } else if (mark.kind === 'circle') {
    ctx.beginPath()
    ctx.arc(x, y, r * 0.44, 0, Math.PI * 2)
    ctx.stroke()
  } else if (mark.kind === 'triangle') {
    const s = r * 0.48
    ctx.beginPath()
    ctx.moveTo(x, y - s * 0.95)
    ctx.lineTo(x + s * 0.86, y + s * 0.62)
    ctx.lineTo(x - s * 0.86, y + s * 0.62)
    ctx.closePath()
    ctx.stroke()
  } else if (mark.kind === 'square') {
    const s = r * 0.42
    ctx.strokeRect(x - s, y - s, s * 2, s * 2)
  } else if (mark.kind === 'cross' || mark.kind === 'wrong') {
    const d = r * 0.36
    ctx.beginPath()
    ctx.moveTo(x - d, y - d)
    ctx.lineTo(x + d, y + d)
    ctx.moveTo(x + d, y - d)
    ctx.lineTo(x - d, y + d)
    ctx.stroke()
  }
  if (mark.label) {
    if (!stone) {
      ctx.globalAlpha = 0.86
      ctx.fillStyle = theme === 'night' ? '#201c17' : '#f9f4ea'
      ctx.beginPath()
      ctx.arc(x, y, r * 0.48, 0, Math.PI * 2)
      ctx.fill()
      ctx.globalAlpha = 1
      ctx.fillStyle = defaultColor
    }
    ctx.font = '700 ' + Math.max(9, r * 0.78) + 'px "Noto Sans SC", "Segoe UI", sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(mark.label, x, y + r * 0.04)
  }
  ctx.restore()
}

export const GoBoard = memo(forwardRef<GoBoardHandle, Props>(function GoBoard(props, ref) {
  const {
    game, material, theme, coordinates, influence, hint, numbers, mode, legal, onPoint,
    marks, showAtari = false, pendingPoint = null, onHoverChange,
  } = props
  const canvas = useRef<HTMLCanvasElement>(null)
  const [surface, setSurface] = useState({ width: 0, dpr: 1 })
  const [hover, setHover] = useState<number | null>(null)
  const [focus, setFocus] = useState<number | null>(null)
  const [dropAnim, setDropAnim] = useState<{ point: number; progress: number } | null>(null)
  const prevMovesRef = useRef<{ count: number; size: BoardSize; lastPoint: number | null }>({
    count: game.moves.length,
    size: game.config.size,
    lastPoint: game.moves.at(-1)?.point ?? null,
  })
  const count = game.config.size
  const row = Math.floor(count / 2)
  const keyboardPoint = focus !== null && focus < count ** 2 ? focus : row * (count + 1)
  const visualHover = hover !== null && hover < count ** 2 ? hover : null
  const stones = game.position.board
  const numberMap = useMemo(() => displayNumbers(game), [game])
  const stars = useMemo(() => starPoints(count), [count])
  const atariSet = useMemo(() => showAtari ? findAtariPoints(stones, count) : null, [showAtari, stones, count])

  useEffect(() => {
    onHoverChange?.(visualHover)
  }, [visualHover, onHoverChange])

  useEffect(() => {
    const prev = prevMovesRef.current
    const last = game.moves.at(-1)?.point ?? null
    const reduced = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const shouldAnimate = !reduced
      && prev.size === game.config.size
      && game.moves.length === prev.count + 1
      && last !== null
      && last !== prev.lastPoint
    prevMovesRef.current = { count: game.moves.length, size: game.config.size, lastPoint: last }
    if (!shouldAnimate || last === null) { setDropAnim(null); return }
    let raf = 0
    const start = performance.now()
    const duration = 260
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration)
      setDropAnim(progress < 1 ? { point: last, progress } : null)
      if (progress < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [game.moves, game.config.size])

  useLayoutEffect(() => {
    const element = canvas.current!
    let query: MediaQueryList | undefined
    const read = () => {
      const width = element.getBoundingClientRect().width
      const dpr = window.devicePixelRatio || 1
      setSurface(previous => previous.width === width && previous.dpr === dpr ? previous : { width, dpr })
    }
    const trackDpr = () => {
      query?.removeEventListener('change', trackDpr)
      query = matchMedia('(resolution: ' + window.devicePixelRatio + 'dppx)')
      query.addEventListener('change', trackDpr)
      read()
    }
    const observer = new ResizeObserver(read)
    observer.observe(element)
    trackDpr()
    return () => { observer.disconnect(); query?.removeEventListener('change', trackDpr) }
  }, [])

  const drawBoard = useCallback((element: HTMLCanvasElement, width: number, dpr: number, exporting = false) => {
    if (!width) return
    const hoverPoint = exporting ? null : visualHover
    const focusPoint = exporting ? null : focus
    const queuedPoint = exporting ? null : pendingPoint
    const animation = exporting ? null : dropAnim
    const realWidth = Math.round(width * dpr)
    if (element.width !== realWidth) element.width = element.height = realWidth
    const ctx = element.getContext('2d')!
    ctx.setTransform(realWidth / width, 0, 0, realWidth / width, 0, 0)
    ctx.drawImage(grain(material, theme), 0, 0, width, width)
    const { inset, spacing } = geometry(width, count)
    const end = width - inset
    const pointX = (point: number) => inset + (point % count) * spacing
    const pointY = (point: number) => inset + Math.floor(point / count) * spacing
    const walnutDark = material === 'walnut'
    const ink = walnutDark
      ? (theme === 'night' ? '#1c130cd8' : '#2a1c10d4')
      : (theme === 'night' ? '#2c2017dc' : '#4a3b29d0')
    const coordInk = walnutDark
      ? (theme === 'night' ? '#e7d7c0b8' : '#f4e7d2d4')
      : (theme === 'night' ? '#2c2017cc' : '#4f3f2dc4')
    const activeCoord = walnutDark ? '#ffbe9c' : '#b53d29'

    if (influence) {
      for (let point = 0; point < stones.length; point++) {
        const strength = influence.values[point]
        if (stones[point] || Math.abs(strength) < 0.08) continue
        ctx.fillStyle = strength > 0 ? '#232020' : '#fffdf6'
        ctx.globalAlpha = Math.min(0.68, Math.abs(strength) * 0.92)
        const box = spacing * 0.44
        drawRoundedRect(ctx, pointX(point) - box / 2, pointY(point) - box / 2, box, box, box * 0.28)
        ctx.fill()
      }
      ctx.globalAlpha = 1
    }

    const baseLine = Math.max(0.85, width / 840)
    ctx.strokeStyle = ink
    ctx.lineWidth = baseLine
    ctx.beginPath()
    for (let n = 0; n < count; n++) {
      const at = inset + n * spacing
      ctx.moveTo(at, inset); ctx.lineTo(at, end)
      ctx.moveTo(inset, at); ctx.lineTo(end, at)
    }
    ctx.stroke()
    ctx.lineWidth = baseLine * 1.55
    ctx.strokeRect(inset, inset, end - inset, end - inset)

    ctx.fillStyle = ink
    for (const point of stars) {
      ctx.beginPath()
      ctx.arc(pointX(point), pointY(point), Math.max(1.6, Math.min(3.6, spacing * 0.102)), 0, Math.PI * 2)
      ctx.fill()
    }

    const activePoint = hoverPoint ?? (focusPoint !== null ? keyboardPoint : null)
    const activeCol = activePoint !== null ? activePoint % count : -1
    const activeRow = activePoint !== null ? Math.floor(activePoint / count) : -1
    if (coordinates) {
      const fontSize = Math.max(9, Math.min(13, inset * 0.43))
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      for (let n = 0; n < count; n++) {
        const offset = inset + n * spacing
        const edge = inset * 0.43
        const isCol = n === activeCol
        const isRow = n === activeRow
        ctx.font = (isCol ? '700 ' : '550 ') + fontSize + 'px "Noto Sans SC", "Segoe UI", sans-serif'
        ctx.fillStyle = isCol ? activeCoord : coordInk
        ctx.fillText(columnName(n), offset, edge)
        ctx.fillText(columnName(n), offset, width - edge)
        ctx.font = (isRow ? '700 ' : '550 ') + fontSize + 'px "Noto Sans SC", "Segoe UI", sans-serif'
        ctx.fillStyle = isRow ? activeCoord : coordInk
        ctx.fillText(String(count - n), edge, offset)
        ctx.fillText(String(count - n), width - edge, offset)
      }
    }

    const radius = spacing * 0.463
    const ring = (x: number, y: number, r: number, color: string, lw = Math.max(1.3, r * 0.15)) => {
      ctx.beginPath()
      ctx.arc(x, y, r, 0, Math.PI * 2)
      ctx.strokeStyle = color
      ctx.lineWidth = lw
      ctx.stroke()
    }
    const last = game.moves.at(-1)?.point
    for (let point = 0; point < stones.length; point++) {
      const color = stones[point] as Color
      const x = pointX(point)
      const y = pointY(point)
      if (game.neutral.has(point)) ring(x, y, radius * 0.26, '#396b58db')
      if (!color) continue
      const dead = game.dead.has(point)
      const animScale = animation && animation.point === point ? 1 + (1 - animation.progress) * 0.08 : 1
      drawStone(ctx, x, y, radius * animScale, color, dead ? 0.46 : 1)
      if (animation && animation.point === point) {
        ctx.save()
        ctx.globalAlpha = (1 - animation.progress) * 0.45
        ring(x, y, radius * (0.95 + animation.progress * 0.45), color === BLACK ? '#f2987e' : '#b53d29', 1.4)
        ctx.restore()
      }
      if (dead) {
        ctx.strokeStyle = '#b53d29'
        ctx.lineWidth = Math.max(1.5, radius * 0.13)
        const d = radius * 0.37
        ctx.beginPath()
        ctx.moveTo(x - d, y - d); ctx.lineTo(x + d, y + d)
        ctx.moveTo(x + d, y - d); ctx.lineTo(x - d, y + d)
        ctx.stroke()
        continue
      }
      const turn = numberMap.get(point)
      if (turn && (numbers === 'all' || numbers > game.moves.length - turn)) {
        ctx.font = '650 ' + Math.max(8, radius * 0.8) + 'px "Noto Sans SC", "Segoe UI", sans-serif'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillStyle = last === point ? (color === BLACK ? '#ffb098' : '#a73121') : color === BLACK ? '#f9f4e7' : '#26211c'
        ctx.fillText(String(turn), x, y + radius * 0.04)
      } else if (last === point && turn === game.moves.length) {
        ring(x, y, radius * 0.31, color === BLACK ? '#f69178' : '#b53d29')
      }
      if (atariSet?.has(point)) {
        ctx.save()
        ctx.fillStyle = color === BLACK ? '#f2a452' : '#d6562e'
        ctx.beginPath()
        const numbered = turn && (numbers === 'all' || numbers > game.moves.length - turn)
        ctx.arc(x + (numbered ? radius * 0.58 : 0), y + (numbered ? radius * 0.52 : 0), Math.max(2.2, radius * 0.16), 0, Math.PI * 2)
        ctx.fill()
        ctx.restore()
      }
    }

    if (marks?.length) {
      for (const mark of marks) {
        if (mark.point < 0 || mark.point >= stones.length) continue
        drawMark(ctx, pointX(mark.point), pointY(mark.point), radius, mark, stones[mark.point] as Color | 0, theme)
      }
    }

    if (queuedPoint !== null && queuedPoint >= 0 && queuedPoint < stones.length && mode === 'play' && legal(queuedPoint)) {
      const px = pointX(queuedPoint)
      const py = pointY(queuedPoint)
      drawStone(ctx, px, py, radius, game.position.toPlay, 0.72)
      ctx.save()
      ctx.setLineDash([Math.max(3, radius * 0.24), Math.max(2, radius * 0.16)])
      ring(px, py, radius * 1.12, '#b53d29', Math.max(1.6, radius * 0.12))
      ctx.restore()
    } else if (hoverPoint !== null && mode === 'play' && legal(hoverPoint)) {
      drawStone(ctx, pointX(hoverPoint), pointY(hoverPoint), radius, game.position.toPlay, 0.46)
    }

    if (hint !== null && hint >= 0 && hint < stones.length) {
      ring(pointX(hint), pointY(hint), radius * 0.46, '#2f6b56', Math.max(1.8, radius * 0.16))
    }
    if (focusPoint !== null) ring(pointX(keyboardPoint), pointY(keyboardPoint), radius * 0.79, '#b53d29')
  }, [material, theme, count, coordinates, influence, stones, stars, game, numberMap,
    numbers, legal, visualHover, mode, hint, focus, keyboardPoint, marks, atariSet, pendingPoint, dropAnim])

  useLayoutEffect(() => { drawBoard(canvas.current!, surface.width, surface.dpr) }, [drawBoard, surface])

  useImperativeHandle(ref, () => ({
    exportPng(filename = '手谈棋盘') {
      const snapshot = document.createElement('canvas')
      drawBoard(snapshot, Math.max(surface.width, 640), 3, true)
      snapshot.toBlob(blob => {
        if (!blob) return
        const url = URL.createObjectURL(blob)
        const anchor = document.createElement('a')
        anchor.href = url
        anchor.download = filename + '.png'
        anchor.click()
        setTimeout(() => URL.revokeObjectURL(url), 15_000)
      }, 'image/png')
    },
  }), [drawBoard, surface.width])

  function fromPointer(event: PointerEvent<HTMLCanvasElement>) {
    const rect = event.currentTarget.getBoundingClientRect()
    const { inset, spacing } = geometry(rect.width, count)
    const rawX = (event.clientX - rect.left - inset) / spacing
    const rawY = (event.clientY - rect.top - inset) / spacing
    const x = Math.round(rawX)
    const y = Math.round(rawY)
    if (x >= 0 && x < count && y >= 0 && y < count && Math.hypot(rawX - x, rawY - y) <= 0.65) return y * count + x
    return null
  }

  function key(event: KeyboardEvent<HTMLCanvasElement>) {
    const x = keyboardPoint % count
    const y = Math.floor(keyboardPoint / count)
    const points: Record<string, number> = {
      ArrowUp: Math.max(0, y - 1) * count + x, ArrowDown: Math.min(count - 1, y + 1) * count + x,
      ArrowLeft: y * count + Math.max(0, x - 1), ArrowRight: y * count + Math.min(count - 1, x + 1),
    }
    if (mode === 'look' && (event.key === ' ' || event.key === 'ArrowLeft' || event.key === 'ArrowRight')) return
    if (points[event.key] !== undefined) {
      event.preventDefault(); event.stopPropagation(); setFocus(points[event.key])
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      if (mode !== 'look') onPoint(keyboardPoint)
    }
  }

  return <div className="board-frame" data-material={material}>
    <canvas ref={canvas} className={'go-board go-board--' + mode} role="application" tabIndex={0}
      aria-label={count + ' 路围棋棋盘，方向键选点，回车落子或标记；当前 ' + pointName(keyboardPoint, count)}
      onFocus={event => { if (event.currentTarget.matches(':focus-visible')) setFocus(keyboardPoint) }}
      onBlur={() => setFocus(null)} onKeyDown={key}
      onPointerMove={event => { if (event.pointerType !== 'touch') setHover(fromPointer(event)) }}
      onPointerLeave={() => setHover(null)}
      onPointerUp={event => {
        if (!event.isPrimary || event.button !== 0 || mode === 'look') return
        const point = fromPointer(event)
        if (point !== null) onPoint(point)
      }} />
  </div>
}))
