const KEY = 'shudan.study.v1'

export interface StudyProgress {
  academy: string[]
  lessons: string[]
  puzzles: string[]
  guess: { hits: number; total: number; best: number }
}

export function getStudyProgress(): StudyProgress {
  const fallback = { academy: [], lessons: [], puzzles: [], guess: { hits: 0, total: 0, best: 0 } }
  try {
    const data = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    if (!data) return fallback
    const ids = (value: unknown) => Array.isArray(value) ? [...new Set(value.filter((id): id is string => typeof id === 'string'))] : []
    const count = (value: unknown) => typeof value === 'number' && Number.isSafeInteger(value) && value > 0 ? value : 0
    const total = count(data.guess?.total)
    const hits = Math.min(total, count(data.guess?.hits))
    return { academy: ids(data.academy), lessons: ids(data.lessons), puzzles: ids(data.puzzles), guess: { hits, total, best: Math.min(hits, count(data.guess?.best)) } }
  } catch { return fallback }
}

export function saveStudyProgress(progress: StudyProgress) {
  try { localStorage.setItem(KEY, JSON.stringify(progress)) } catch { /* Progress stays available for this visit. */ }
}
