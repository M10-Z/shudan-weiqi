import { ChevronFirst, ChevronLast, ChevronLeft, ChevronRight, Maximize2, Minimize2, Pause, Play } from 'lucide-react'
import { useEffect, useEffectEvent, useState } from 'react'
import type { ReactNode } from 'react'
import { playSound, unlockAudio } from '../audio/sounds'

type Speed = 0.5 | 1 | 2

export function usePlayback({ cursor, total, locked = false, select, muted }: {
  cursor: number; total: number; locked?: boolean; select: (index: number) => void; muted: boolean
}) {
  const [running, setRunning] = useState(false)
  const [speed, setSpeed] = useState<Speed>(1)
  const advance = useEffectEvent(() => {
    select(cursor + 1)
    if (!muted) playSound('stone')
    if (cursor + 1 >= total) setRunning(false)
  })
  useEffect(() => {
    if (!running || locked || cursor >= total) return
    const timer = window.setTimeout(advance, 950 / speed)
    return () => window.clearTimeout(timer)
  }, [running, locked, cursor, total, speed])
  function toggle() {
    if (!total || locked) return
    if (running && cursor < total) { setRunning(false); return }
    unlockAudio()
    if (cursor >= total) select(0)
    setRunning(true)
  }
  return { playing: running && !locked && cursor < total, toggle, pause: () => setRunning(false), speed, setSpeed }
}
export type Playback = ReturnType<typeof usePlayback>

export function FullscreenButton({ active, toggle, disabled = false, label = false }: {
  active: boolean; toggle: () => void; disabled?: boolean; label?: boolean
}) {
  const name = active ? '退出全屏' : '全屏棋盘'
  const Icon = active ? Minimize2 : Maximize2
  return <button type="button" className={label ? '' : 'icon-button'} aria-label={name}
    title={name + (active ? '（Esc）' : '（F）')} aria-keyshortcuts={active ? 'Escape' : 'F'}
    onClick={toggle} disabled={disabled}><Icon size={17} />{label && name}</button>
}

export function Timeline({ cursor, total, select, playback, locked = false, nodes = false, children }: {
  cursor: number; total: number; select: (index: number) => void; playback: Playback;
  locked?: boolean; nodes?: boolean; children?: ReactNode
}) {
  const jump = (index: number) => { playback.pause(); select(index) }
  const unit = nodes ? '节点' : '手'
  return <div className="timeline">
    <label className="timeline-top"><span>手数进度</span><span>第 {cursor} / {total} {unit}</span>
      <input type="range" min={0} max={Math.max(1, total)} value={cursor} disabled={!total || locked}
        aria-label="手数进度" aria-valuetext={'第 ' + cursor + ' ' + unit} onChange={event => jump(+event.target.value)} />
    </label>
    <div className="timeline-buttons">
      <button aria-label="首手" title="首手" disabled={!cursor || locked} onClick={() => jump(0)}><ChevronFirst size={16} /></button>
      <button aria-label="上一手" title="上一手" disabled={!cursor || locked} onClick={() => jump(cursor - 1)}><ChevronLeft size={16} /></button>
      <button aria-label={playback.playing ? '暂停打谱' : '自动播放'} title="播放 / 暂停（Space）" aria-keyshortcuts="Space"
        disabled={!total || locked} onClick={playback.toggle}>{playback.playing ? <Pause size={16} /> : <Play size={16} />}</button>
      <button aria-label="下一手" title="下一手" disabled={cursor >= total || locked} onClick={() => jump(cursor + 1)}><ChevronRight size={16} /></button>
      <button aria-label="末手" title="末手" disabled={cursor >= total || locked} onClick={() => jump(total)}><ChevronLast size={16} /></button>
      <select aria-label="播放倍速" value={playback.speed} onChange={event => playback.setSpeed(Number(event.target.value) as Speed)}>
        <option value="0.5">0.5×</option><option value="1">1×</option><option value="2">2×</option>
      </select>
      {children}
    </div>
  </div>
}
