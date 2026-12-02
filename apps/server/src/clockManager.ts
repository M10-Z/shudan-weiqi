import { advanceClocks, newClocks, sideKey } from '@shudan/go-engine'
import type { ClockState, ClockView, Color, TimeControl } from '@shudan/go-engine'

export class ClockManager {
  private clocks: ClockState
  private running: Color | null = null
  private startedAt = 0

  constructor(readonly control: TimeControl, private readonly now: () => number) {
    this.clocks = newClocks(control)
  }

  view(at = this.now()): ClockView {
    return {
      clocks: this.running ? advanceClocks(this.clocks, this.running, at - this.startedAt, this.control) : this.clocks,
      running: this.running,
    }
  }

  expired(at = this.now()): Color | null {
    if (!this.running) return null
    const side = this.view(at).clocks[sideKey(this.running)]
    return side.mainMs <= 0 && side.periods <= 0 ? this.running : null
  }

  start(color: Color, at = this.now()) {
    this.running = color
    this.startedAt = at
  }

  pause(at = this.now(), completeTurn = false) {
    if (this.running) {
      this.clocks = advanceClocks(this.clocks, this.running, at - this.startedAt, this.control, completeTurn)
    }
    this.running = null
  }
}
