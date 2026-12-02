import { ChevronLeft, ChevronRight, RotateCcw } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { createGame, MOVE_ERRORS, play, pointName } from '@shudan/go-engine'
import type { Game } from '@shudan/go-engine'
import { playSound, unlockAudio } from '../audio/sounds'
import { STUDY_CONFIG } from '../data/lessons'
import type { LessonStep } from '../data/lessons'
import type { Puzzle, PuzzleNode } from '../data/tsumego'
import { StudyBoard, useStudyKeys } from './StudyBoard'
import type { StudyBoardSettings } from './StudyBoard'

type Drill = { step: LessonStep; puzzle?: never } | { step?: never; puzzle: Puzzle }

function follow(game: Game, point: number) {
  const result = play(game, point)
  if (!result.ok) throw new Error(MOVE_ERRORS[result.error])
  return result.game
}

export function StudyExercise({ drill, board, complete, previous, next, resetLabel, detail }: {
  drill: Drill; board: StudyBoardSettings; complete: () => void; previous?: () => void;
  next?: () => void; resetLabel: string; detail?: string
}) {
  const { step, puzzle } = drill
  const content = step ?? puzzle!
  const [game, setGame] = useState(() => (step?.prelude ?? []).reduce(follow, createGame(STUDY_CONFIG, content.setup)))
  const initial = useRef(game)
  const [nodes, setNodes] = useState(puzzle?.tree ?? [])
  const [finished, setFinished] = useState(false)
  const [busy, setBusy] = useState(false)
  const [wrong, setWrong] = useState<number | null>(null)
  const [hint, setHint] = useState<number | null>(null)
  const [pending, setPending] = useState<number | null>(null)
  const [feedback, setFeedback] = useState<{ text: string; tone?: 'good' | 'wrong' }>()
  const timer = useRef<number>(0)
  const wrongTimer = useRef<number>(0)
  const usedDemo = useRef(false)
  const variation = useRef(0)
  const hintPoint = step?.hintPoint ?? nodes[0]?.point ?? content.hintPoint

  useEffect(() => () => { window.clearTimeout(timer.current); window.clearTimeout(wrongTimer.current) }, [])

  function reset() {
    window.clearTimeout(timer.current)
    window.clearTimeout(wrongTimer.current)
    setGame(initial.current)
    setNodes(puzzle?.tree ?? [])
    setFinished(false); setBusy(false); setWrong(null); setHint(null); setPending(null); setFeedback(undefined)
    usedDemo.current = false
    variation.current++
  }
  function revealHint() {
    if (busy || finished) return
    setHint(hintPoint)
    setFeedback({ text: (step || nodes === puzzle?.tree ? content.hint + ' ' : '接着数目标棋块的气。 ')
      + '看 ' + pointName(hintPoint, game.config.size) + '。' })
  }
  function animate(remaining: Game[], finish: () => void) {
    if (!remaining.length) { finish(); return }
    setBusy(true)
    timer.current = window.setTimeout(() => {
      const [frame, ...rest] = remaining
      setGame(frame)
      if (!board.prefs.muted) {
        playSound('stone')
        if (frame.moves.at(-1)?.captures.length) playSound('capture')
      }
      animate(rest, finish)
    }, 360)
  }
  function attempt(point: number, demo = false) {
    if (finished || busy) return
    unlockAudio()
    setPending(null)
    setHint(null)
    const node = nodes.find(item => item.point === point)
    const result = play(game, point)
    if (!result.ok || !(step?.expectedPoints.includes(point) ?? Boolean(node))) {
      const text = step?.illegal?.point === point ? step.illegal.feedback
        : !result.ok ? MOVE_ERRORS[result.error] + '。' + content.wrong
        : node || nodes === puzzle?.tree || step ? content.wrong : '还没到收棋的时候。重新数目标棋块的气，再找这一手的紧气点。'
      setWrong(point); setFeedback({ text, tone: 'wrong' })
      window.clearTimeout(wrongTimer.current)
      wrongTimer.current = window.setTimeout(() => setWrong(null), 1000)
      if (!board.prefs.muted) playSound('wrong')
      return
    }
    const reply = node?.replies.length ? node.replies[variation.current % node.replies.length] : undefined
    const replies = step?.reply ?? (reply ? [reply.point] : [])
    const frames: Game[] = []
    for (const reply of replies) frames.push(follow(frames.at(-1) ?? result.game, reply))
    setWrong(null); setGame(result.game)
    if (demo) usedDemo.current = true
    if (!board.prefs.muted) {
      playSound('stone')
      if (result.move.captures.length) playSound('capture')
    }
    if (frames.length) setFeedback({ text: '落点正确，观察接下来的应手。', tone: 'good' })
    animate(frames, () => {
      setBusy(false)
      const remaining: PuzzleNode[] = reply?.next ?? []
      if (remaining.length) {
        setNodes(remaining)
        setFeedback({ text: '落点正确。请继续完成这一变化。', tone: 'good' })
      } else {
        setFinished(true)
        setFeedback({ text: (demo || usedDemo.current ? '演示完成。' : '完成。') + (step?.explanation ?? puzzle!.solution), tone: 'good' })
        if (!board.prefs.muted) playSound('solve')
        if (!usedDemo.current) complete()
      }
    })
  }
  function onPoint(point: number) {
    if (board.prefs.confirmPlacement && pending !== point && play(game, point).ok) {
      setPending(point); return
    }
    attempt(point)
  }
  useStudyKeys({ h: revealHint, ArrowLeft: previous, ArrowRight: next })
  const marks = [...(content.marks ?? []), ...(wrong === null ? [] : [{ point: wrong, kind: 'wrong' as const }])]
  const controls = <>
    <button type="button" onClick={previous} disabled={!previous || busy} aria-label={puzzle ? '上一题' : '上一步'}><ChevronLeft size={16} /></button>
    <button type="button" onClick={next} disabled={!next || busy} aria-label={puzzle && board.fullscreen ? '下一题' : '下一步'}><ChevronRight size={16} /></button>
    <button onClick={revealHint} disabled={finished || busy}>提示一手</button>
    {step && <button onClick={() => attempt(hintPoint, true)} disabled={finished || busy}>演示正解</button>}
    <button onClick={reset}><RotateCcw size={15} />{resetLabel}</button>
  </>
  return <>
    <StudyBoard {...board} game={game} status={board.fullscreen ? feedback?.text ?? content.prompt : detail ?? content.title}
      marks={marks} hint={hint} pending={pending} cancel={() => setPending(null)} confirm={() => pending !== null && attempt(pending)}
      onPoint={finished || busy ? undefined : onPoint} controls={controls} />
    <section className="panel study-exercise" aria-label="棋盘实操">
      {detail && <small>{detail}</small>}
      <h2>{content.title}</h2>
      <p>{content.prompt}</p>
      <div className="control-row">{controls}</div>
      {feedback && <p className="feedback" role="status" data-tone={feedback.tone}>{feedback.text}</p>}
    </section>
  </>
}
