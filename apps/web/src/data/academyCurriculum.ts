import { BLACK, WHITE, createGame, importSgf, play, positionAt } from '@shudan/go-engine'
import type { BoardSize, Color, Game } from '@shudan/go-engine'
import type { BoardMark } from '../components/GoBoard'
import { KIFU_LIBRARY } from './kifuLibrary'
import { LESSONS, STUDY_CONFIG, marks, points, setup } from './lessons'
import type { LessonStep } from './lessons'

export const ACADEMY_STAGES = ['一阶·启蒙入门', '二阶·战术筑基', '三阶·全局大局', '四阶·中盘攻防', '五阶·官子与心法'] as const
export type AcademyStage = 0 | 1 | 2 | 3 | 4
export type AcademyLink =
  | { kind: 'kifu'; id: string; workspace?: 'replay' | 'guess' }
  | { kind: 'puzzle'; id: string }

interface DemoPosition {
  size: BoardSize
  black: number[]
  white: number[]
  toPlay: Color
  moves: number[]
}
export interface AcademyFrame {
  title: string
  explanation: string
  marks: BoardMark[]
  position: DemoPosition | { kifu: string; cursor: number; variant: number }
}
export interface AcademyLecture {
  id: string
  stage: AcademyStage
  title: string
  goal: string
  sections: { title: string; paragraphs: string[] }[]
  mnemonic: string
  mistake: string
  frames: AcademyFrame[]
  practice: LessonStep[]
  foundations?: string[]
  link: AcademyLink
  linkLabel: string
}

type MarkSpec = [BoardMark['kind'], string, string?]
function boardPoints(size: BoardSize, source: string) {
  return source.trim() ? source.trim().split(/\s+/).map(at => {
    const [x, y] = [...at].map(character => character.charCodeAt(0) - 97)
    if (!/^[a-s]{2}$/.test(at) || x >= size || y >= size) throw new Error('学堂坐标无效：' + at)
    return y * size + x
  }) : []
}
function boardMarks(size: BoardSize, specs: MarkSpec[]) {
  return specs.flatMap(([kind, source, label]) => boardPoints(size, source).map(point => ({ point, kind, label })))
}
function diagram(title: string, explanation: string, black: string, white: string,
  options: { size?: BoardSize; toPlay?: Color; moves?: string; marks?: MarkSpec[] } = {}): AcademyFrame {
  const size = options.size ?? 9
  return { title, explanation, position: { size, black: boardPoints(size, black), white: boardPoints(size, white),
    toPlay: options.toPlay ?? BLACK, moves: boardPoints(size, options.moves ?? '') },
    marks: boardMarks(size, options.marks ?? []) }
}
function section(title: string, ...paragraphs: string[]) { return { title, paragraphs } }
function kifu(title: string, explanation: string, id: string, cursor: number, variant = 0, specs: MarkSpec[] = []): AcademyFrame {
  const entry = KIFU_LIBRARY.find(item => item.id === id)!
  return { title, explanation, marks: boardMarks(entry.size, specs), position: { kifu: id, cursor, variant } }
}
function practice(title: string, black: string, white: string, answer: string,
  prompt: string, hint: string, wrong: string, explanation: string,
  options: { prelude?: string; replies?: string; toPlay?: Color; marks?: BoardMark[] } = {}): LessonStep {
  const [hintPoint, ...others] = points(answer)
  return { title, setup: setup(black, white, options.toPlay), prompt, expectedPoints: [hintPoint, ...others], hintPoint, hint, wrong, explanation,
    prelude: points(options.prelude ?? ''), reply: points(options.replies ?? ''), marks: options.marks }
}
const foundations = (...ids: string[]) => ids.flatMap(id => LESSONS.find(lesson => lesson.id === id)!.steps)

export function academyFrameGame(frame: AcademyFrame): Game {
  const position = frame.position
  if ('kifu' in position) {
    const entry = KIFU_LIBRARY.find(item => item.id === position.kifu)!
    return positionAt(importSgf(entry.sgf)[position.variant].game, position.cursor)
  }
  return position.moves.reduce((game, at) => {
    const result = play(game, at)
    if (!result.ok) throw new Error(frame.title + '的演示着法不合法：' + result.error)
    return result.game
  }, createGame({ ...STUDY_CONFIG, size: position.size }, position))
}

const starExercise = practice('任选一个角星', '', '', 'cc gc cg gg',
  '在四个角星任选一点，体会落在横竖线的交点。', '看棋盘上的四个角星。',
  'E5 是天元。这一步练习先占角，请选较靠近两条边的一个星位。', '棋子落在交点上。占角时两条边都可以借力。',
  { marks: marks('liberty', 'cc gc cg gg') })

export const ACADEMY_CURRICULUM: AcademyLecture[] = [
  { id: 'board-and-territory', stage: 0, title: '棋盘、落子与围地的本质', goal: '认清交点、星位和天元，理解对局为什么比围地。',
    sections: [
      section('棋盘与交点', '棋子落在横竖线的交点上。标准棋盘 19×19，共 361 个交点；13×13 和 9×9 适合快棋与练习。棋盘的黑圆点叫星位，正中央的星位叫天元。'),
      section('黑先与贴目', '分先局黑先白后，双方交替。为了补偿黑先的优势，中国规则常用白贴 7.5 目（3 又 3/4 子），日韩规则常用 6.5 目。常用的半目贴目让整数计数的分先局分出胜负。'),
      section('围地才是目标', '中国规则比较双方活子加围空的总量；按日韩数目法则比较围空与提子等。吃子能帮你消灭争地的对手，也可以通过阻挡和联络守住更大的范围。'),
    ], mnemonic: '落子在交点，黑白交替行；胜负比围地，吃子为护空。',
    mistake: '追着边角的两颗子走了十几手，给对方围出了大片地。先比较双方真正能守住的范围。',
    frames: [
      diagram('角星与天元', '四个绿点是 9 路角星，中央的 T 是天元。点击「随堂实操」亲手占一个角星。', '', '',
        { marks: [['liberty', 'cc gc cg gg'], ['circle', 'ee', 'T']] }),
      diagram('看终局围空', '黑守左边，白守右边，中间 E 列是共有空。比较两侧被各自棋墙围住的交点数量。', 'da db dc dd de df dg dh di', 'fa fb fc fd fe ff fg fh fi',
        { marks: [['target', 'be he'], ['triangle', 'ee']] }),
    ], practice: [starExercise], link: { kind: 'kifu', id: 'ninexnine-full' }, linkLabel: '看一盘完整的 9 路棋' },
  { id: 'liberties-and-capture', stage: 0, title: '「气」是棋子的呼吸', goal: '理解连接、切断和打吃，准确数清一块棋的气。',
    sections: [
      section('上下左右才算气', '相邻的空交点就是气，斜着接触的点不计。空旷处的单子在角上有两口气，边上三口，中央四口。棋子被挡之后只数仍然空着的邻点。'),
      section('连接与切断', '直线紧邻的同色棋子连成一块，共享整块的气。尖与飞虽然相互呼应，仍留有可切断的交点。要走断点前，先检查对方有没有两处互为接应的连接。'),
      section('打吃与提子', '只剩一口气就叫打吃或叫吃。再填这口气，整块棋立刻被提走。一手可以同时填掉多块棋最后的气。打吃前也要检查自己的气。'),
    ], mnemonic: '直连斜未接，角二边三腹四气；剩一叫打吃，气尽即提离。',
    mistake: '把斜对角两颗棋当成同一块，或只算被打吃棋子的气，漏掉紧贴的同伴提供的出口。',
    frames: [
      diagram('角上两气', '角上只有两个横竖相邻点。', 'aa', '', { marks: [['liberty', 'ba ab']] }),
      diagram('边上三气', '比角上多了沿边的出口。', 'ea', '', { marks: [['liberty', 'da fa eb']] }),
      diagram('中央四气', '四个方向都能向外延伸。', 'ee', '', { marks: [['liberty', 'de fe ed ef']] }),
      diagram('斜着相邻仍可切断', '黑二子斜邻。白若占方形中的一个空点，黑仍需检查另一个连接点。', 'dd ee', '', { marks: [['target', 'de ed']], toPlay: WHITE }),
    ], practice: foundations('liberties'), foundations: ['liberties'], link: { kind: 'puzzle', id: 'double-capture' }, linkLabel: '练习一手同时提两块' },
  { id: 'suicide-and-ko', stage: 0, title: '禁着点、反提与打劫', goal: '看懂自杀和反提的区别，亲手走完一次寻劫。',
    sections: [
      section('自杀禁着', '落子后整块己棋没有气，且这手不能提子，就不能下。判断要看整块，不只看刚落下的一颗。'),
      section('先提对方再数自己的气', '看似无气的交点若恰好是对方最后一口气，先提走对方。原来被占的点随即变成气，因此反提可以成立。'),
      section('打劫与寻劫材', '来回只提一颗棋且还原同一局面时，刚被提的一方不能立刻提回。先到别处找一手对方值得应的劫材，双方各走一步后再回提。本站也禁止重复此前的全局棋形，虚手除外。'),
    ], mnemonic: '无气不可落，能提即可行；打劫禁连提，别处先寻劫。',
    mistake: '看见虎口就以为永远不能进，或拿一个对手可以轻松忽略的小点当劫材。两者都要先算应手。',
    frames: [
      diagram('自杀禁着', 'A9 落黑会无气，旁边两颗白子仍各有气，无法提走。', '', 'ba ab', { marks: [['wrong', 'aa']] }),
      diagram('反提合法', '补上两个外侧黑子后，B9 的白子只剩 A9 一气。黑下 A9 会先提走 B9。', 'ca bb', 'ba ab', { marks: [['target', 'aa']] }),
      diagram('提劫之后', 'B9 是当前劫点。轮到白走，应先检查棋盘别处的威胁。', 'ca bb fb ga', 'ba ab fa', { moves: 'aa', marks: [['wrong', 'ba'], ['target', 'gb']] }),
    ], practice: foundations('suicide', 'ko'), foundations: ['suicide', 'ko'], link: { kind: 'puzzle', id: 'snapback' }, linkLabel: '用倒扑反提巩固数气' },
  { id: 'eyes-and-seki', stage: 0, title: '活棋的秘密：真眼、假眼与双活', goal: '辨别真假眼，理解双方都不能先紧气的局面。',
    sections: [
      section('两只独立真眼', '对方填其中一只单点真眼时，包围该眼的棋块仍有另一只眼作气；落子方无气又吃不到整块棋，所以进不来。较大的眼空得先判断能否被破眼或做成两眼。'),
      section('真假眼的斜角', '中腹单点眼常看四个斜角，通常要守住至少三个；边上两个斜角、角上一个斜角，要全部守住。斜角被对方占住时，围眼的棋子可能并未连稳，紧气后必须接住。'),
      section('双活与点目', '双活时双方若先下公共气，会把对手所需的最后几口气送到自己棋上。公气双方都不计目。连续虚手进入点目；中国数子法计活子和围空，日韩数目法计围空与提子、死子。'),
    ], mnemonic: '两只真眼活，假眼终成空；腹看三斜角，边角莫漏风。',
    mistake: '只看围出几个空点，没检查眼位外侧的棋是否连成一块，也没分清真眼与双活的公气。',
    frames: [
      diagram('两只独立的眼', 'A9 与 C9 分属同一黑棋块的两只眼，白进任何一个都提不走整块黑棋。', 'ab ba bb cb db da', '', { marks: [['circle', 'aa ca']] }),
      diagram('角上的假眼', '白有角上眼形，两颗白子却各自没有连接。B8 让两颗白子同时只剩角上一口气。', 'ca ac', 'ba ab', { marks: [['wrong', 'aa'], ['triangle', 'bb']] }),
      diagram('边路双活的公气', '此处用满盘边界简化双活。两块棋的气只有标出的两口公气，谁先填其中一个就会被对手从另一处整块提走。',
        'aa ba ca da ab bb cb db ac bc cc dc ad bd cd dd ae be ce de af bf cf df ag bg cg dg ah bh ch dh ai bi ci di',
        'ea fa ga ha ia eb fb gb hb ib fc gc hc ic ed fd gd hd id ee fe ge he ie ff gf hf if eg fg gg hg ig eh fh gh hh ih ei fi gi hi ii',
        { marks: [['liberty', 'ec ef']] }),
    ], practice: foundations('eyes'), foundations: ['eyes'], link: { kind: 'puzzle', id: 'two-eyes' }, linkLabel: '用一手把眼空分成两只眼' },
  { id: 'five-tesuji', stage: 1, title: '吃子五大基本功', goal: '从逃跑路线和气数辨认征子、枷吃、倒扑、接不归与滚打包收。',
    sections: [
      section('征子与枷吃', '征子交替从两侧打吃，把对方沿阶梯赶向边缘。开征前先看远处有没有引征子。枷吃先封逃跑路线的外围，往哪个方向钻都不会增加足够的气。'),
      section('扑与倒扑', '「扑」是故意往虎口送一颗子，迫使对手改变棋形。若对方提后整块仍只有一口气，回原点反提一串，就是倒扑。'),
      section('接不归与滚打包收', '接不归的要点是对方即使接上，整块仍只有一气。滚打包收则连续打吃，常夹着弃子，把对方逼成气短的一团，再从外面包收。'),
    ], mnemonic: '征子先看远方子，征不了时考虑枷；虎口送子试倒扑，粘上仍一气必拿。',
    mistake: '看见打一手能打吃就顺手走，结果帮对手添气。每一步都要先数对方应手后的气，并看看远方配合。',
    frames: [
      diagram('征子先看远方', 'D6 白棋要往右下跑。远方的引征子可能改变结果，别只看眼前两手。', 'dc cd ce fd', 'dd gg',
        { marks: [['target', 'ed'], ['triangle', 'gg']] }),
      diagram('枷吃罩网', '从外围走 A7。白棋向上向下的逃路会同时受到限制。', 'ba cb cc bd ad', 'bb', { marks: [['target', 'ac']] }),
      diagram('倒扑的落点', 'A7 的黑子会被提，但白提后只能共享 A7 这一气。', 'da bb cb', 'aa ba ca bc ad',
        { moves: 'ac ab', marks: [['target', 'ac']] }),
    ], practice: foundations('tesuji'), foundations: ['tesuji'], link: { kind: 'puzzle', id: 'corner-capture' }, linkLabel: '前往死活题库练习入门吃子' },
  { id: 'shape', stage: 1, title: '好形与愚形', goal: '识别虎口、竹节、跳和飞，判断何时局部连接已经足够。',
    sections: [
      section('稳形与轻形', '虎口用三颗子护住同一个空点；竹节的两列棋在两处互相照应，对方从一边断时可从另一边连。单关跳隔一个交点，小飞按日字步走，两者都比贴着长得快。'),
      section('三类低效率棋形', '空三角让三颗子拥挤地拐弯，常把已有的气和空闲空间占掉。裂形是被尖、刺分割成两部分，彼此难以照应。凝形是多手重复挤在安全棋形附近，投入多、所得少。'),
      section('先看威胁再选形', '对手威胁真正断开时，老实连接可能是正手；若两边互有接应，就有余地用虎、跳或飞争取范围。'),
    ], mnemonic: '虎口竹节稳如山，跳飞轻灵步幅宽；莫走无端空三角，切忌堆子成一团。',
    mistake: '每碰一手就紧贴粘住。先检查断开是否真的成立，再决定是否要走紧。',
    frames: [
      diagram('虎口、跳与空三角', '左侧虎口护住 C7，单关可向下发展。右侧三颗白子挤在一个直角上，叉号突出了空三角。', 'bc cb cd', 'ga ha hb',
        { marks: [['circle', 'cc'], ['target', 'cf'], ['wrong', 'gb']] }),
      diagram('小飞与凝形', '标 A 的黑子与角上的黑子呈小飞关系，步幅大。右侧同样多用几手挤作一团，新增的范围却很小。', 'cc eb', 'ge he gf hf gg hg',
        { marks: [['circle', 'eb', 'A'], ['wrong', 'hf']] }),
      diagram('竹节与裂形', '左侧两处空点互为接应。右侧白棋之间已有一枚黑子刺在中间，连接成本明显增大。', 'bb cb bd cd gd', 'fd hd ge',
        { marks: [['liberty', 'bc cc'], ['triangle', 'gd']] }),
    ], practice: [
      practice('补出一个虎口', 'cb bc', 'ed', 'dc', '黑已有 C8、B7 两颗子，再补右侧，护住 C7。',
        '虎口的三颗围子要和中心点直线相邻。', '填中心会挤成空三角。请在中心右侧形成虎口。', '黑仍留着 C7 作为连接要点，三子沿三个方向照应。'),
      practice('向中央单关跳', 'cc', 'bb cd', 'ec', '黑从 C7 沿这一行向中央跳一格，扩大活动范围。',
        '从 C7 数两列，保留中间一格。', '贴着下只有一步，太远又失去照应。', 'E7 与原黑子相隔一格，形成单关，也避开白从左侧的压迫。'),
    ], link: { kind: 'kifu', id: 'joseki-komoku-low' }, linkLabel: '观察托退定式的棋形' },
  { id: 'liberty-race', stage: 1, title: '对杀的艺术：数气、延气与紧气', goal: '区分外气、公气和眼内气，算出谁先提子。',
    sections: [
      section('先算各走几手', '分别数双方独占的外气和共享的公气，同一个点只记一次。简单无眼对杀中，若无接近手、延气或提劫，吃对方要占它的外气再处理公气；无公气时，双方同气通常先手胜。',
        '遇到紧气点进不去、扑后能反提，或者对方可伸长增加气，要把额外的接近手和延气应手算进去。试下双方各一手，再重新数。'),
      section('先紧外气，公气最后算', '填对方外气只减少它的气；先填公气通常两边都少一气，还把先手交给对方。先看对手能否立即从另一边提你。两块无眼棋公气较多时，也可能形成双活。'),
      section('有眼与大眼', '有眼的一方常能把眼保作最后一气，先填对方眼外的公气。若双方都有眼，较大的眼往往迫使对手多花几手扑填，但眼形、外气和接近手仍会改变结果。先看眼里能不能反提。'),
    ], mnemonic: '外气先数，公气后算；有眼留一气，大眼读扑填。',
    mistake: '把公气同时计入两方各自的外气，看到自己多一口就急着填。先模拟对方紧气后自己还有没有出口。',
    frames: [
      diagram('同气无公气，先紧者胜', '黑先紧白上边一气，白到角上紧黑，黑再向下提掉白子。圈的是黑留下的另一口气。', 'ba', 'ca',
        { moves: 'da aa cb', marks: [['liberty', 'bb'], ['target', 'ca']] }),
      diagram('公气过早填会自紧', '三角是白的外气，叉号是公气。若黑先走叉号，白可以从圈出的黑眼提走内侧黑棋。', 'ba bb ab ea eb ec dd cd bd', 'ca da db dc cc bc ac',
        { marks: [['triangle', 'ad'], ['wrong', 'cb'], ['circle', 'aa']] }),
      diagram('有眼一方先吃', '黑占白的外气，白若脱先，黑从公共气提吃；黑角眼仍在。', 'ba bb ab ea eb ec dd cd bd', 'ca da db dc cc bc ac',
        { moves: 'ad ee cb', marks: [['circle', 'aa'], ['target', 'cb']] }),
    ], practice: [practice('紧唯一的白外气', 'ba bb ab ea eb ec dd cd bd', 'ca da db dc cc bc ac', 'ad',
      '白只有一口外气和一口公气。请先选只减少白棋气数的地方。', '沿白棋外沿找一个不接触角上黑块的空点。',
      '先占公气会把自己的角眼变成最后一气。', '白现在只剩公气，黑还保有角眼。白在远处走一手后，黑可以从公气提白。',
      { replies: 'ee' })],
    link: { kind: 'puzzle', id: 'eye-vs-no-eye' }, linkLabel: '完成有眼对杀的全部着法' },
  { id: 'basic-eye-shapes', stage: 1, title: '常见死活基本型：从三点眼到刀把五', goal: '认出直三、曲三、直四、曲四、丁四和刀把五的分眼要点。',
    sections: [
      section('三点眼的要点重合', '在外面封严且不带附加手段的基本型里，直三看中点，曲三看拐点。守方先走可分出两眼，攻方先点同一处就能破眼。'),
      section('四点眼要看空点怎么连', '标准直四和普通曲四都有两个互为接应的分眼点；对方占一处，就看另一处。丁四的三个枝梢却都连在同一个中枢，先点中枢会让守方无法分眼。',
        '遇到盘角曲四、外围断点或外面还有对杀时，要按实战形状和所用规则重新算。'),
      section('刀把五下在窄腰', '刀柄和刀身相接的位置同时碰到三个空点。先占它，守方很难把五点拆成两眼。以后若发生互提，要数提子之后棋块还剩几个空。'),
    ], mnemonic: '直三点中，曲三点弯；直曲四看双点，丁四刀把找交点。',
    mistake: '见到四格或五格就当活棋。空点连法、外气和外围断点都会改变生死。',
    frames: [
      diagram('直三的中点', '在白的三格直线上标出中点；任何一端先点都会给对手留下分眼机会。', 'ea eb ac bc cc dc', 'da ab bb cb db',
        { marks: [['target', 'ba'], ['circle', 'aa ca']] }),
      diagram('曲三的拐点', '拐点连着两个枝梢。黑先点拐点，白两端只能择一。', 'da db dc cc bd ad', 'ca bb ac cb bc',
        { marks: [['target', 'aa'], ['circle', 'ba ab']] }),
      diagram('直四与曲四各有一对中点', '左侧四格排直线，右侧四格走成折线。两组 A/B 对照，都看相邻的两个内点。白框外是开放示意。', '', '',
        { marks: [['triangle', 'ab db fa gb'], ['circle', 'bb ga', 'A'], ['circle', 'cb ha', 'B']] }),
      diagram('丁四与刀把五都看交汇', '左上 T 形四点标 A，右侧刀把五标 B。沿横竖线数，A 和 B 都通向三个空点。', '', '',
        { marks: [['triangle', 'aa ca bb ga ha hb hc'], ['target', 'ba', 'A'], ['target', 'gb', 'B']] }),
    ], practice: [practice('点曲三的拐角', 'da db dc cc bd ad', 'ca bb ac cb bc', 'aa',
      '左上三个空点拐成直角，黑先破眼。', '找同时接触另两格的空点。',
      '点两端时，白抢拐角就能隔眼。', '黑占拐点。白紧任意一端，黑会从另一端提走外侧白块。', { replies: 'ba' })],
    link: { kind: 'puzzle', id: 'blade-five' }, linkLabel: '实算刀把五的不同抵抗' },
  { id: 'opening-order', stage: 2, title: '金角银边草肚皮', goal: '理解占角、守角与拆边的顺序，认识星位、小目、三三。',
    sections: [
      section('先看围地成本', '角借两条边，边只借一条边，中腹要四面围。示意图都圈住 3×3 的九个空点，用最直接的棋墙时，分别需要 6、9、12 颗棋子。实战还要看留下的断点。'),
      section('布局四步', '先占空角，再守角或挂角，然后沿边拆开，最后根据全局走向中腹或打入。遇到真正急所时可以打破这个顺序。'),
      section('三个占角点', '19 路星位（4–4）展开快，保留被点三三的空间。小目（3–4）侧重实地，一间守角稳健。三三（3–3）就地根基牢靠，向中腹的影响较弱。'),
    ], mnemonic: '金角银边草肚皮，占角守挂再拆边；星位重势小目实，三三先捞角上地。',
    mistake: '开局在中腹先画大圈。对手先占角边后就能借边上的根据侵消，围成的圈可能一打就散。',
    frames: [
      diagram('角围九空 · 六子', '两条边的另一侧不需要下棋，只补右、下两面。', 'da db dc ad bd cd', '', { marks: [['target', 'bb']] }),
      diagram('边围九空 · 九子', '只有上边能借力，黑棋要围左、右、下三侧。', 'ca cb cc ga gb gc dd ed fd', '', { marks: [['target', 'eb']] }),
      diagram('中腹围九空 · 十二子', '黑用四道棋墙，各三颗。中央没有棋盘边界可以借。', 'dc ec fc cd ce cf gd ge gf dg eg fg', '', { marks: [['target', 'ee']] }),
      diagram('星位、小目、三三', '19 路右上，A 是星位，B 是小目，C 是三三。分别数它们离上边、右边几路。', '', '',
        { size: 19, marks: [['circle', 'pd', 'A'], ['circle', 'qd', 'B'], ['circle', 'qc', 'C']] }),
    ], practice: foundations('opening'), foundations: ['opening'], link: { kind: 'kifu', id: 'shusai-go-1933' }, linkLabel: '对照三三、星与天元布局' },
  { id: 'joseki', stage: 2, title: '定式不是死记硬背', goal: '比较角部实地与外势，按全盘配置选择变例。',
    sections: [
      section('局部交换', '定式是在一定条件下双方局部大体均衡的一组着法。相同的局部交换放在不同全局配置中，它的收益会变。'),
      section('点三三与小目夹击', '星位被点三三后，一方通常争角上的实地，另一方争外势与先手。看外壁朝向哪边：有己方援军可经营，撞上对手厚势就可能低效。小目遇挂角时，有外围支援才更容易主动夹击；周围薄弱可选比较平稳的托退、尖顶。'),
      section('下完考虑脱先', '先确认双方有根据且局部断点可以处理，再去抢大场或急所。同一角上无意义多走一手会失去这个节奏。'),
    ], mnemonic: '定式乃局部均势，全局配置定取舍；取地得利外得势，走完即思他处行。',
    mistake: '只会背一个分支，每次都把外壁朝向对手的厚棋。转动棋盘，看另一侧有没有更好的配合。',
    frames: [
      kifu('星位与点三三', '比较左下小飞守角和右上的单星。白可以从标出的三三直取角地。', 'joseki-san-san', 0, 0,
        [['triangle', 'pd dp fq'], ['target', 'qc']]),
      kifu('点三三取角与取势', '白沿右边争取角里联系，黑在外侧长出。用两处标记对照实地与外壁。', 'joseki-san-san', 8, 0,
        [['circle', 'qc'], ['triangle', 'qf qg']]),
      kifu('遇到一间高夹', '白小飞挂后，黑从四线高夹。左右出现两个发展方向，先判断白是否需要马上在角里立足。', 'joseki-star-double-approach', 2, 0,
        [['triangle', 'ld'], ['circle', 'nc'], ['target', 'qc']]),
      kifu('小目托退后的拆边', '黑尖顶保住角，白沿上边拆。此时可检查还有没有必须立即处理的断点。', 'joseki-komoku-low', 5, 0,
        [['triangle', 'pe'], ['circle', 'lc']]),
    ], practice: [practice('厚势应面向开阔一侧', 'cc cd ce cf', 'gg', 'ef',
      '左侧是相连的黑墙。从黑墙朝向开阔中部的一侧，选位于 E 列且与黑墙底端同一行的点。',
      '要往中腹发展，别贴着已有的黑墙。', '已有黑墙附近无需重复补棋，向中间多跨一点。', 'E4 位于黑墙伸向中央的方向，较有机会让厚势发挥作用。')],
    link: { kind: 'kifu', id: 'joseki-san-san', workspace: 'guess' }, linkLabel: '去点三三定式练习猜招' },
  { id: 'direction', stage: 2, title: '方向感与急所', goal: '区分大场与急场，从棋块强弱判断行棋方向。',
    sections: [
      section('先看急场', '大场是未分归属的宽边、拆二拆三或守角。急场直接左右一块棋的生死、连接、分断或强弱；棋块如果来不及联络，大场往往难抵那笔损失。'),
      section('迫近薄弱，远离厚势', '利用自己的厚势去压迫对手还不安定的棋，而不用紧挨厚壁反复围小空。拆边和拓展多朝空旷、己方有配合的方向，避开对方厚壁的正面。'),
    ], mnemonic: '急所先于大场，迫近薄弱远厚墙；打入莫往铁壁撞，拆边先看哪边长。',
    mistake: '看到空边马上拆，把右边两颗薄棋的唯一联络点留给对方。本可挽救的棋转眼成了包袱。',
    frames: [
      diagram('左边的大场', 'L 标示左边的大场。它值实地，不过右侧的黑棋还面临断开。', 'dd pq qj ql', 'dp pd pj pl rk',
        { size: 19, marks: [['circle', 'dk', 'L']] }),
      diagram('右边的联络急所', 'R 标示紧要联络点。若黑先连，两块棋合成一块向上下找出路；若白先断，黑就得照管两头。', 'dd pq qj ql', 'dp pd pj pl rk',
        { size: 19, marks: [['target', 'qk', 'R'], ['triangle', 'qj ql']] }),
    ], practice: [practice('先连薄棋', 'gc ge cc', 'fc fe hd', 'gd',
      '右边两颗黑子隔着一个空点。先联络，再考虑上边的大场。',
      '沿直线找两颗黑子之间的空点。', '急所关系到右边两子会不会被分开。', '一手连起两颗黑棋，两边的气现在可以共享。')],
    link: { kind: 'kifu', id: 'chinese-fuseki' }, linkLabel: '比较中国流两条侵入方向' },
  { id: 'invasion-reduction', stage: 2, title: '打入与侵消：拆边、三线潜入与肩冲', goal: '从接应、根据和对手厚度判断该深打还是浅消。',
    sections: [
      section('拆多远取决于根据', '立二拆三、立三拆四说的是有高度的棋墙能照应更宽的边。墙高时被夹还有向中央跑的空间，附近有对方厚棋时要缩短；对方两头都有夹击，甚至要先做眼。'),
      section('三线打入前画出两条路', '确认一条沿二路渡回或就地做活的路，再找一条向中腹借力的路。旁边有己方接应，深打后才不容易被从两侧围住。对手板厚而你无援时，打进三线可能得不到相称的地。'),
      section('肩冲浅消保留退路', '对手四线模样大，先从外侧肩冲，争取让它从低处走、缩小规模。浅消成功后适时转身，继续贴着推进容易帮对手走厚。'),
    ], mnemonic: '拆几间先看墙，深打两头有路；势高先浅消，缩小即转身。',
    mistake: '把模样一概当实地，见宽边就扎进去。先分清力量来自可接应的棋，还是只来自开阔空间。',
    frames: [
      diagram('棋墙越高，可呼应越远', '从左下的两子墙和右下的三子墙分别比较拆边宽度。圈点是示意方向，距离仍要按全局调整。', 'dp do op oo on', 'dd pd',
        { size: 19, marks: [['circle', 'hp', 'A'], ['circle', 'ip', 'B']] }),
      kifu('三连星边线有深打空间', '三颗黑星位形成右边势力。三角处三线试探，白先判断往上借角还是向左出头。', 'sanrensei-opening', 5, 0,
        [['target', 'qg'], ['triangle', 'pd pj pp']]),
      kifu('肩冲留下向中央的退路', '白选择外侧肩冲，中腹仍宽。黑贴着往边上走时，白可向外长并观察何时脱先。', 'sanrensei-opening', 6, 1,
        [['target', 'oi']]),
    ], practice: [practice('厚势前先浅消', 'gc ge gg', 'cc cg', 'fd',
      '右边黑棋有三个四周可以接应的据点。白先走，从上方星位斜向中央的一格肩冲。',
      '以 G7 为参照，向左一列、向下一行。', '别走进右侧狭长边空。请在右边棋阵的中央一侧落子。',
      '白从外侧搭肩，黑走低时白可向中央退，左边的自身棋子也更容易相互呼应。', { toPlay: WHITE })],
    link: { kind: 'kifu', id: 'sanrensei-opening' }, linkLabel: '切换三连星的打入与浅消分支' },
  { id: 'attack-and-defense', stage: 3, title: '缠绕攻击与治孤做活', goal: '借攻击获得厚势或地盘，为孤棋找出头和借力的机会。',
    sections: [
      section('用攻击改变全局', '逼走弱棋时，可以顺势围地或连接己方子力。若对方有两块弱棋，走一手同时压迫两块，让对手顾一头就漏另一头，就是缠绕攻击。'),
      section('治孤先看出头', '先看能否向中央宽处跳出，与别处的己棋取得呼应。其次找对手的断点，考虑靠、碰、穿象眼借力整形。外逃与借力都困难时，再精算做眼要点，或者舍弃负担较重的几颗棋。'),
    ], mnemonic: '进攻重在借势成空，两处薄弱施缠绕；治孤先寻出头路，借味整形莫慌张。',
    mistake: '攻棋贴身追杀，反而帮对方连厚并撞破自己的外围。守棋只往角里退，也容易越缩越没眼位。',
    frames: [
      diagram('同时压两块弱棋', '黑在中间断开两块白棋，后续看哪一块先受攻。右下黑子的配合决定追击方向。', 'dd ed fg gg', 'cd ce gd ge',
        { marks: [['target', 'fe'], ['triangle', 'ce ge']] }),
      diagram('孤棋向中央出头', '角侧白墙步调紧密。下方开放，C5 是黑可向中央跳出的方向。', 'cc dc', 'bb eb bc ec bd ed',
        { marks: [['target', 'ce']] }),
    ], practice: [practice('从下方跳出', 'cc dc', 'bb eb bc ec bd ed', 'ce',
      '两侧都被白棋照顾。黑从 C7 向下单关跳出。', '朝中央数两行。', '从侧面去碰白棋以前，先利用下方的宽处。',
      'C5 拓宽了活动空间，下一步再观察白哪里露出薄味。')],
    link: { kind: 'kifu', id: 'thirteen-middle-game' }, linkLabel: '比较 13 路范局的两条攻防路线' },
  { id: 'sacrifice', stage: 3, title: '厚味、弃子与转换', goal: '区分棋筋和残子，用舍小取大的方式争先手。',
    sections: [
      section('棋筋与残子', '棋筋经常关乎两块对方棋是否会连成厚势，失掉它就会失去分断能力。残子已经没有重要分断价值，拖着它跑常使外围变薄。'),
      section('弃子换什么', '对手花手数吃棋时，你可以先在外侧连成厚势、拔花，或者脱先拿全盘最大的地方。计算得失时分开看已经损失的子、得到的厚势和保留的先手。'),
    ], mnemonic: '棋筋万金不可弃，废子当舍即转身；莫恋边角数点目，换得先手胜千金。',
    mistake: '每颗被打吃的子都想救。为了两颗不分断的残子再拖进一长串，包袱只会越背越重。',
    frames: [
      diagram('三角是分断棋筋', 'E5 上的黑子隔开左右两块白棋。D4、F4 在下方互相照应，可以先处理中央。', 'ee df ff', 'de dd fe fd ef',
        { marks: [['triangle', 'ee'], ['target', 'ed']] }),
      diagram('叉号是边角残子', '左上黑子已不分断白棋。黑可先转身开拓右边，趁白花手数收残子建立自己的发展方向。', 'aa ab gd gg', 'ba bb dc',
        { marks: [['cross', 'aa ab'], ['target', 'ge']] }),
    ], practice: [practice('保住分断的一子', 'ee df ff', 'de dd fe fd ef', 'ed',
      'E5 的黑棋隔开左右白棋。找到让它先逃出打吃的唯一交点。', 'E5 的三面已被白包住。', '如果先去抢空边，中央分断子会立刻被提。',
      '黑从 E6 走出，左右白棋仍未连在一起。')],
    link: { kind: 'puzzle', id: 'squeeze' }, linkLabel: '体会滚打包收中的弃子' },
  { id: 'connect-and-cut', stage: 3, title: '联络与分断：渡过、尖穿、挖断与跨断', goal: '算清对方能否反打，再决定连回还是切断。',
    sections: [
      section('沿边渡过与借虎口联络', '两块棋被隔开时，先检查边线是否还能借用。扳渡走得紧，小飞渡走得快，都应先看对方顶过来会不会直接提子。中腹也可利用虎口护住交点，或先尖穿缺口，再在对手挡不到的一侧连接。'),
      section('先算挖断，再算跨断', '挖会直接接触两边，自己的气不足时容易被反打。跨断可以把对手的斜邻棋分开，随后黑白往往各有一块需要处理。先数双方气，读反打、征子和接回，再计算是否能舍弃一边。'),
      section('切开以后才知道真假', '对方若能顺手连回，或把切入子一路征掉，这处断点暂时没有切断价值。真断会让对手为两块棋分别付出手数，也给自己留下至少一个可取的后续。'),
    ], mnemonic: '渡过先看顶，挖跨先数气；断后能落地，才算真分断。',
    mistake: '看到两颗棋隔一个点就急着断。漏算反打时，自己的切断子会变成负担。',
    frames: [
      diagram('沿边扳过截断子', '黑沿上边扳过，白从角上试探后，黑把两头接成一块。圆圈是第二个联络点。', 'ba bb db ea eb', 'cb cc dc',
        { moves: 'ca aa da', marks: [['triangle', 'ca'], ['circle', 'da']] }),
      diagram('挖入后同时叫吃', '黑从中间挖入，左右白棋各只剩一气。白无论先救哪边，黑都可以提另一边。', 'bb bd db dd eb ed', 'bc dc',
        { moves: 'cc', marks: [['triangle', 'cc'], ['liberty', 'ac ec']] }),
      diagram('斜连两侧都有反击', '黑白各有一组对角棋。三角处是分断子，圆圈提示两侧都可以伸长，选方向之前要看全盘接应。', 'cd dc', 'cc dd',
        { marks: [['triangle', 'cd dc'], ['circle', 'bd ec']] }),
    ], practice: [practice('先扳住边路的渡口', 'ba bb db ea eb', 'cb cc dc', 'ca',
      '黑先从左边扳过。找白色孤块上方、与左侧黑子相邻的一路点。', '先占贴着左侧黑棋的点。',
      '如果直接去接右端，白可在靠左的地方顶，黑会失去扳过去的机会。', '黑抢到扳点，白试探角上后，下一步仍能沿上边接到右侧。',
      { replies: 'aa' })],
    link: { kind: 'puzzle', id: 'edge-connect-home' }, linkLabel: '练习完整的边路扳渡' },
  { id: 'ko-fighting', stage: 3, title: '劫争大局观：紧气劫、缓气劫与消劫', goal: '比较劫的大小、所需手数与双方的有效劫材。',
    sections: [
      section('数完局部还要几手', '紧气劫中，一方赢下一次回合就可能补结局部，另一方也面临直接的生死或实地损失。缓气劫还要多填一口或几口气才真正紧迫。先数双方各需几手，判断能不能把次序放到后面。'),
      section('盘点能逼应的劫材', '绝对劫材若遭忽略，损失超过当前这个劫；本身劫材就在劫的周围，即使对方去消劫，也可能改变局部结局。提劫前把候选按大小和是否能连续使用排好。'),
      section('何时消劫或交换', '领先时可以比较直接补结和交换两处收益的结果，保留容易处理的一路。劣势时选择牵涉较大、自己有效劫材较多的战斗。对手找劫材时重新算一次：应对后继续劫争，与弃应马上消劫，各拿到什么？'),
    ], mnemonic: '开劫先数手，提劫先数材；应劫看损失，消劫算交换。',
    mistake: '对手一下劫材就立刻应。先算放着会损失多少，才知道值不值一手。',
    frames: [
      diagram('提劫后暂不能回提', '黑刚从左上提一子。叉号是白的立即回提禁着点，圆圈是上边可用的劫材。', 'ca bb fb ga', 'ba ab fa',
        { moves: 'aa', marks: [['wrong', 'ba'], ['target', 'gb']] }),
      diagram('劫材交换后可回提', '白在上边紧气，黑接出后，白可回到左上提劫。比较现场威胁和角上劫的价值。', 'ca bb fb ga', 'ba ab fa',
        { moves: 'aa gb ha', marks: [['target', 'ba'], ['triangle', 'gb ha']] }),
      diagram('对照消劫的选择', '如果黑判断角上更重要，可以不应上边，直接填角上的劫点。白随后能把上边的标记黑子提掉。', 'ca bb fb ga', 'ba ab fa',
        { moves: 'aa gb ba', marks: [['circle', 'ba'], ['triangle', 'ga']] }),
    ], practice: [practice('估价后直接消劫', 'ca bb fb ga', 'ba ab fa', 'ba',
      '局部设定为左上劫更重要。黑提劫、白在上边找劫材后，请黑补回角里。',
      '填上之前从白手里提走的那一点。', '这一题选择把角上的结果固定下来，再接受上边的损失。',
      '黑把角上的两子连成一块，劫已消。白可以上边提子，这就是本次交换。',
      { prelude: 'aa gb', replies: 'ha' })],
    link: { kind: 'kifu', id: 'ear-reddening-opening' }, linkLabel: '从大斜开篇追踪历史对局' },
  { id: 'endgame', stage: 4, title: '收官的艺术', goal: '辨认先手、后手和逆收，学会用双方出入比较价值。',
    sections: [
      section('双方先手', '两边任一方先走，对方往往要跟应；抢到这一处既捞到实际收益又保先。先检查这里是否真有足够大的后续威胁。'),
      section('单方先手与逆收', '只有一方走是先手，另一方若先抢是后手，这叫逆收。逆收能阻止对方保先；用出入或单手价值比较时，同等出入的逆收通常高于普通双方后手。大小仍应结合全局。'),
      section('双方后手与出入', '双方走完都无需要回应的后续，就是双方后手。设黑先走，净差增加 4 目；若白先走，净差减少 2 目，这里的双方出入是 6 目。用同一口径比较各处。'),
    ], mnemonic: '先算双方先手官，次防逆收和大后手；计算大小看进出，步步精算半目胜。',
    mistake: '看到角落可吃两目就下，漏掉另一边先手能刮走更多地。把两边各自先走的结果都数一遍。',
    frames: [
      kifu('收官前的边界', '右边还有薄味，上边还有紧气和联络点。先挑出仍带威胁的候选。', 'ninexnine-full', 64, 0,
        [['circle', 'gi ea']]),
      kifu('先手威胁与后手收益', '比较右上大块棋的联络威胁与边角小空。右上的提子手段会改变一大片，边角小空则可直接算出入。', 'ninexnine-full', 68, 0,
        [['target', 'gc']]),
      kifu('最后一处提子与点目', '双方已收完最后的提子机会，双虚手进入点目。全谱可跳到第 69、75 手比较收束前后的变化。', 'ninexnine-full', 77, 0,
        [['circle', 'hc']]),
    ], practice: [practice('收下最后一颗残子', 'gf hg ii', 'ig', 'ih',
      '右边白残子还有两个气点。黑先封住下边，与右下黑相连。', '从 I3 朝 I2 看，I2 和 I1 的黑子相邻。',
      '先把白残子逼向黑棋较多的一侧，封住下边。', '黑沿右边封住 I2。实战还要比较这处与其他官子的大小。')],
    link: { kind: 'kifu', id: 'ninexnine-full' }, linkLabel: '去 9 路全谱实练收官' },
  { id: 'endgame-tesuji', stage: 4, title: '经典官子手筋：扳粘、夹、小尖与立下', goal: '认出边线上常见的收束手段，比较大小与次序。',
    sections: [
      section('一路扳粘与一路夹', '一路扳利用边线上气短的特点伸进一格，遇到挡住就看能否粘牢。夹可限制对方边上残子的去路，迫使对方补棋。扳或夹前都先看对方能不能反打、反提，所得的几目值不值得应。'),
      section('二路夹托和小尖', '二路夹、托会直接接触棋形，常用来逼对方在低位补棋。小尖借已有棋子保持联系，能占到边上的关键一格，有时也会留下对手可利用的断点。把对手的最强应手算进去。'),
      section('用立下固定边界', '当下方边线是对手的渡口，先沿已有棋子立下，可能既扩大自己的空，又截掉对方的联络或逆收。算过双方各先一手的出入，再与其他边界比较。'),
    ], mnemonic: '扳夹先数气，尖立先看断；算过对手先，才知道出入。',
    mistake: '把一路的每个威胁都当作先手。只要对手弃子损失更小，就可能转身抢大处。',
    frames: [
      diagram('扳过之后先粘牢', '黑扳到一路，白从另一侧挡，黑马上粘回原来的棋。此后再数黑白边界各缩了多少。', 'bb cb', 'db eb',
        { moves: 'da ea ca', marks: [['triangle', 'da'], ['circle', 'ca']] }),
      diagram('一路夹住残子', '黑在底边夹后，白若先在别处走，黑能从二路提掉边线一子。', 'cg dh di', 'ed ef ei',
        { moves: 'fi ee eh', marks: [['triangle', 'fi'], ['circle', 'eh']] }),
      diagram('立下占住渡口', '黑沿中央已有的棋直接立到上边。左侧白棋不能从标记处直通右边；比较提前立与让对手先下的边界。', 'db dc', 'bb fb',
        { moves: 'da', marks: [['triangle', 'da'], ['circle', 'ca ea']] }),
    ], practice: [practice('一路夹住白残子', 'cg dh di', 'ed ef ei', 'fi',
      '黑先从白子右侧夹住，保留下手提子的威胁。', '要在最下边的一路，紧贴孤立的白子。', '先看底边的夹，不用急着抢二路空。',
      '白若在中腹脱先，黑可从白残子正上方提掉它。', { replies: 'ee' })],
    link: { kind: 'puzzle', id: 'endgame-clamp' }, linkLabel: '练习一路夹的不同应手' },
  { id: 'position-judgment', stage: 4, title: '形势判断与胜负手', goal: '用十目区块估算，再按当前领先幅度安排后续。',
    sections: [
      section('先数定型区，再估未定型区', '把围牢的地盘划成五乘二等十目区块，再补零头。对未定型的边界给一个范围，把打入、死活和劫另列出来。双方应使用同一套计分规则，并计入贴目。'),
      section('领先时从薄处简明定型', '先处理可能让一块棋失去联络的断点，再决定是否跟住小官子。比较稳妥路线的最坏情况，避免把已有的有限优势押在一处大劫上。'),
      section('落后时找能迫使回应的薄处', '寻找确实可能产生变化的断点、劫或一手打入。优先选择有接应、即使受攻也能转换的地方。先定目标：需要追回几目，冒险后有哪几种结果。'),
    ], mnemonic: '十目成块，贴目另加；领先补薄，落后找变。',
    mistake: '直接相信形势颜色，或把所有模样都当实空。应先分出已定边界，再看最可能改变胜负的地方。',
    frames: [
      diagram('从角里划出十目区块', '标记是左上角五列两行，可先记约十目。围地仍是示意，实战还要确认三线边界安全。', 'fa fb ac bc cc dc ec fc', 'fg gg fh gh',
        { marks: [['liberty', 'aa ba ca da ea ab bb cb db eb']] }),
      diagram('领先时先连薄处', '右边两颗黑子之间只隔一点，白就在旁边。黑先连成一块，减少对手同时威胁两边的机会。', 'gc ge cc', 'fc fe hd',
        { moves: 'gd', marks: [['target', 'gd'], ['triangle', 'fc fe']] }),
      kifu('一次提子怎样改变估算', '白从左下提九子。回到前一手，看这一串黑棋曾占据多大范围、还有没有可走的方向。', 'thirteen-middle-game', 134, 0,
        [['target', 'am']]),
    ], practice: [practice('先把断点补牢', 'gc ge cc', 'fc fe hd', 'gd',
      '黑估计自己领先，先在右边把两块薄棋连起来。', '找到黑棋之间相邻的空点。',
      '先走别处会把联络点留给白。', '黑连接后，两块棋可以共同使用外气，白难以同时攻两头。')],
    link: { kind: 'kifu', id: 'thirteen-middle-game' }, linkLabel: '对照 13 路两条路线的终局' },
  { id: 'review-roadmap', stage: 4, title: '科学复盘与涨棋路线图', goal: '用走势找转折，用沙盘核对变化，把复盘结果变成下一次的练习。',
    sections: [
      section('先找一处看得懂的转折', '先利用形势走势图定位变动明显的几手，再回到转折前，自己找一个可以解释的备选点。形势图是估算，遇到死活不明应先数气，看看差异是实地变化还是估计波动。'),
      section('沙盘和 AI 各做一件事', '把转折摆进推演沙盘，走出对手最强的应手，再比较哪条路线更易联络、哪条更有实地。打开人机对弈或本地打谱的 AI 提示，对照推荐方向，记录一条下次能独立检查的判断。'),
      section('从 9 路走到 19 路', '9 路先练数气、联络与双虚手后的点目；13 路加入分区判断和中盘取舍；19 路再把布局方向、攻防和官子串成全局。每盘记一个会重复犯的错，下次用一两道对应习题巩固。'),
    ], mnemonic: '走势图找点，沙盘走应手；一盘记一错，下盘立刻用。',
    mistake: '只抄推荐着法。若说不清它在救哪块棋、断哪条线，下次还很难独立选对方向。',
    frames: [
      kifu('回到大提子以前', '先停在 64 手，标记是上边黑棋下一手的紧气点。请在看结果前数被围棋块还有几条出路。', 'endgame-yose-drill', 64, 0,
        [['target', 'da']]),
      kifu('检查走势变化对应的着法', '第 65 手提掉十七子。核对盘面变化，再回放前几手，寻找白棋还有联络机会的时刻。', 'endgame-yose-drill', 65, 0,
        [['circle', 'da'], ['triangle', 'ea ec dd']]),
      kifu('用分支记录不同次序', '来到第 100 手。回到研习，切换两条分支，看上边先提与左边先试探如何改变后续。', 'endgame-yose-drill', 100, 0,
        [['target', 'ga'], ['circle', 'ae']]),
    ], practice: [practice('复盘从最后一口气开始', 'cd ed ce ee cf ef dg', 'dd de df', 'dc',
      '白的三子已经连成一块。请先找出能解释这段走势变化的提子点。', '沿整块白棋的外缘数气，从最上方开始。',
      '斜邻的空点不计。先找到仍与白棋横竖相邻的位置。', '黑占最后一口气。往回复盘时，重点找白棋仍有两气时的备选着法。')],
    link: { kind: 'kifu', id: 'endgame-yose-drill' }, linkLabel: '打开 9 路范谱练习复盘' },
]
