import { useEffect, useEffectEvent } from 'react'
import type { ReactNode, Ref } from 'react'
import { BLACK, WHITE, pointName, tryPlacement } from '@shudan/go-engine'
import type { Game, Influence } from '@shudan/go-engine'
import { colorName } from '../gameSession'
import { FullscreenButton } from './BoardControls'
import { GoBoard } from './GoBoard'
import type { BoardMark, GoBoardHandle } from './GoBoard'
import type { Preferences } from './Navigation'
import { StoneIcon } from './PlayPanel'

export interface StudyBoardSettings {
  prefs: Preferences
  fullscreen: boolean
  toggleFullscreen: () => void
}

export function StudyBoard({ game, prefs, fullscreen, toggleFullscreen, controls, status, boardRef, marks, hint = null,
  influence = null, onPoint, edit, pending = null, confirm, cancel }: StudyBoardSettings & {
  game: Game; controls?: ReactNode; status: string; boardRef?: Ref<GoBoardHandle>; marks?: readonly BoardMark[]
  hint?: number | null; influence?: Influence | null; onPoint?: (point: number) => void; edit?: boolean;
  pending?: number | null; confirm?: () => void; cancel?: () => void
}) {
  return <section className="board-section study-board" aria-label="研习棋盘">
    {fullscreen && <div className="immersion-top">
      <span><StoneIcon color={BLACK} /> 黑 · 提 {game.position.prisoners[BLACK]}</span>
      <span><StoneIcon color={WHITE} /> 白 · 提 {game.position.prisoners[WHITE]}</span>
      <span>{game.moves.length ? '第 ' + game.moves.length + ' 手' : game.config.size + ' 路'} · {colorName(game.position.toPlay)}先</span>
    </div>}
    <GoBoard ref={boardRef} game={game} material={prefs.material} theme={prefs.theme}
      coordinates={prefs.coordinates} numbers={prefs.numbers} showAtari={prefs.showAtari}
      mode={onPoint ? edit ? 'scoring' : 'play' : 'look'} influence={influence} hint={hint} marks={marks}
      pendingPoint={pending} onPoint={onPoint ?? ignore}
      legal={point => typeof tryPlacement(game.position, game.config.size, point, game.seen) !== 'string'} />
    <div className="board-footer" aria-live="polite">
      <span className="study-board-status">{status}</span>
      {pending !== null && <div className="confirm-placement">
        <button onClick={cancel}>取消</button>
        <button className="primary" onClick={confirm}>确认落子 {pointName(pending, game.config.size)}</button>
      </div>}
      {!fullscreen && <FullscreenButton active={false} toggle={toggleFullscreen} />}
    </div>
    {fullscreen && <div className="immersion-controls">{controls}<FullscreenButton active toggle={toggleFullscreen} label /></div>}
  </section>
}

function ignore() { /* Revealed positions are read-only. */ }

export function useStudyKeys(actions: Record<string, (() => void) | undefined>) {
  const press = useEffectEvent((event: KeyboardEvent) => {
    const target = event.target
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey
      || document.querySelector('dialog[open], .appearance[open]')
      || target instanceof HTMLElement && (target.isContentEditable || target.matches('input,select,textarea')
        || event.key === ' ' && target.matches('button,summary,a'))) return
    const action = actions[event.key] ?? actions[event.key.toLowerCase()]
    if (action) { event.preventDefault(); action() }
  })
  useEffect(() => {
    const listener = (event: KeyboardEvent) => press(event)
    window.addEventListener('keydown', listener)
    return () => window.removeEventListener('keydown', listener)
  }, [])
}
