import { CircleHelp, History, Palette, Volume2, VolumeX } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { NAV_MODES } from '../gameSession'
import type { NavMode } from '../gameSession'
import type { Material, MoveNumbers, Theme } from './GoBoard'
import { FullscreenButton } from './BoardControls'

export interface Preferences {
  theme: Theme; material: Material; coordinates: boolean; numbers: MoveNumbers; muted: boolean
  showAtari: boolean; confirmPlacement: boolean
}
export const MATERIAL_NAMES: Record<Material, string> = { kaya: '榧木', bamboo: '青竹', paper: '素笺', walnut: '胡桃' }
const THEMES: Record<Theme, string> = { paper: '宣纸', celadon: '青瓷', night: '夜弈' }
export const THEME_COLORS: Record<Theme, string> = { paper: '#F5F2EB', celadon: '#ECF1EE', night: '#131211' }
const DEFAULTS: Preferences = {
  theme: 'paper', material: 'kaya', coordinates: true, numbers: 0, muted: false, showAtari: false, confirmPlacement: false,
}
export const PREFS_KEY = 'shudan.preferences.v1'
export function getPreferences(): Preferences {
  try {
    const saved = JSON.parse(localStorage.getItem(PREFS_KEY) ?? '{}') as Partial<Preferences>
    return {
      theme: saved.theme && Object.hasOwn(THEMES, saved.theme) ? saved.theme : DEFAULTS.theme,
      material: saved.material && Object.hasOwn(MATERIAL_NAMES, saved.material) ? saved.material : DEFAULTS.material,
      coordinates: typeof saved.coordinates === 'boolean' ? saved.coordinates : DEFAULTS.coordinates,
      numbers: saved.numbers === 'all' || saved.numbers === 1 || saved.numbers === 5 ? saved.numbers : 0,
      muted: saved.muted === true,
      showAtari: saved.showAtari === true,
      confirmPlacement: saved.confirmPlacement === true,
    }
  } catch { return DEFAULTS }
}

export function Navigation({ mode, setMode, prefs, update, showHistory, showHelp, fullscreen, toggleFullscreen, hasBoard }: {
  mode: NavMode; setMode: (mode: NavMode) => void; prefs: Preferences;
  update: (patch: Partial<Preferences>) => void; showHistory: () => void; showHelp: () => void
  fullscreen: boolean; toggleFullscreen: () => void; hasBoard: boolean
}) {
  const appearance = useRef<HTMLDetailsElement>(null)
  useEffect(() => {
    function closeOutside(event: PointerEvent) {
      const menu = appearance.current
      if (menu?.open && event.target instanceof Node && !menu.contains(event.target)) menu.open = false
    }
    document.addEventListener('pointerdown', closeOutside)
    return () => document.removeEventListener('pointerdown', closeOutside)
  }, [])
  return <header className="topbar"><div className="topbar-inner">
    <div className="brand"><img src="/seal.svg" width="34" height="34" alt="" /><span>手谈</span></div>
    <nav className="mode-nav" aria-label="主导航">
      {(Object.keys(NAV_MODES) as NavMode[]).map(key =>
        <button type="button" key={key} aria-current={key === mode ? 'page' : undefined}
          onClick={() => { if (appearance.current) appearance.current.open = false; setMode(key) }}>{NAV_MODES[key]}</button>)}
    </nav>
    <div className="nav-tools">
      <FullscreenButton active={fullscreen} toggle={toggleFullscreen} disabled={!hasBoard} />
      <button className="icon-button" onClick={showHistory} title="历史对局" aria-label="历史对局"><History size={19} /></button>
      <button className="icon-button" onClick={() => update({ muted: !prefs.muted })} title={prefs.muted ? '开启音效' : '静音'}
        aria-label={prefs.muted ? '开启音效' : '静音'} aria-pressed={prefs.muted}>
        {prefs.muted ? <VolumeX size={19} /> : <Volume2 size={19} />}
      </button>
      <details className="appearance" ref={appearance} onKeyDown={event => {
        if (event.key === 'Escape' && appearance.current?.open) {
          appearance.current.open = false
          appearance.current.querySelector('summary')?.focus()
          event.stopPropagation()
        }
      }}>
        <summary className="icon-button" title="主题与棋盘" aria-label="主题与棋盘"><Palette size={19} /></summary>
        <div className="appearance-menu">
          <fieldset><legend>界面主题</legend><div className="segmented">
            {(Object.keys(THEMES) as Theme[]).map(theme => <button key={theme} aria-pressed={prefs.theme === theme}
              onClick={() => update({ theme })}>{THEMES[theme]}</button>)}
          </div></fieldset>
          <fieldset><legend>棋盘材质</legend><div className="segmented">
            {(Object.keys(MATERIAL_NAMES) as Material[]).map(material => <button key={material} aria-pressed={prefs.material === material}
              onClick={() => update({ material })}>{MATERIAL_NAMES[material]}</button>)}
          </div></fieldset>
          {([['coordinates', '棋盘坐标'], ['showAtari', '叫吃提示'], ['confirmPlacement', '落子确认']] as const).map(([key, label]) =>
            <label key={key} className="appearance-row">{label}
              <input type="checkbox" checked={prefs[key]} onChange={event => update({ [key]: event.target.checked })} /></label>)}
          <label className="appearance-row">手数显示<select value={prefs.numbers} onChange={event => {
            const value = event.target.value
            update({ numbers: value === 'all' ? value : Number(value) as MoveNumbers })
          }}><option value="0">关闭</option><option value="1">最近 1 手</option><option value="5">最近 5 手</option><option value="all">全部</option></select></label>
        </div>
      </details>
      <button className="icon-button" onClick={showHelp} title="规则与快捷键" aria-label="规则与快捷键"><CircleHelp size={19} /></button>
    </div>
  </div></header>
}
