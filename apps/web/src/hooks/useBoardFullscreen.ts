import { useEffect, useRef, useState } from 'react'

export function useBoardFullscreen() {
  const root = useRef<HTMLDivElement>(null)
  const request = useRef(0)
  const [native, setNative] = useState(false)
  const [fallback, setFallback] = useState(false)

  useEffect(() => {
    function sync() {
      const active = document.fullscreenElement === root.current
      setNative(active)
      if (active) setFallback(false)
    }
    document.addEventListener('fullscreenchange', sync)
    return () => document.removeEventListener('fullscreenchange', sync)
  }, [])

  const active = native || fallback
  useEffect(() => {
    if (!active) return
    document.body.classList.add('board-immersed')
    return () => document.body.classList.remove('board-immersed')
  }, [active])

  function exit() {
    request.current++
    setFallback(false)
    if (document.fullscreenElement === root.current && typeof document.exitFullscreen === 'function') {
      void document.exitFullscreen().catch(() => {})
    }
  }

  async function toggle() {
    const element = root.current
    if (!element) return
    if (active || document.fullscreenElement === element) { exit(); return }
    const id = ++request.current
    try {
      if (typeof element.requestFullscreen !== 'function') { setFallback(true); return }
      await element.requestFullscreen()
      if (request.current !== id) {
        if (document.fullscreenElement === element) await document.exitFullscreen()
        return
      }
      setNative(document.fullscreenElement === element)
      setFallback(document.fullscreenElement !== element)
    } catch {
      if (request.current === id) setFallback(true)
    }
  }

  return { root, active, exit, toggle }
}
