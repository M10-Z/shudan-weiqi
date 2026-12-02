import { useCallback, useEffect, useRef } from 'react'
import type { SearchInput } from '../ai/search'
import type { WorkerReply, WorkerRequest } from '../ai/worker'

export function useAi() {
  const sequence = useRef(0)
  const active = useRef<{ worker: Worker; reject: (reason: unknown) => void } | null>(null)
  const cancel = useCallback(() => {
    active.current?.worker.terminate()
    active.current?.reject(new DOMException('搜索已取消', 'AbortError'))
    active.current = null
  }, [])
  useEffect(() => cancel, [cancel])

  const search = useCallback((input: SearchInput) => {
    cancel()
    return new Promise<number | null>((resolve, reject) => {
      const requestId = ++sequence.current
      const worker = new Worker(new URL('../ai/worker.ts', import.meta.url), { type: 'module' })
      active.current = { worker, reject }
      const close = () => { worker.terminate(); active.current = null }
      worker.onmessage = ({ data }: MessageEvent<WorkerReply>) => {
        if (requestId !== data.requestId || active.current?.worker !== worker) return
        close()
        if ('error' in data) reject(new Error(data.error))
        else resolve(data.point)
      }
      worker.onerror = () => { close(); reject(new Error('无法启动本地 AI')) }
      worker.postMessage({ requestId, input } satisfies WorkerRequest)
    })
  }, [cancel])

  return { search, cancel }
}
