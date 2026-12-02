import { ArrowDownToLine, ArrowUpFromLine, ClipboardPaste, Copy, GitBranch, ImageDown, Link2, Send } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { BLACK, elapseClock, pointName, sideKey, TIME_CONTROLS } from '@shudan/go-engine'
import type { ClockView, Color, Game, RoomChat, TimePreset } from '@shudan/go-engine'
import { colorName } from '../gameSession'
import { playSound } from '../audio/sounds'
import { Timeline } from './BoardControls'
import type { Playback } from './BoardControls'
import { LeadGraph } from './LeadGraph'

export function StoneIcon({ color }: { color: Color }) {
  return <span className={'stone-icon ' + (color === BLACK ? 'stone-icon--black' : 'stone-icon--white')} aria-hidden="true" />
}
function timerText(ms: number) {
  const seconds = Math.ceil(Math.max(0, ms) / 1000)
  return Math.floor(seconds / 60).toString().padStart(2, '0') + ':' + (seconds % 60).toString().padStart(2, '0')
}

export function PlayerCard({ color, name, detail, captured, active, clock, time, muted }: {
  color: Color; name: string; detail: string; captured: number; active: boolean;
  clock: (ClockView & { since: number }) | null; time: TimePreset; muted: boolean
}) {
  const [, refresh] = useState(0)
  const running = clock?.running === color
  useEffect(() => {
    if (!running) return
    const timer = window.setInterval(() => refresh(value => value + 1), 140)
    return () => window.clearInterval(timer)
  }, [running])
  const control = TIME_CONTROLS[time]
  const original = clock?.clocks[sideKey(color)]
  const side = clock && running && original && control ? elapseClock(original, performance.now() - clock.since, control.periodMs) : original
  const seconds = side && side.mainMs === 0 && side.periods > 0 ? Math.ceil(side.remainingMs / 1000) : null
  const countdown = useRef('')
  useEffect(() => {
    const key = running && seconds !== null && seconds >= 1 && seconds <= 5 ? String(side?.periods) + '|' + seconds : ''
    if (key && key !== countdown.current && !muted) playSound('tick')
    countdown.current = key
  }, [side?.periods, running, seconds, muted])
  return <article className="player-card" data-active={active} aria-label={colorName(color) + '，' + name}>
    <StoneIcon color={color} />
    <div className="player-identity"><strong>{name}</strong><small>{colorName(color)}{detail ? ' · ' + detail : ''}</small></div>
    <span className="captures" title="提子数">提子 <strong>{captured}</strong></span>
    <div className="player-time">
      <strong>{side ? timerText(side.mainMs || side.remainingMs) : '—:—'}</strong>
      <small>{side && control ? side.periods + '×' + (control.periodMs / 1000) + 's' : '不限时'}</small>
    </div>
  </article>
}

export type PanelTab = 'review' | 'record' | 'chat'
export function PlayPanel(props: {
  tab: PanelTab; setTab: (tab: PanelTab) => void; game: Game; cursor: number; live: boolean;
  branch: boolean; canBranch: boolean; select: (index: number) => void; fork: () => void; exit: () => void;
  metadata: ReactNode; share?: () => void; importFile: () => void; exportFile: () => void;
  paste: () => void; copy: () => void; exportPng: () => void; playback: Playback;
  comments?: string; variants?: { label: string; value: number; select: (value: number) => void; options: string[] };
  continueGame?: (mode: 'ai' | 'local') => void;
  messages?: RoomChat[]; send?: (text: string) => Promise<boolean>
}) {
  const { tab, setTab, game, cursor, live, branch, canBranch, select, fork, exit, share,
    importFile, exportFile, paste, copy, exportPng, playback, metadata, variants, continueGame, messages, send, comments } = props
  const tabs = [{ key: 'review', label: '对局与复盘' }, { key: 'record', label: '棋谱' }, { key: 'chat', label: '聊天' }] as const
  const total = game.steps.length
  const record = useMemo(() => {
    let turn = 0
    return game.steps.map((step, index) => 'edit' in step ? { index: index + 1, label: '摆子 / 执色' }
      : { index: index + 1, label: pointName(step.point, game.config.size), turn: ++turn, color: step.color })
  }, [game.steps, game.config.size])
  return <section className="panel play-panel" aria-label="棋局面板">
    <div className="panel-tabs" role="tablist" aria-label="对局面板">
      {tabs.filter(item => item.key !== 'chat' || messages !== undefined).map(item =>
        <button key={item.key} type="button" role="tab" aria-selected={tab === item.key} aria-controls={'pane-' + item.key}
          id={'tab-' + item.key} onClick={() => setTab(item.key)}>{item.label}</button>)}
    </div>
    <div className="pane" role="tabpanel" aria-labelledby={'tab-' + tab} id={'pane-' + tab}>
      {tab === 'review' && <>
        <div className="record-meta">{metadata}</div>
        <Timeline cursor={cursor} total={total} select={select} playback={playback} locked={branch} nodes={game.moves.length !== total} />
        <LeadGraph game={game} cursor={cursor} select={index => { playback.pause(); select(index) }} locked={branch} />
        <div className="continuation">
          {branch || !live ? <button className="branch-button" onClick={exit}>{branch ? '返回实战' : '回到末手'}</button>
            : <button className="branch-button" disabled={!canBranch} onClick={fork}><GitBranch size={14} /> 分支试下</button>}
          {!live && !branch && <button className="icon-button fork-icon" title="从此处分支试下" aria-label="从此处分支试下" onClick={fork} disabled={!canBranch}><GitBranch size={15} /></button>}
        </div>
        {comments && <p className="sgf-comment">{comments}</p>}
        {variants && <label className="variant-control">{variants.label}
          <select value={variants.value} onChange={event => variants.select(+event.target.value)}>
            {variants.options.map((label, index) => <option key={index} value={index}>{label}</option>)}
          </select></label>}
        {continueGame && <div className="continuation">
          <button onClick={() => continueGame('local')}>本地续弈</button><button onClick={() => continueGame('ai')}>人机续弈</button>
        </div>}
        <div className="file-actions">
          <button onClick={importFile}><ArrowUpFromLine size={14} /> 导入 SGF</button>
          <button onClick={paste}><ClipboardPaste size={14} /> 粘贴 SGF</button>
          <button onClick={copy}><Copy size={14} /> 复制 SGF</button>
          <button onClick={exportFile}><ArrowDownToLine size={14} /> 导出 SGF</button>
          <button onClick={exportPng}><ImageDown size={14} /> 导出棋盘图</button>
          {share && <button onClick={share}><Link2 size={14} /> 邀请链接</button>}
        </div>
      </>}
      {tab === 'record' && (record.length ? <ol className="move-list">
        {record.map(item => <li key={item.index}><button disabled={branch} aria-current={item.index === cursor ? 'step' : undefined} onClick={() => { playback.pause(); select(item.index) }}>
          <span className="move-index">{item.turn ? item.turn + '.' : '—'}</span>
          {item.color && <StoneIcon color={item.color} />}{item.color ? colorName(item.color).slice(0, 1) + ' ' : ''}{item.label}
        </button></li>)}
      </ol> : <div className="empty-panel compact"><p>落子后，着法会记录在这里。</p></div>)}
      {tab === 'chat' && messages && send && <Chat messages={messages} send={send} />}
    </div>
  </section>
}
function Chat({ messages, send }: { messages: RoomChat[]; send: (text: string) => Promise<boolean> }) {
  const [message, setMessage] = useState('')
  const [sending, setSending] = useState(false)
  const messagesRef = useRef<HTMLUListElement>(null)
  useEffect(() => {
    const list = messagesRef.current
    if (list) list.scrollTop = list.scrollHeight
  }, [messages.length, messages.at(-1)?.id])
  async function submit() {
    if (!message.trim() || sending) return
    setSending(true)
    if (await send(message)) setMessage('')
    setSending(false)
  }
  return <div className="chat">
    {messages.length ? <ul ref={messagesRef} className="chat-messages" aria-live="polite">
      {messages.map(msg => <li key={msg.id}><strong>{msg.name}</strong><span>{msg.text}</span>
        <time dateTime={new Date(msg.time).toISOString()}>{new Date(msg.time).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}</time>
      </li>)}
    </ul> : <p className="muted chat-empty">向同房弈友打个招呼。</p>}
    <div className="phrases">{['请多指教', '好棋', '承让'].map(text => <button key={text} onClick={() => { void send(text) }}>{text}</button>)}</div>
    <form onSubmit={event => { event.preventDefault(); void submit() }}>
      <input aria-label="聊天消息" placeholder="说点什么…" maxLength={240} value={message} onChange={event => setMessage(event.target.value)} />
      <button className="icon-button" type="submit" aria-label="发送消息" disabled={!message.trim() || sending}><Send size={16} /></button>
    </form>
  </div>
}
