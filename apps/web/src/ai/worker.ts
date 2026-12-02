import { pickMove } from './search'
import type { SearchInput } from './search'

export interface WorkerRequest { requestId: number; input: SearchInput }
export type WorkerReply = { requestId: number; point: number | null } | { requestId: number; error: string }
const worker = self as unknown as DedicatedWorkerGlobalScope
worker.onmessage = ({ data }: MessageEvent<WorkerRequest>) => {
  const { requestId, input } = data
  const started = performance.now()
  try {
    const point = pickMove(input)
    const pacing = input.difficulty === 'easy' ? 220 : input.difficulty === 'medium' ? 330 : 0
    setTimeout(() => worker.postMessage({ requestId, point } satisfies WorkerReply), Math.max(0, pacing - (performance.now() - started)))
  } catch {
    worker.postMessage({ requestId, error: 'AI 搜索失败，请重试' } satisfies WorkerReply)
  }
}
