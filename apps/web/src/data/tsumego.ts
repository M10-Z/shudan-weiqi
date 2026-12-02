import { WHITE } from '@shudan/go-engine'
import type { Setup } from '@shudan/go-engine'
import type { BoardMark } from '../components/GoBoard'
import { marks, points, setup } from './lessons'

export type PuzzleLevel = 'beginner' | 'intermediate' | 'advanced'
export const PUZZLE_LEVELS: Record<PuzzleLevel, string> = { beginner: '入门吃子', intermediate: '中级死活', advanced: '进阶手筋' }

export interface PuzzleNode {
  point: number
  replies: { point: number; next: PuzzleNode[] }[]
}
export interface Puzzle {
  id: string
  title: string
  level: PuzzleLevel
  setup: Setup
  prompt: string
  marks?: BoardMark[]
  hintPoint: number
  hint: string
  wrong: string
  solution: string
  tree: PuzzleNode[]
  source?: string
}

function mergePaths(lines: number[][]): PuzzleNode[] {
  const firstMoves = [...new Set(lines.map(line => line[0]))]
  return firstMoves.map(point => {
    const paths = lines.filter(line => line[0] === point)
    const replies = [...new Set(paths.flatMap(line => line.length > 1 ? [line[1]] : []))]
    return { point, replies: replies.map(reply => ({
      point: reply, next: mergePaths(paths.filter(line => line[1] === reply && line.length > 2).map(line => line.slice(2))),
    })) }
  })
}
type Exercise = Omit<Puzzle, 'tree' | 'hintPoint'> & { lines: string[] }
function puzzle({ lines, ...exercise }: Exercise): Puzzle {
  const tree = mergePaths(lines.map(points))
  return { ...exercise, tree, hintPoint: tree[0].point }
}

export const TSUMEGO: Puzzle[] = [
  puzzle({ id: 'corner-capture', level: 'beginner', title: '角上的一口气', setup: setup('ba', 'aa'), marks: marks('target', 'aa'),
    prompt: '黑先，提掉左上角的白棋。', lines: ['ab'], hint: '角上只数两个相邻点。', wrong: '再检查左上角最后一个空邻点。',
    solution: '黑棋从下方紧气，白棋在角上无处可逃。' }),
  puzzle({ id: 'edge-capture', level: 'beginner', title: '边线提两子', setup: setup('ba cb db', 'ca da'), marks: marks('target', 'ca da'),
    prompt: '不要逐颗数气。提掉连在一起的两颗白子。', lines: ['ea'], hint: '沿两颗白子的外缘看，在上边找。', wrong: '两个白子共用所有气，已经占住的交点不计。',
    solution: '黑填上边最后一口气，两颗白棋一起被提。' }),
  puzzle({ id: 'center-capture', level: 'beginner', title: '中央的三子', setup: setup('cd ed ce ee cf ef dg', 'dd de df'), marks: marks('target', 'dd de df'),
    prompt: '黑先，沿棋块外缘寻找唯一的空点。', lines: ['dc'], hint: '白棋前后相连，看看最上方。', wrong: '不要把斜着相邻的点算作气。',
    solution: '从上方紧气，中央白棋整块被提。' }),
  puzzle({ id: 'double-capture', level: 'beginner', title: '同一手提两块', setup: setup('ca ac bb', 'ba ab'), marks: marks('target', 'ba ab'),
    prompt: '两颗白棋彼此不连。找一个点，让它们同时没气。', lines: ['aa'], hint: '哪一个空点同时沿线接触两块白棋？', wrong: '两块白棋斜对角，共享的气在角上。',
    solution: '角点同时填掉两块白棋的最后一气，一着双提。' }),
  puzzle({ id: 'white-capture', level: 'beginner', title: '换白棋提子', setup: setup('gi hi', 'fi gh hh', WHITE), marks: marks('target', 'gi hi'),
    prompt: '白先，从右下角提黑。', lines: ['ii'], hint: '最右下的角点仍空着。', wrong: '这次执白，请数有圆圈的黑棋。', solution: '白棋落在右下角，两颗黑棋同时失去最后一气。' }),
  puzzle({ id: 'atari-choice', level: 'beginner', title: '紧气的方向', setup: setup('ac ba', 'ab'), marks: marks('target', 'ab'),
    prompt: '白有两口气。先从外侧紧气，把白逼向角上。', lines: ['bb'], hint: '不要帮白棋从角里逃出来。', wrong: '若从角里先紧，白棋还有向右连接和向外展开的机会。',
    solution: '外侧紧气后，白向角上连也没有新气，只能弃子。' }),

  puzzle({ id: 'two-eyes', level: 'intermediate', title: '分开眼空', setup: setup('ab bb cb db eb ea', ''),
    prompt: '黑沿上边围出一块长眼空。下一手做出两眼。', lines: ['ba', 'ca'], hint: '四格眼空的中间有两个可选交点。',
    wrong: '把眼空分隔开，不能靠增加外气做出两只眼。', solution: '隔开上边的眼空。两个分开的眼区让白棋无法同时收尽气。' }),
  puzzle({ id: 'false-eye', level: 'intermediate', title: '假眼的外侧要点', setup: setup('ca ac', 'ba ab'), marks: marks('triangle', 'aa'),
    prompt: '在角外紧气。白去别处后，一举提掉角上两子。', lines: ['bb ee aa'], hint: '白两子共享内外两个气点，先紧外侧。',
    wrong: '直接进角时，两颗白棋还有外面的一口气。', solution: '先从外侧紧两块白棋的共用气，之后落在角上双提。' }),
  puzzle({ id: 'three-in-a-row', level: 'intermediate', title: '直三的要点', setup: setup('ea eb ac bc cc dc', 'da ab bb cb db'),
    prompt: '黑先，攻破白棋在上边的三点眼空。白从两侧任意一边紧气，再把它提掉。',
    lines: ['ba aa ca', 'ba ca aa'], hint: '三格排成一线，先占正中央。',
    wrong: '如果黑先落端点，白就能在中间补棋，留下分开的两眼。',
    solution: '黑占直三的中间。白先紧哪一端，黑就从另一端提掉外侧整块白棋。' }),
  puzzle({ id: 'net', level: 'intermediate', title: '先罩住再收网', setup: setup('ba cb cc bd ad', 'bb'), marks: marks('target', 'bb'),
    prompt: '黑先枷吃。白往下钻后，再填它最后一口气。', lines: ['ac bc ab', 'ac ab aa ee bc'], hint: '左下斜角可同时照应白的两条逃路。',
    wrong: '先走在两条逃路的外围，直接紧气会改变白棋的逃跑方向。', solution: '黑枷住外侧。白无论向下钻还是先伸往左边，都没有足够的气逃出去。' }),
  puzzle({ id: 'ladder', level: 'intermediate', title: '沿阶梯追征', setup: setup('dc cd ce fd', 'dd'), marks: marks('target', 'dd'),
    prompt: '黑先按阶梯紧气，连续三次让白棋只剩一路。', lines: ['ed de df ee ef'], hint: '先从右紧气，接着轮流从两侧封路。',
    wrong: '每一手收紧后，逃跑的白棋应只剩一条路。', solution: '从右、下、再右下紧气。白被迫沿阶梯跑，遇到远方棋子时要重新算征。' }),

  puzzle({ id: 'snapback', level: 'advanced', title: '倒扑反提', setup: setup('da bb cb', 'aa ba ca bc ad'), marks: marks('target', 'ba'),
    prompt: '黑先送一颗棋，让白棋提走后原处反提。', lines: ['ac ab ac'], hint: '从 A7 送子，提前算出白提子后连成一块的气。',
    wrong: '第一手允许被吃。关键是提走以后白棋只有一气。', solution: '白提了一颗黑子，却连成只有一口气的棋块。黑返回同一点提掉四颗白子。' }),
  puzzle({ id: 'blocked-connection', level: 'advanced', title: '胀牯牛 · 有断点却接不上',
    setup: setup('ca da eb dc ac ad be dd ce', 'cb db bc bd cd'), marks: marks('triangle', 'cb bc'),
    prompt: '黑先紧一口公气，让两串被围的白棋想接也不能接。白脱先后，把两串都提走。',
    lines: ['bb gg cc', 'cc gg bb'], hint: '两串白棋只共用两口气，先填其中一口。',
    wrong: '围子已经足够。把两串白棋的气合起来数，外面已经没有出口。',
    solution: '白若把仅剩的公气自己补上，合成的一块没有任何气，又吃不到黑棋，属于自杀禁着。黑下一手可以双提。' }),
  puzzle({ id: 'golden-rooster', level: 'advanced', title: '金鸡独立 · 一路立',
    setup: setup('bb ad bc cb db eb fa', 'aa ab ca da'), marks: marks('triangle', 'bb'),
    prompt: '黑先用二路黑棋在一路立，使两侧白棋都无法补入自己的最后一口气。白脱先后，依次提走两边。',
    lines: ['ba gg ac hh ea', 'ba gg ea hh ac'], hint: '从 B8 向边线直着走一格，再分别数两边白棋的气。',
    wrong: '直接走一端只影响一块白。找一手让黑棋插在两块白棋之间。',
    solution: '一立分开左右两块，各自只剩一口入不得的气。白补其中任何一口气都是自杀，黑可从两端分别收棋。' }),
  puzzle({ id: 'squeeze', level: 'advanced', title: '滚打包收', setup: setup('ab bc ad cd ce ee fe ge cf df eg', 'bb cb cc dc dd ed fd de ef fg', WHITE),
    prompt: '白先，在外围连续紧气，迫使黑棋连接，再从外面压住。', lines: ['ff fh eh gg dg'], hint: '先连通右边的白子，接着从外侧连续压住。',
    wrong: '直接提零散黑子会丢掉外围封锁。要迫使对方连接重棋。',
    solution: '白以紧气迫使黑加重，从外侧封住黑棋。即使对方暂时提子，外侧白棋也已得到厚势。',
    source: 'https://senseis.xmp.net/?Squeeze' }),
  puzzle({ id: 'connect-and-die', level: 'advanced', title: '接不归', setup: setup('ce cf cg fg gg ch eh gh ci di fi', 'ee ff gf hf dg eg hg dh hh hi', WHITE),
    prompt: '白先从边上断开，黑连接邻近棋块后，白仍能提掉目标黑棋。', lines: ['gi ei fh'], marks: marks('target', 'fg'),
    hint: '从底边下手。切断之后算被围棋块的气，即使黑在旁边连接也一样。',
    wrong: '先占底边的切断点，别给黑棋把棋块渡过去的机会。',
    solution: '白断开底边，黑连接左侧棋块也无法给右侧目标增加气。白从 F2 提掉右侧黑棋。',
    source: 'https://senseis.xmp.net/?Oiotoshi' }),

  puzzle({ id: 'double-atari', level: 'beginner', title: '双打吃 · 救一边丢一边',
    setup: setup('ec dd ce', 'dc cd'), marks: marks('target', 'dc cd'),
    prompt: '黑先，同时打吃两颗白子。白从任一边伸长，黑就提掉另一颗。',
    lines: ['cc db bd', 'cc bd db'], hint: '两颗白子各有两气，其中有一个交点共用。',
    wrong: '只紧一侧会让白从另一侧从容处理。选两颗白子都接触的空点。',
    solution: '黑落在共用气，两边各剩一气。白只能加固一边，黑立即从另一边提子。' }),
  puzzle({ id: 'snapback-tiger', level: 'beginner', title: '扑入虎口 · 破眼反提',
    setup: setup('ca cb cc bd ad', 'ba bb bc ac'), marks: marks('target', 'bb'),
    prompt: '黑先从左上送一子。白提走之后，回到原点提掉角上的一串。两处送子都值得计算。',
    lines: ['ab aa ab', 'aa ab aa'], hint: '白原来只有相邻的两口气；黑占其中一口，白就会在另一处提子。',
    wrong: '若从外围紧气，白不会被迫接在一起。把第一颗黑子当作诱饵。',
    solution: '黑扑，白提一子并连成一块。此时整块白棋只剩扑入点一气，黑回到原点反提五子。' }),
  puzzle({ id: 'edge-geta', level: 'beginner', title: '边路关门 · 枷住两条逃路',
    setup: setup('ba cb cc bd', 'bb'), marks: marks('target', 'bb'),
    prompt: '黑先从左边堵住两条逃路的出口，再按白的逃跑方向收网。',
    lines: ['ac bc ab', 'ac ab bc ee aa'], hint: '从白棋的左下斜角罩住，比较白向下长与先向左长。',
    wrong: '直接打一边会改变白的逃跑方向。先走在两个出口的外围。',
    solution: '黑从边上罩住。白下长，黑从左侧直接提；白左长，黑先堵下方，白不能自行补入角上的最后一气，黑再从角上提走。' }),

  puzzle({ id: 'bent-three', level: 'intermediate', title: '曲三的生死要点',
    setup: setup('da db dc cc bd ad', 'ca bb ac cb bc'), marks: marks('triangle', 'ca'),
    prompt: '黑先攻破左上曲三。白从任意一端补棋后，提掉整块白棋。',
    lines: ['aa ba ab', 'aa ab ba'], hint: '三点拐成直角，看哪一点同时挨着另外两个。',
    wrong: '先走曲三的端点，白有机会走到拐角，把眼空隔成两块。',
    solution: '黑点曲三转折处。白补上端或左端，余下的一端就是整块白棋最后的气。' }),
  puzzle({ id: 'bulky-four', level: 'intermediate', title: '丁四（聚四）的中枢',
    setup: setup('ea eb ec dd cd bd ad', 'da db cb dc cc bc ac ab'), marks: marks('triangle', 'da'),
    prompt: '黑先点丁四的交汇点，读到底。白吃进来的黑子之后，仍做不成两眼。',
    lines: ['ba aa ca bb ca ba ca', 'ba ca aa bb aa ba aa', 'ba bb aa ca aa ee ba'],
    hint: '先占三条短臂相交的点；白提后如果只剩两个连着的空点，继续打倒扑。',
    wrong: '占枝梢会把交汇点让给白。先看四个空点之间的横竖连接。',
    solution: '黑点聚四中心，白无法分出两眼。白从端点抵抗时，黑利用互相提子的倒扑；白从下臂抵抗时，也会被压成只剩一口气。' }),
  puzzle({ id: 'blade-five', level: 'intermediate', title: '刀把五 · 在刀身和刀柄交会处点杀',
    setup: setup('da db dc dd cd be ae', 'ca cb bc cc ad bd'), marks: marks('triangle', 'ca'),
    prompt: '黑先破掉左上的五格眼空。白沿上方接、在刀身补或从刀柄挣扎，都要读到提子。',
    lines: ['ab ba bb ac aa', 'ab bb ba ee ac', 'ab ac bb ba aa', 'ab aa bb ba ac', 'ab aa bb ac ba'],
    hint: '找同时接触刀柄、刀身和角点的那个空交点。',
    wrong: '五格眼空的端点容易让白先手分眼。先占三路相交的窄腰，再按白应手收紧。',
    solution: '黑把刀把五分成一格和一段有缺口的眼空，两侧都留着黑的填气顺序。白缩眼后，黑先收连着的空，再填最后一气。' }),
  puzzle({ id: 'stand-two-eyes', level: 'intermediate', title: '二路立下 · 分成两只真眼',
    setup: setup('aa ba ca da ac bc cc dc db', 'ad bd cd dd eb fc'), marks: marks('triangle', 'bc'),
    prompt: '黑先，从标记的黑子向上立，隔出两只互不相通的真眼。',
    lines: ['bb'], hint: '眼空横排三格，向上立在中间，才能保住左右两格。',
    wrong: '补两端会让眼空继续相通。找到三格里唯一能把它们分隔的点。',
    solution: '黑在二路立，左右两个单点眼由同一块已连牢的黑棋围住，白不能分别填进。' }),
  puzzle({ id: 'edge-connect-home', level: 'intermediate', title: '边路扳渡 · 沿一路连回',
    setup: setup('ba bb db ea eb', 'cb cc dc'), marks: marks('triangle', 'ba ea'),
    prompt: '黑先从白棋头顶扳过。白试探角上或向外长，黑再沿边把两头接起来。',
    lines: ['ca aa da', 'ca dd da'], hint: '从左边的黑棋走到白棋正上方。白直接点右侧的一路空点没有气。',
    wrong: '先在右边接，白能沿边挡在左侧。先从标记较小的左边棋块扳过。',
    solution: '第一手扳到一路，白不能在右边顶断。黑下一手沿一路接到右边的棋，原来被白隔开的两块共享气。' }),

  puzzle({ id: 'eye-vs-no-eye', level: 'advanced', title: '有眼杀无眼 · 先紧外气',
    setup: setup('ba bb ab ea eb ec dd cd bd', 'ca da db dc cc bc ac'), marks: marks('circle', 'aa'),
    prompt: '黑先提掉外围无眼的白棋。白从别处走一手后，再收公气。',
    lines: ['ad ee cb'], hint: '黑眼、公气、白外气各有一口；先占只属于白的那一口气。',
    wrong: '若黑先填公气，角眼就成了黑棋最后的气，白可入角提掉黑棋。',
    solution: '先紧白棋唯一的外气，此后白若自填公气也无气，黑就能靠角上的眼作后盾提掉外围整块。' }),
  puzzle({ id: 'crane-nest', level: 'advanced', title: '乌龟不出头 · 双扳封锁',
    setup: setup('bc cc ad ae af bg cg', 'bd be fe bf de'), marks: marks('target', 'bd be bf'),
    prompt: '黑先切入。白从上、下任一处接出时，分别用扳封回去，白脱先后再提掉左边的白棋。',
    lines: ['ce cf df cd dd he ce', 'ce cd dd cf df he ce'],
    hint: '在左边三颗白子的中间一颗旁紧气。白往哪一边接，就先在那一边封住。',
    wrong: '直接追一头，白会从另一头接出。先压缩两头共用的出路，留好接下来的两次扳。',
    solution: '黑切进咽喉，白先往上或下接，黑就在该侧扳。白虽能提掉切入子，黑再扳住另一侧，白脱先后，黑回到切入点提五子。' }),
  puzzle({ id: 'endgame-clamp', level: 'advanced', title: '一路夹 · 留住先手搜刮',
    setup: setup('cg dh di', 'ed ef ei'), marks: marks('triangle', 'di ei'),
    prompt: '黑先在底边夹住白子。白沿二路救子时加强夹子，白脱先时就提掉它。',
    lines: ['fi eh fh', 'fi ee eh', 'fi fh gi'], hint: '在一路从标记的白子另一侧夹住。注意白提不起夹子，二路还有后续。',
    wrong: '先在二路抢空，白可能先手沿边补棋。比较从一路施压时白还有几口气。',
    solution: '黑从一路夹，白要么从二路救回边子并被压缩，要么脱先丢掉残子。白反贴夹子时，黑可沿边长出，保留提子的后续。' }),
  puzzle({ id: 'wedge-cut', level: 'advanced', title: '挖断 · 借两边的借气破连接',
    setup: setup('bb bd db dd eb ed', 'bc dc'), marks: marks('triangle', 'bc dc'),
    prompt: '黑先在两颗白子中间挖开。白从左或右伸长，抓住另一颗。',
    lines: ['cc ac ec', 'cc ec ac'], hint: '先算挖进去的黑子自身有几口气，再分别看白棋两侧。',
    wrong: '从外围硬打会放过中间的联络。两边都有黑棋照应时，可以直接挖。',
    solution: '黑挖保有上下两气，白两侧各自受打吃。白抢救一侧，黑先收下另一侧，分断成立。' }),
]
