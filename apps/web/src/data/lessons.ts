import { BLACK } from '@shudan/go-engine'
import type { Color, GameConfig, MoveError, Setup } from '@shudan/go-engine'
import type { BoardMark } from '../components/GoBoard'

export const STUDY_CONFIG: GameConfig = { size: 9, rules: 'chinese', komi: 7.5, handicap: 0 }

export function point(coordinate: string): number {
  if (!/^[a-i]{2}$/.test(coordinate)) throw new Error('无效的 9 路坐标 ' + coordinate)
  return (coordinate.charCodeAt(1) - 97) * 9 + coordinate.charCodeAt(0) - 97
}
export const points = (coordinates: string) => coordinates.trim() ? coordinates.trim().split(/\s+/).map(point) : []
export function setup(black: string, white: string, toPlay: Color = BLACK): Setup {
  return { black: points(black), white: points(white), toPlay }
}
export function marks(kind: BoardMark['kind'], coordinates: string) {
  return points(coordinates).map(at => ({ point: at, kind }))
}

export interface LessonStep {
  title: string
  setup: Setup
  prompt: string
  expectedPoints: number[]
  hintPoint: number
  hint: string
  wrong: string
  explanation: string
  marks?: BoardMark[]
  prelude?: number[]
  reply?: number[]
  illegal?: { point: number; error: MoveError; feedback: string }
}
interface Lesson { id: string; title: string; summary: string; steps: LessonStep[] }

type Exercise = Omit<LessonStep, 'expectedPoints' | 'hintPoint' | 'prelude' | 'reply'> & {
  answer: string; alternatives?: string; prelude?: string; reply?: string
}
function step({ answer, alternatives = '', prelude = '', reply = '', ...exercise }: Exercise): LessonStep {
  return { ...exercise, expectedPoints: [point(answer), ...points(alternatives)], hintPoint: point(answer),
    prelude: points(prelude), reply: points(reply) }
}

export const LESSONS: Lesson[] = [
  { id: 'liberties', title: '认识「气」与提子', summary: '从角、边到中央，找出棋块最后一口气。', steps: [
    step({ title: '角上的一口气', setup: setup('ba', 'aa'), marks: [...marks('target', 'aa'), ...marks('liberty', 'ab')],
      prompt: '白棋贴着两条边。观察绿点，黑棋落在哪里能立刻提子？', answer: 'ab',
      hint: '只数沿横线或竖线相邻的空点。', wrong: '角上只有两个相邻交点，斜线对角不算气。', explanation: '黑棋填掉最后一口气，角上的白子被提走。' }),
    step({ title: '边上的一口气', setup: setup('ba cb', 'ca'), marks: marks('target', 'ca'),
      prompt: '这一回气点没有标出来。请沿棋盘边缘找出白子的唯一空邻点。', answer: 'da',
      hint: '白棋左边和下方都已经被占住。', wrong: 'B9 和 C8 都是黑棋。沿上边再找另一侧的空点。',
      explanation: 'D9 是最后一口气，黑棋落下后白棋被提走。' }),
    step({ title: '中央棋块共用气', setup: setup('dc cd ed ce ee', 'dd de'), marks: marks('target', 'dd de'),
      prompt: '两颗连着的白子共用一口气。找出它们最后的出口。', answer: 'df',
      hint: '沿着两颗白棋的外缘走一圈。', wrong: '两颗白棋已经连成一块，应当一起数气。', explanation: '黑棋在棋块下方紧气，两颗白棋同时被提。' }),
  ] },
  { id: 'suicide', title: '禁着点与反提', summary: '判断落子后还有没有气，记得先检查能否提子。', steps: [
    step({ title: '围住的空点', setup: setup('ee', 'ba ab'), marks: marks('cross', 'aa'),
      prompt: '角上打叉处没有气。选一个能和中央黑棋相连的空点。', answer: 'ed', alternatives: 'de fe ef',
      illegal: { point: point('aa'), error: 'suicide', feedback: '黑棋落在角上没有气，两颗白棋还各有气，因此这里是自杀禁着点。' },
      hint: '沿中央黑棋的任一条线向外走一格。', wrong: '请让这手直接连接中央黑棋。', explanation: '新落的棋子与原有黑子连成一块，共用外侧的气。' }),
    step({ title: '先提掉对方', setup: setup('ca bb', 'ba ab'), marks: marks('target', 'ba'),
      prompt: '同一个角点现在是合法的。请黑棋在角上提掉一颗白棋。', answer: 'aa',
      hint: '白棋 B9 只剩角上的一口气。', wrong: '先找哪颗白棋只有一口气，再把那口气填掉。', explanation: '先提白子，黑子便获得了新气；这个角形成了劫。' }),
  ] },
  { id: 'ko', title: '打劫与寻劫材', summary: '从提劫、禁回提到交换劫材。', steps: [
    step({ title: '提起一颗劫子', setup: setup('ca bb', 'ba ab'),
      prompt: '黑先，提掉角边的一颗白子，观察对方能否立即提回。', answer: 'aa',
      hint: '先数 B9 的气。', wrong: '请找黑棋落下后能立刻提白且自身仅剩一气的位置。', explanation: '黑棋提劫后，白棋不能立即在原点回提。' }),
    step({ title: '到别处找劫材', setup: setup('ca bb fb ga', 'ba ab fa'), prelude: 'aa',
      prompt: '白棋不能立即回提。请在上边另一处紧黑棋的气，威胁提子。', answer: 'gb', reply: 'ha',
      illegal: { point: point('ba'), error: 'ko', feedback: '立即回提会还原前一局面。先在别处下一手，让黑棋应对。' },
      hint: '利用上边的白子，把 G9 的黑棋逼到只剩一气。', wrong: '这手需要威胁上边的黑棋，才能让对方考虑接应。',
      explanation: '白棋紧气，黑棋向右接出。双方棋形已变化，白棋获得回提机会。' }),
    step({ title: '兑现回提', setup: setup('ca bb fb ga', 'ba ab fa'), prelude: 'aa gb ha',
      prompt: '白棋的劫材得到回应，现在请提回左上角。', answer: 'ba',
      hint: '回到刚刚被提走的白棋位置。', wrong: '劫材交换已经完成，现在可以回到角上。', explanation: '白棋回提。接下来由黑棋寻找自己的劫材。' }),
  ] },
  { id: 'eyes', title: '真眼、假眼与做活', summary: '借角边的形状看清假眼，再用要点分出两只眼。', steps: [
    step({ title: '破掉角上的假眼', setup: setup('ca ac', 'ba ab'), marks: marks('triangle', 'aa'),
      prompt: '白棋把左上角围起来了。黑棋走哪里能让围眼的两颗白棋同时只剩一口气？',
      answer: 'bb', hint: '两颗白棋连不起来，检查它们共享的外侧紧气点。', wrong: '直接填角上空点提不到棋，先紧外面两颗白子的共用气。',
      explanation: '黑棋占住斜角后，两颗白棋只共用角上一气；下一手角上可双提。', reply: 'ee aa' }),
    step({ title: '分出两只真眼', setup: setup('ab bb cb db eb ea', ''),
      prompt: '黑棋沿上边围着 A9 至 D9。补一手，让里面变成两块互不相通的眼空。', answer: 'ba', alternatives: 'ca',
      hint: '填中间的一格，给两侧各留出一片空。', wrong: '补在外边不会分隔眼空；应选上边四个空点的中间。', explanation: '相连黑棋围住了两块独立眼空，白棋不能靠紧外气同时填掉它们。' }),
  ] },
  { id: 'tesuji', title: '常用吃子手筋', summary: '用短征、枷吃和倒扑体会三种捕捉方式。', steps: [
    step({ title: '征子', setup: setup('dc cd ce fd', 'dd'), marks: marks('target', 'dd'),
      prompt: '黑棋先紧气，把白棋往下赶，观察白棋逃到哪里。', answer: 'ed', reply: 'de df ee ef fe',
      hint: '从白子的右侧下手。', wrong: '先逼白棋向下逃，这样右侧黑棋还能在下一手紧气。', explanation: '这几手组成征子的阶梯。继续征之前，须先检查远处有没有白棋引征。' }),
    step({ title: '枷吃', setup: setup('ba cb cc bd ad', 'bb'), marks: marks('target', 'bb'),
      prompt: '不必直接紧气。黑棋在左边哪一格能封住白棋向左、向上的出路？', answer: 'ac', reply: 'bc ab',
      hint: '在 A 列距离白棋斜下方一步处封口。', wrong: '直接紧气容易让白棋沿边逃，先占逃跑路线外侧。', explanation: '黑棋先罩住外围，白棋向下钻仍只剩左边一气，黑棋即可提掉。' }),
    step({ title: '倒扑', setup: setup('da bb cb', 'aa ba ca bc ad'), marks: marks('target', 'ba'),
      prompt: '黑棋先把一颗子送到左边，让白棋提掉，再从原处反提。', answer: 'ac', reply: 'ab ac',
      hint: '先在 A7 送一颗黑子，再数白棋提子后剩下的气。', wrong: '这题要先从外侧逼白棋应手。', explanation: '白棋提子后连成一块，却仍只有一气。黑棋回到 A7，一举反提四颗白子。' }),
  ] },
  { id: 'opening', title: '角边与星位行棋', summary: '从空角到挂角、守角，先在棋盘边界上争效率。', steps: [
    step({ title: '先占空角', setup: setup('', ''), marks: marks('liberty', 'cc gc cg gg'),
      prompt: '取中央或先占空角？请落在任一角星。', answer: 'cc', alternatives: 'gc cg gg',
      hint: '角上的两条边天然帮你围地。', wrong: '请选棋盘四个角星之一，角上围出相同实空需要的棋子更少。', explanation: '角只需围两侧，边需围三侧，中央四面开阔。' }),
    step({ title: '小飞挂角', setup: setup('gg', 'cc'),
      prompt: '白棋占左上角星。黑棋从上边小飞挂角，保留沿边展开的空间。', answer: 'eb',
      hint: '从 C7 向右两列、向上一行。', wrong: '小飞是两格加一格。请沿上边选择挂角点。', explanation: '小飞挂从侧面接近角棋，兼顾进入角部与沿边发展。' }),
    step({ title: '沿边守角', setup: setup('cc', 'gg'),
      prompt: '黑棋已占左上角星，向上边小飞守角。', answer: 'eb',
      hint: '试着从星位向上边走一个小飞。', wrong: '黑棋守自己的角，要从左上角星算起，沿上边展开。', explanation: '这一手同时照应角地和上边。对手若在另一侧较强，也可以考虑换一侧守角。' }),
  ] },
]
