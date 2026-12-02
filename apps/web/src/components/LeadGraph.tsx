import { memo, useId, useMemo } from 'react'
import { estimateInfluence } from '@shudan/go-engine'
import type { Game, Position } from '@shudan/go-engine'

const WIDTH = 320
const HEIGHT = 92
const EDGE = 6
const BASELINE = HEIGHT / 2
const LIMIT = 60
const format = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 1 })

function sampleIndices(last: number, cursor: number) {
  if (last < LIMIT) return Array.from({ length: last + 1 }, (_, index) => index)
  const indices = new Set([0, last, cursor])
  const intervals = LIMIT - 2
  for (let i = 1; i < intervals; i++) indices.add(Math.round(i * last / intervals))
  return [...indices].sort((a, b) => a - b)
}

export const LeadGraph = memo(function LeadGraph({ game, cursor, select, locked = false }: {
  game: Game; cursor: number; select: (index: number) => void; locked?: boolean
}) {
  const id = useId()
  const { config, frames } = game
  const cache = useMemo(() => new WeakMap<Position, number>(), [config])
  const last = frames.length - 1
  const current = Math.max(0, Math.min(last, cursor))
  const x = (index: number) => EDGE + (WIDTH - 2 * EDGE) * index / Math.max(1, last)
  const data = sampleIndices(last, current).map(index => {
    const frame = frames[index]
    let lead = cache.get(frame)
    if (lead === undefined) {
      lead = estimateInfluence(frame, config).lead
      cache.set(frame, lead)
    }
    return { index, lead }
  })
  const scale = Math.max(5, ...data.map(sample => Math.abs(sample.lead)))
  const y = (lead: number) => BASELINE - lead * (BASELINE - EDGE) / scale
  const curve = data.map(sample => x(sample.index).toFixed(2) + ',' + y(sample.lead).toFixed(2)).join(' ')
  const area = EDGE + ',' + BASELINE + ' ' + curve + ' ' + x(last) + ',' + BASELINE
  const lead = data.find(sample => sample.index === current)!.lead
  const result = Math.abs(lead) < 0.05 ? '双方接近' : (lead > 0 ? '黑' : '白') + '约领先 ' + format.format(Math.abs(lead)) + ' 目'
  if (!last) return null

  return <figure className="lead-graph">
    <figcaption><span>形势走势</span><span>{result}</span></figcaption>
    <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} preserveAspectRatio="none" role={locked ? 'img' : 'slider'}
      aria-label="形势走势，方向键跳转着法" aria-valuemin={locked ? undefined : 0}
      aria-valuemax={locked ? undefined : last} aria-valuenow={locked ? undefined : current}
      aria-valuetext={locked ? undefined : result} tabIndex={locked ? undefined : 0}
      onClick={event => {
        if (locked) return
        const bounds = event.currentTarget.getBoundingClientRect()
        const coordinate = (event.clientX - bounds.left) * WIDTH / bounds.width
        select(Math.max(0, Math.min(last, Math.round((coordinate - EDGE) * last / (WIDTH - 2 * EDGE)))))
      }}
      onKeyDown={event => {
        if (locked) return
        const destination = { ArrowLeft: current - 1, ArrowDown: current - 1, ArrowRight: current + 1,
          ArrowUp: current + 1, Home: 0, End: last }[event.key]
        if (destination === undefined) return
        event.preventDefault()
        event.stopPropagation()
        select(Math.max(0, Math.min(last, destination)))
      }}>
      <defs>
        <clipPath id={id + '-above'}><rect width={WIDTH} height={BASELINE} /></clipPath>
        <clipPath id={id + '-below'}><rect y={BASELINE} width={WIDTH} height={BASELINE} /></clipPath>
      </defs>
      <polygon className="lead-black" points={area} clipPath={`url(#${id}-above)`} />
      <polygon className="lead-white" points={area} clipPath={`url(#${id}-below)`} />
      <line className="lead-zero" x1={EDGE} x2={WIDTH - EDGE} y1={BASELINE} y2={BASELINE} />
      <polyline className="lead-line" points={curve} />
      <line className="lead-cursor" x1={x(current)} x2={x(current)} y1={EDGE} y2={HEIGHT - EDGE} />
      <circle className="lead-dot" cx={x(current)} cy={y(lead)} r={3.3} />
    </svg>
    <div className="lead-axis" aria-hidden="true"><span>初始</span><span>{last} {game.moves.length === last ? '手' : '节点'}</span></div>
  </figure>
})
