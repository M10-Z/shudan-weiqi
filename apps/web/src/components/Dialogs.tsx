import { ArrowDownToLine, History, Trash2, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { BLACK, BOARD_SIZES, WHITE, isGameConfig } from '@shudan/go-engine'
import type { BoardSize, Game, GameConfig, Rules, Score, TimePreset } from '@shudan/go-engine'
import { DIFFICULTY } from '../ai/search'
import type { Difficulty } from '../ai/search'
import { MODES, RULES, TIME_NAMES, computeStats, handicapKomi, resultLabel } from '../gameSession'
import type { HistoryEntry, Mode, NewSettings } from '../gameSession'
import { StoneIcon } from './PlayPanel'
import type { StudyProgress } from '../data/studyProgress'
import { ACADEMY_CURRICULUM } from '../data/academyCurriculum'
import { TSUMEGO } from '../data/tsumego'

export function Modal({ title, children, close, wide = false }: { title: string; children: ReactNode; close: () => void; wide?: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const element = dialog.current!
    element.showModal()
    return () => { element.close() }
  }, [])
  return <dialog className={'modal' + (wide ? ' modal--wide' : '')} ref={dialog} aria-label={title}
    onCancel={event => { event.preventDefault(); close() }}
    onClick={event => {
      if (event.target !== event.currentTarget) return
      const bounds = event.currentTarget.getBoundingClientRect()
      if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) close()
    }}>
    <header className="modal-header"><h2>{title}</h2><button type="button" className="icon-button" onClick={close} aria-label="关闭"><X size={19} /></button></header>
    {children}
  </dialog>
}

export function NewGameDialog({ mode, defaults, locked, pending, close, submit }: {
  mode: Mode; defaults: NewSettings; locked?: GameConfig; pending: boolean;
  close: () => void; submit: (settings: NewSettings) => Promise<void> | void
}) {
  const [settings, setSettings] = useState(defaults)
  const [komi, setKomi] = useState(String((locked ?? defaults.config).komi))
  const config = locked ?? settings.config
  const title = locked ? '从棋谱续弈' : mode === 'online' ? '创建联机房间' : '新开一局'
  function updateConfig(changes: Partial<GameConfig>) {
    const next = { ...config, ...changes }
    if (changes.rules !== undefined || changes.handicap !== undefined) {
      const previous = handicapKomi(config.rules, config.handicap)
      if (komi.trim() && Number(komi) === previous) setKomi(String(handicapKomi(next.rules, next.handicap)))
    }
    setSettings(previous => ({ ...previous, config: next }))
  }
  const valid = komi.trim() !== '' && isGameConfig({ ...config, komi: Number(komi) })
  return <Modal title={title} close={close}>
    <form className="new-game-form" onSubmit={event => {
      event.preventDefault()
      if (valid && !pending) void submit({ ...settings, config: { ...config, komi: Number(komi) } })
    }}>
      <fieldset disabled={Boolean(locked)}>
        <legend>棋盘规格</legend>
        <div className="segmented">{[...BOARD_SIZES].reverse().map(size =>
          <button type="button" key={size} aria-pressed={size === config.size} onClick={() => updateConfig({ size: size as BoardSize })}>
            <strong>{size} × {size}</strong>
            <small>{size === 19 ? '标准' : size === 13 ? '中盘' : '快速'}</small>
          </button>)}</div>
      </fieldset>
      <div className="form-pair">
        <label>规则<select value={config.rules} disabled={Boolean(locked)} onChange={event => updateConfig({ rules: event.target.value as Rules })}>
          <option value="chinese">中国规则 · 数子法</option><option value="japanese">日韩规则 · 数目法</option>
        </select></label>
        <label>贴目<input type="number" inputMode="decimal" step="any" value={komi}
          disabled={Boolean(locked)} onChange={event => setKomi(event.target.value)} /></label>
      </div>
      <div className="form-pair">
        <label>让子<select value={config.handicap} disabled={Boolean(locked)} onChange={event => updateConfig({ handicap: +event.target.value })}>
          <option value="0">分先（0 子）</option>{Array.from({ length: 8 }, (_, index) => index + 2).map(n => <option key={n} value={n}>让 {n} 子</option>)}
        </select></label>
        <label>用时<select value={settings.time} onChange={event => setSettings({ ...settings, time: event.target.value as TimePreset })}>
          {Object.entries(TIME_NAMES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></label>
      </div>
      {mode !== 'local' && <fieldset><legend>执色</legend><div className="segmented">
        {(['black', 'white', 'random'] as const).map((color, index) => <button type="button" key={color}
          aria-pressed={color === settings.color} onClick={() => setSettings({ ...settings, color })}>{['执黑', '执白', '猜先'][index]}</button>)}
      </div></fieldset>}
      {mode === 'ai' && <fieldset><legend>AI 难度</legend><div className="segmented">
        {Object.entries(DIFFICULTY).map(([difficulty, label]) => <button type="button" key={difficulty}
          aria-pressed={difficulty === settings.difficulty} onClick={() => setSettings({ ...settings, difficulty: difficulty as Difficulty })}>{label}</button>)}
      </div></fieldset>}
      {mode === 'online' && <label className="check-row"><input type="checkbox" checked={settings.public} onChange={event => setSettings({ ...settings, public: event.target.checked })} /> 在大厅公开房间</label>}
      <div className="modal-actions"><button type="button" onClick={close}>取消</button>
        <button className="primary" type="submit" disabled={!valid || pending}>{pending ? '正在创建…' : mode === 'online' ? '创建房间' : '开始对局'}</button></div>
    </form>
  </Modal>
}

const HISTORY_MODES = { all: '全部', ai: '人机', online: '联机', local: '本地' } as const

export function HistoryDialog({ entries, progress, close, open, save, remove, importFile }: {
  entries: HistoryEntry[]; progress: StudyProgress; close: () => void; open: (entry: HistoryEntry) => void;
  save: (entry: HistoryEntry) => void; remove: (id: string) => void; importFile: () => void
}) {
  const [filter, setFilter] = useState<Mode | 'all'>('all')
  const [confirm, setConfirm] = useState<string | null>(null)
  const stats = computeStats(entries)
  const shown = filter === 'all' ? entries : entries.filter(entry => entry.mode === filter)
  return <Modal title="历史对局" close={close} wide>
    <dl className="history-stats">
      <div><dt>总对局</dt><dd>{stats.total}</dd></div>
      <div><dt>可判定胜率</dt><dd>{stats.winRate === null ? '—' : stats.winRate + '%'}</dd></div>
      <div><dt>已解诘棋</dt><dd>{progress.puzzles.length} / {TSUMEGO.length}</dd></div>
      <div><dt>已完成实操课</dt><dd>{progress.lessons.length}</dd></div>
      <div><dt>学堂已完成</dt><dd>{progress.academy.length} / {ACADEMY_CURRICULUM.length}</dd></div>
    </dl>
    <div className="segmented" role="group" aria-label="筛选历史对局">
      {(Object.keys(HISTORY_MODES) as (keyof typeof HISTORY_MODES)[]).map(value =>
        <button key={value} aria-pressed={value === filter} onClick={() => { setFilter(value); setConfirm(null) }}>{HISTORY_MODES[value]}</button>)}
    </div>
    {shown.length ? <ul className="history-list">
      {shown.map(entry => <li key={entry.id}>
        <button className="history-record" onClick={() => open(entry)}>
          <strong>{entry.size} 路 · {MODES[entry.mode]}</strong>
          <small>{new Date(entry.date).toLocaleString('zh-CN', { dateStyle: 'medium', timeStyle: 'short' })}</small>
        </button>
        <span>{entry.result}</span><button className="icon-button" title="导出棋谱" aria-label="导出棋谱" onClick={() => save(entry)}><ArrowDownToLine size={17} /></button>
        <button className="icon-button" title="删除对局" aria-label="删除对局" onClick={() => setConfirm(entry.id)}><Trash2 size={16} /></button>
        {confirm === entry.id && <div className="history-confirm"><span>删除这条历史对局？</span>
          <button onClick={() => setConfirm(null)}>取消</button><button className="primary" onClick={() => { remove(entry.id); setConfirm(null) }}>确认删除</button></div>}
      </li>)}
    </ul> : <div className="empty-panel"><History size={23} /><p>{filter === 'all' ? '这里会自动保存已结束的对局。' : '此模式暂无历史对局。'}</p></div>}
    <div className="modal-actions"><button onClick={importFile}>导入 SGF</button><button className="primary" onClick={close}>完成</button></div>
  </Modal>
}
export function PasteSgfDialog({ defaultDestination, close, submit }: {
  defaultDestination: 'local' | 'study'; close: () => void;
  submit: (source: string, destination: 'local' | 'study') => void
}) {
  const [source, setSource] = useState('')
  const [destination, setDestination] = useState(defaultDestination)
  const [error, setError] = useState('')
  return <Modal title="粘贴 SGF" close={close} wide>
    <form className="new-game-form" onSubmit={event => {
      event.preventDefault()
      try { submit(source.trim(), destination) }
      catch (reason) { setError(reason instanceof Error ? reason.message : '棋谱无法导入') }
    }}>
      <label>SGF 文本<textarea autoFocus rows={7} maxLength={2_000_000} value={source}
        onChange={event => { setSource(event.target.value); setError('') }} spellCheck={false}
        placeholder="(;GM[1]FF[4]SZ[9];B[cc];W[gg])" /></label>
      <label>导入到<select value={destination} onChange={event => setDestination(event.target.value as 'local' | 'study')}>
        <option value="local">本地打谱</option><option value="study">棋谱研习</option></select></label>
      {error && <p className="feedback" data-tone="wrong" role="alert">{error}</p>}
      <div className="modal-actions"><button type="button" onClick={close}>取消</button>
        <button className="primary" disabled={!source.trim()}>导入棋谱</button></div>
    </form>
  </Modal>
}

export function ResultDialog({ game, score, online, close, review, save, exportPng, again }: {
  game: Game; score: Score | null; online: boolean; close: () => void; review: () => void;
  save: () => void; exportPng: () => void; again?: () => void
}) {
  const result = game.outcome!
  const reason = { score: '双方完成点目', resign: '认输结束', timeout: '超时结束', record: '棋谱结果' }[result.reason]
  return <Modal title="终局结算" close={close}>
    <div className="result-summary"><h3>{resultLabel(result)}</h3><p className="muted">{reason}</p></div>
    <dl className="result-sides">
      {([BLACK, WHITE] as const).map(color => <div key={color}>
        <dt><StoneIcon color={color} /> {color === BLACK ? '黑方' : '白方'}</dt>
        <dd>{score ? new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 8 }).format(color === BLACK ? score.black : score.white) + ' 目' : '未点目'}</dd>
        <dd className="muted">提子 {game.position.prisoners[color]}</dd>
      </div>)}
    </dl>
    <div className="modal-actions result-actions">
      <button onClick={save}>导出 SGF</button><button onClick={exportPng}>导出棋盘图</button>
      {again && <button onClick={again}>{online ? '再来一局' : '新开一局'}</button>}
      <button className="primary" onClick={review}>复盘研究</button>
    </div>
  </Modal>
}

export function HelpDialog({ close }: { close: () => void }) {
  return <Modal title="规则与快捷键" close={close} wide>
    <div className="help-content">
      <h3>行棋与提子</h3><p>黑先交替落子，让子局白先。直线相邻的同色棋子为一块，周围直线相邻的空点是气。没有气的棋块会被提走。禁止自杀和重复过去的全局棋形，虚手除外。</p>
      <h3>点目与结算</h3><p>连续两次虚手或协商后进入点目。点击棋块标记整块死活，点击空点可排除整片共活空或中立点。联机时双方分别确认，任何标记变更都会撤销已有确认。</p>
      <p>{RULES.chinese}按活子加围空计算。{RULES.japanese}按围空加提子和对方死子计算。贴目计入白方。</p>
      <h3>键盘操作</h3>
      <dl><dt><kbd>←</kbd> <kbd>→</kbd></dt><dd>查看上一手或下一手</dd>
        <dt><kbd>Home</kbd> <kbd>End</kbd></dt><dd>查看初始局面或返回末手</dd>
        <dt><kbd>Tab</kbd> <kbd>↑</kbd> <kbd>↓</kbd> <kbd>Enter</kbd></dt><dd>聚焦棋盘后用方向键选点，回车落子或标记</dd>
        <dt><kbd>F</kbd> <kbd>Esc</kbd></dt><dd>进入或退出全屏棋盘</dd>
        <dt><kbd>Space</kbd></dt><dd>播放或暂停打谱</dd>
        <dt><kbd>H</kbd> <kbd>E</kbd></dt><dd>提示或切换形势判断</dd>
        <dt><kbd>C</kbd> <kbd>M</kbd></dt><dd>切换坐标或静音</dd></dl>
    </div>
    <div className="modal-actions"><button className="primary" onClick={close}>知道了</button></div>
  </Modal>
}
