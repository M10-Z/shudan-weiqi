import { ArrowRight, Eye, Pencil, UsersRound } from 'lucide-react'
import { useState } from 'react'
import type { BoardSize, RoomSummary } from '@shudan/go-engine'
import { RULES } from '../gameSession'

const SIZES = [19, 13, 9] as const
const TOOLS = { create: '创建房间', join: '房间码加入', match: '快速匹配' } as const
const ROOM_STATUS = { waiting: '等候对手', play: '对弈中', scoring: '点目中', finished: '已结束' }

export function Lobby({ rooms, connected, busy, requested, name, rename, create, join, match }: {
  rooms: RoomSummary[]; connected: boolean; busy: boolean; requested: string | null;
  name: string; rename: (name: string) => void;
  create: () => void; join: (code: string, spectate?: boolean) => void; match: (size: BoardSize) => void
}) {
  const [tool, setTool] = useState<keyof typeof TOOLS>(requested ? 'join' : 'create')
  const [filter, setFilter] = useState<BoardSize | null>(null)
  const [code, setCode] = useState(requested ?? '')
  const [nickname, setNickname] = useState<string | null>(null)
  const [size, setSize] = useState<BoardSize>(19)
  const parsed = (code.match(/\/room\/([a-z2-9]{6})(?:[/?#]|$)/i)?.[1] ?? code.trim()).toUpperCase()
  const disabled = busy || !connected
  const shown = filter ? rooms.filter(room => room.size === filter) : rooms
  return <main className="lobby">
    <header className="lobby-heading">
      <div><h1>双人联机</h1><p>邀好友同局，或在大厅寻一位弈友。</p></div>
      <span className="connection"><i data-online={connected} />{connected ? '联机服务已连接' : '正在连接联机服务'}</span>
    </header>
    <div className="lobby-layout">
      <section className="panel lobby-public" aria-label="公开对弈室">
        <header><h2>公开对弈室</h2><span className="muted">{shown.length} 间房</span></header>
        <div className="segmented room-filters" role="group" aria-label="按棋盘路数筛选">
          {[null, ...SIZES].map(value => <button key={value ?? 'all'} aria-pressed={value === filter}
            onClick={() => setFilter(value)}>{value ? value + ' 路' : '全部'}</button>)}
        </div>
        {shown.length ? <ul className="lobby-list">{shown.map(room => <li key={room.code}>
          <div><strong>{room.code}</strong><small>{room.size} 路 · {RULES[room.rules]} · {room.names.join('、')}</small></div>
          <span className="room-list-status">{ROOM_STATUS[room.status]}</span>
          <div className="room-list-actions">
            <button onClick={() => join(room.code, true)} disabled={disabled} aria-label={'观战房间 ' + room.code}>
              <Eye size={16} /> 观战{room.spectators ? ' ' + room.spectators : ''}</button>
            {room.status === 'waiting' && <button className="primary" onClick={() => join(room.code)} disabled={disabled}>加入</button>}
          </div>
        </li>)}</ul> : <div className="empty-panel"><UsersRound size={25} />
          <p>{!connected ? '连接成功后将显示公开房间。' : filter ? `暂时没有 ${filter} 路的公开房间。` : '大厅暂时没有公开房间。'}</p>
        </div>}
      </section>
      <section className="panel lobby-workbench" aria-label="快速开局">
        <h2>快速开局</h2>
        <div className="nickname-row">
          {nickname === null ? <><span className="muted">联机昵称</span><strong>{name}</strong>
            <button className="icon-button" title="编辑昵称" aria-label="编辑昵称" onClick={() => setNickname(name)}><Pencil size={16} /></button></>
            : <form onSubmit={event => { event.preventDefault(); if (nickname.trim()) { rename(nickname.trim()); setNickname(null) } }}>
              <input autoFocus aria-label="联机昵称" maxLength={18} value={nickname} onChange={event => setNickname(event.target.value)} />
              <button disabled={!nickname.trim()}>保存</button><button type="button" onClick={() => setNickname(null)}>取消</button></form>}
        </div>
        <div className="segmented" role="group" aria-label="开局方式">
          {(Object.keys(TOOLS) as (keyof typeof TOOLS)[]).map(key =>
            <button key={key} aria-pressed={tool === key} onClick={() => setTool(key)}>{TOOLS[key]}</button>)}
        </div>
        {tool === 'create' && <div className="lobby-tool">
          <p>设置规则与用时，选择公开对弈或私密邀请。</p>
          <button className="primary" onClick={create} disabled={disabled}>创建房间 <ArrowRight size={16} /></button>
        </div>}
        {tool === 'join' && <form className="lobby-tool" onSubmit={event => {
          event.preventDefault()
          if (!disabled && /^[A-Z2-9]{6}$/.test(parsed)) join(parsed)
        }}>
          <label>房间码或邀请链接<input placeholder="例如 ABC234" autoComplete="off" value={code} onChange={event => setCode(event.target.value)} /></label>
          <button className="primary" disabled={disabled || !/^[A-Z2-9]{6}$/.test(parsed)}>加入房间 <ArrowRight size={16} /></button>
        </form>}
        {tool === 'match' && <div className="lobby-tool">
          <label>快速匹配棋盘规格<select value={size} onChange={event => setSize(Number(event.target.value) as BoardSize)}>
            {SIZES.map(n => <option key={n} value={n}>{n} 路</option>)}
          </select></label>
          <button className="primary" disabled={disabled} onClick={() => match(size)}>开始匹配 <ArrowRight size={16} /></button>
        </div>}
      </section>
    </div>
  </main>
}
