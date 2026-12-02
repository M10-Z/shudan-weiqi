import { ArrowRight, Check, ChevronLeft, ChevronRight, GraduationCap } from 'lucide-react'
import { useMemo, useState } from 'react'
import { ACADEMY_CURRICULUM, ACADEMY_STAGES, academyFrameGame } from '../data/academyCurriculum'
import type { AcademyLecture, AcademyLink, AcademyStage } from '../data/academyCurriculum'
import { GLOSSARY, GLOSSARY_CATEGORIES } from '../data/glossary'
import type { GlossaryCategory } from '../data/glossary'
import { LESSONS } from '../data/lessons'
import type { StudyProgress } from '../data/studyProgress'
import { StudyBoard, useStudyKeys } from './StudyBoard'
import type { StudyBoardSettings } from './StudyBoard'
import { StudyExercise } from './StudyExercise'

interface AcademyProps {
  board: StudyBoardSettings
  progress: StudyProgress
  updateProgress: (update: (state: StudyProgress) => StudyProgress) => void
  openStudy: (target: AcademyLink) => void
}

export function AcademyView(props: AcademyProps) {
  const { progress } = props
  const [mode, setMode] = useState<'courses' | 'glossary'>('courses')
  const [category, setCategory] = useState<GlossaryCategory | 'all'>('all')
  const [query, setQuery] = useState('')
  const [stage, setStage] = useState<AcademyStage>(0)
  const [id, setId] = useState(ACADEMY_CURRICULUM[0].id)
  const lectures = ACADEMY_CURRICULUM.filter(lecture => lecture.stage === stage)
  const lecture = lectures.find(item => item.id === id) ?? lectures[0]
  const number = ACADEMY_CURRICULUM.indexOf(lecture) + 1
  const total = ACADEMY_CURRICULUM.length
  return <main className={mode === 'courses' ? 'stage study-stage' : 'stage glossary-stage'} aria-label="手谈学堂">
    <header className="study-heading academy-heading">
      <div className="section-line"><h1>手谈学堂</h1><span className="muted" id="academy-progress">已完成 {progress.academy.length} / {total} 讲</span></div>
      <progress aria-labelledby="academy-progress" value={progress.academy.length} max={total} />
      <div className="segmented academy-modes" role="group" aria-label="学堂板块">
        <button aria-pressed={mode === 'courses'} onClick={() => setMode('courses')}>系统课程（{total} 讲）</button>
        <button aria-pressed={mode === 'glossary'} onClick={() => setMode('glossary')}>术语与谚语速查</button>
      </div>
      {mode === 'courses' && <>
      <div className="segmented academy-stages" role="group" aria-label="教学阶段">
        {ACADEMY_STAGES.map((label, index) => {
          const [rank, topic] = label.split('·')
          return <button key={label} aria-label={label} aria-pressed={stage === index} onClick={() => setStage(index as AcademyStage)}>
            <span>{rank}</span><span>{topic}</span>
          </button>
        })}
      </div>
      <label className="academy-select">选择讲次<select value={lecture.id} onChange={event => setId(event.target.value)}>
        {lectures.map(item => <option key={item.id} value={item.id}>
          {progress.academy.includes(item.id) ? '已完成 · ' : ''}第 {ACADEMY_CURRICULUM.indexOf(item) + 1} 讲 · {item.title}
        </option>)}
      </select></label>
      </>}
    </header>
    {mode === 'courses' ? <LectureView key={lecture.id} {...props} lecture={lecture} number={number} />
      : <GlossaryView {...{ category, setCategory, query, setQuery }} />}
  </main>
}

function searchable(text: string) {
  return text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
}

function GlossaryView({ category, setCategory, query, setQuery }: {
  category: GlossaryCategory | 'all'
  setCategory: (value: GlossaryCategory | 'all') => void
  query: string
  setQuery: (value: string) => void
}) {
  const keywords = searchable(query).trim().split(/\s+/).filter(Boolean)
  const entries = GLOSSARY.filter(entry => {
    if (category !== 'all' && entry.category !== category) return false
    const text = searchable([entry.term, entry.pinyin, entry.english, entry.summary, entry.tip].join(' '))
    return keywords.every(keyword => text.includes(keyword))
  })
  return <section className="panel academy-glossary" aria-label="术语与谚语速查">
    <div className="glossary-controls">
      <label>关键词<input type="search" value={query} onChange={event => setQuery(event.target.value)}
        placeholder="搜术语、拼音或英文" /></label>
      <label>词条分类<select value={category} onChange={event => setCategory(event.target.value as GlossaryCategory | 'all')}>
        <option value="all">全部类别</option>
        {GLOSSARY_CATEGORIES.map(name => <option key={name}>{name}</option>)}
      </select></label>
    </div>
    <p className="muted" role="status">{entries.length ? `显示 ${entries.length} / ${GLOSSARY.length} 条` : '没有匹配词条。试试其他关键词或类别。'}</p>
    <ul className="glossary-list">
      {entries.map(entry => <li key={entry.id}>
        <div className="section-line"><h2>{entry.term}</h2><span>{entry.category}</span></div>
        <p className="muted">{entry.pinyin} <span aria-hidden="true">·</span> <span lang="en">{entry.english}</span></p>
        <p>{entry.summary}</p>
        <p className="glossary-tip"><strong>实战</strong> {entry.tip}</p>
      </li>)}
    </ul>
  </section>
}

function LectureView({ lecture, number, board, progress, updateProgress, openStudy }: AcademyProps & {
  lecture: AcademyLecture; number: number
}) {
  const [view, setView] = useState<'demo' | 'practice'>('demo')
  const [frameIndex, setFrameIndex] = useState(0)
  const [stepIndex, setStepIndex] = useState(0)
  const [solved, setSolved] = useState<number[]>([])
  const done = progress.academy.includes(lecture.id)
  const frame = lecture.frames[frameIndex]
  const game = useMemo(() => academyFrameGame(frame), [frame])
  const step = lecture.practice[stepIndex]
  const previous = frameIndex > 0 ? () => setFrameIndex(frameIndex - 1) : undefined
  const next = frameIndex + 1 < lecture.frames.length ? () => setFrameIndex(frameIndex + 1) : undefined
  useStudyKeys(view === 'demo' ? { ArrowLeft: previous, ArrowRight: next, Home: () => setFrameIndex(0),
    End: () => setFrameIndex(lecture.frames.length - 1) } : {})
  function completedStep() {
    const indices = solved.includes(stepIndex) ? solved : [...solved, stepIndex]
    setSolved(indices)
    const finished = indices.length === lecture.practice.length
    const foundations = LESSONS.filter(lesson => lecture.foundations?.includes(lesson.id)
      && lesson.steps.every(item => indices.includes(lecture.practice.indexOf(item))))
    updateProgress(state => {
      const basics = foundations.map(lesson => lesson.id).filter(id => !state.lessons.includes(id))
      if (!basics.length && (!finished || state.academy.includes(lecture.id))) return state
      return { ...state, lessons: [...state.lessons, ...basics],
        academy: finished && !state.academy.includes(lecture.id) ? [...state.academy, lecture.id] : state.academy }
    })
  }
  const demoControls = <>
    <button type="button" aria-label="上一帧" title="上一帧" disabled={!previous} onClick={previous}><ChevronLeft size={16} /></button>
    <button type="button" aria-label="下一帧" title="下一帧" disabled={!next} onClick={next}><ChevronRight size={16} /></button>
    <button type="button" onClick={() => setView('practice')}>随堂实操</button>
  </>
  return <>
    {view === 'demo' ? <>
      <StudyBoard {...board} game={game} marks={frame.marks} controls={demoControls}
        status={frame.title + ' · ' + (board.fullscreen ? frame.explanation : `${frameIndex + 1} / ${lecture.frames.length} 帧`)} />
      <section className="panel study-exercise" aria-label="互动演示棋盘">
        <small>演示 {frameIndex + 1} / {lecture.frames.length}</small>
        <h2>{frame.title}</h2><p>{frame.explanation}</p>
        <div className="control-row">{demoControls}</div>
        <label className="variant-control">演示步骤<select value={frameIndex} onChange={event => setFrameIndex(+event.target.value)}>
          {lecture.frames.map((item, index) => <option key={item.title} value={index}>{index + 1} · {item.title}</option>)}
        </select></label>
      </section>
    </> : <StudyExercise key={stepIndex} drill={{ step }} board={board} complete={completedStep}
      previous={stepIndex > 0 ? () => setStepIndex(stepIndex - 1) : undefined}
      next={stepIndex + 1 < lecture.practice.length ? () => setStepIndex(stepIndex + 1) : undefined}
      resetLabel="重置本步" detail={`随堂实操 ${stepIndex + 1} / ${lecture.practice.length}${solved.includes(stepIndex) ? ' · 已完成' : ''}`} />}
    <article className="panel academy-article">
      <header>
        <div className="section-line"><small>第 {number} 讲</small>{done && <span className="completion"><Check size={15} /> 已完成</span>}</div>
        <h2>{lecture.title}</h2><p>{lecture.goal}</p>
      </header>
      <div className="segmented" role="group" aria-label="教学棋盘方式">
        <button aria-pressed={view === 'demo'} onClick={() => setView('demo')}>分步演示</button>
        <button aria-pressed={view === 'practice'} onClick={() => setView('practice')}>随堂实操</button>
      </div>
      {lecture.sections.map(section => <section key={section.title} className="lecture-section">
        <h3>{section.title}</h3>{section.paragraphs.map(paragraph => <p key={paragraph}>{paragraph}</p>)}
      </section>)}
      <aside className="mnemonic"><h3>核心口诀</h3><p>{lecture.mnemonic}</p></aside>
      <section className="lecture-section"><h3>常见误区</h3><p>{lecture.mistake}</p></section>
      <div className="academy-next">
        <span className="muted"><GraduationCap size={17} /> 随堂实操 {done ? lecture.practice.length : solved.length} / {lecture.practice.length}</span>
        <button onClick={() => openStudy(lecture.link)}>{lecture.linkLabel} <ArrowRight size={16} /></button>
      </div>
    </article>
  </>
}
