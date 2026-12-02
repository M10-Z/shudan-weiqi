import type { Color, TimeControl } from './types.js'

export interface SideClock { mainMs: number; periods: number; remainingMs: number }
export interface ClockState { black: SideClock; white: SideClock }
export const sideKey = (color: Color) => color === 1 ? 'black' as const : 'white' as const

export function newClocks(control: TimeControl): ClockState {
  const side = { mainMs: control.mainMs, periods: control.periods, remainingMs: control.periodMs }
  return { black: { ...side }, white: { ...side } }
}

export function elapseClock(side: SideClock, elapsedMs: number, periodMs: number): SideClock {
  const elapsed = Math.max(0, elapsedMs)
  if (elapsed <= side.mainMs) return { ...side, mainMs: side.mainMs - elapsed }
  const overtime = elapsed - side.mainMs
  if (overtime < side.remainingMs) return { ...side, mainMs: 0, remainingMs: side.remainingMs - overtime }
  const consumed = 1 + Math.floor((overtime - side.remainingMs) / periodMs)
  const periods = Math.max(0, side.periods - consumed)
  return { mainMs: 0, periods, remainingMs: periods ? periodMs - (overtime - side.remainingMs) % periodMs : 0 }
}

export function advanceClocks(
  clocks: ClockState, color: Color, elapsedMs: number, control: TimeControl, completeTurn = false,
): ClockState {
  const key = sideKey(color)
  const side = elapseClock(clocks[key], elapsedMs, control.periodMs)
  if (completeTurn && side.periods > 0) side.remainingMs = control.periodMs
  return { ...clocks, [key]: side }
}

export function remainingClockMs(side: SideClock, control: TimeControl): number {
  return side.mainMs + side.remainingMs + Math.max(0, side.periods - 1) * control.periodMs
}
