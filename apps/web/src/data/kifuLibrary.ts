import type { BoardSize } from '@shudan/go-engine'

export type KifuCategory = 'classic' | 'joseki' | 'game'
export const KIFU_CATEGORIES: Record<KifuCategory, string> = { classic: '名局', joseki: '定式', game: '实战' }
export interface KifuEntry {
  id: string
  title: string
  category: KifuCategory
  size: BoardSize
  summary: string
  source?: string
  sgf: string
}

const finalMoves = 'cc gg cg gc ee ge dd fg ef ec fe eg fd dg ff df gf cf gd he hf ch bg bf hd ie id bh if ag de fc dc ce cd hc hg ed ic bg bd be hb gb gh fh hh bb cb bc ad ae ac ha ib da ab ba ca gi aa hi db ea eb fa fb ga ia gc fc fi gb -- hc -- --'.split(' ')
const finalNotes: Record<number, string> = {
  1: '黑从角星开局。9 路的四角彼此相近，占角之后很快就会接触。',
  4: '四角各有归属。接下来每一手都要兼顾联络，不能只看单个角。',
  5: '黑占天元，准备把左右两侧棋子连成一片。白可优先选择一侧接近。',
  8: '白向右侧靠拢，试图沿下边把右下角串起来。',
  15: '黑连成中央厚势，代价是左下角先让白围出实空。',
  22: '白继续补强下边。黑若贸然深入，可能同时遭到下边与左边的夹击。',
  25: '黑沿右边逐层收气，白须注意边线给自己的气数也有限。',
  29: '黑提掉右侧三颗白子。黑棋外面连成一片，白棋在边上却没有足够的出路。',
  30: '白从另一侧提两颗黑子交换，先把已经能兑现的利益拿到。',
  35: '黑补住中央的连接点。下完再看上边，白棋仍然有可利用的切断点。',
  40: '白回到刚才被提过的区域补棋，这时全盘局面早已改变。',
  43: '黑抢到上边的官子，同时对右上的白棋增加压力。',
  48: '白从左侧留下反击，黑继续在上边追击前要留意角里的气。',
  53: '黑靠边补上联络，左侧白棋的地盘边界也逐渐清楚。',
  57: '黑紧角里的气，观察这块白棋能否通过连接增加出口。',
  61: '黑在角上提三颗白子。两条边限制了白棋的外气，连接并没有解除危险。',
  65: '进入收官，黑继续从上边压缩白棋的气；白还有最后的连接机会。',
  69: '黑从右上角提十一颗白子，这是本谱最后一次大规模提子。',
  74: '白虚手。黑还有一个边界上的提子机会，先收完再停。',
  75: '黑收下右边残子。按本谱局面的中国规则计数，黑 50，白含贴目 35.5。',
  76: '白再次虚手，将决定权交给黑棋。',
  77: '黑也虚手，双方进入点目。实战中还应先确认死活和中立点再结算。',
}


function annotatedMoves(moves: string[], notes: Record<number, string>, offset = 0) {
  return moves.map((move, index) => {
    const turn = offset + index
    const note = notes[turn + 1]
    return ';' + (turn % 2 ? 'W' : 'B') + '[' + (move === '--' ? '' : move) + ']'
      + (note ? 'C[' + note + ']' : '')
  }).join('')
}

const middleOpening = 'jj dd kd dj dg gd gj gg jg jd kj dk cf de fk kf kg ce ke jf jc ik je id if lf jk df ij'.split(' ')
const middleMain = `bf cg hk ek ej ic lg hd he ie hc id gk hb gc hf ge ck hj bg fj gi
  fl el dl em dm fm gm be af ag ae ad gh cj hi fi fh ei di eh dh eg
  ch ci gb cl bh le ib ha ia jb ga cc dc ec bi ef cd fc cb bc ed bb
  ki ca db bj ji fg da ba jh ah ig kh lh gf ll hg hh fb eb kl fd fa
  ea ee lj ja lc fe kc lb ai cm aj ak al bk bl bm am kg jg cj kh ck
  ld bk bj ci cl me ak md bd mc kb ka kc lc mf kb jl il jm km im hm
  hl im lm ii af ae ma bf ab ac -- aa -- la ih mb jl jm kk lk mk ek
  kk ck jl cj fk ij el jj ci kj bk fb ii fc jk mh fa jj ec mi ij li
  kj im mj il mg jm km mi hm im il -- jm -- mh -- li -- --`.split(/\s+/)
const middleAlternate = `eh hk il dh cg bf ic bg ch bh ci ej di eg ef fg fh ff gf fe kc jb
  hf kb lc lg ie ig ld le me fd fb fc ec gc gb hd ge ib hc bi he hl
  ed jl ee im bj be fi cc lb gi ek dc fj cd ei hg fl gk gh ck cl bk
  hh cj aj ai ak al hi ih hj db li eb lj lk ki kh ji ii gl hb ba mg
  lh bb ca ke cb da aa ab jh je le mh kd mi mj mk ki ji li lj bl lh
  lm ll km fd fc fe ff fa ga ea ha eg dg mf fg em ia dm ja ka la cm
  kl dl bm am el gm fm hm kk jm mm ml kl kk km lm ad ac bd ae bl bc
  bm cl ba aa ca cb -- jb kb ib jc mb hb mc ma -- md -- --`.split(/\s+/)
const middleOpeningNotes = {
  1: '黑先占右下星。13 路上，相邻两角的棋很快就能进入同一场战斗。',
  7: '黑用两边的星位建立下方支点。白已在上方布下四线棋，双方的阵势隔着中腹相望。',
  13: '上方黑向左靠近白阵。接触后先看自身薄处，别让打入子同时被两边攻击。',
  18: '白贴近右边黑棋，随后把战斗引到中腹。此时可以比较哪方的子更容易连到已有支点。',
  24: '白在中央抢着出头。黑右边已有数子，能就近接应，白要留意被切成两块的风险。',
  29: '黑落在中央两串棋的交界处。请先为白找一手：继续经营右下，还是转向左边腾挪？',
}
const middleMainNotes = {
  30: '主谱白继续走向下方。局部争夺前，先数双方气，并检查右边黑棋有没有反击的冲断。',
  39: '黑在右上中央附近提掉两颗白子。白在别处仍有反击机会，不必继续追救被提的子。',
  58: '白在下边提五子，把早期中腹受损换成下边的收益。比较提子前后全盘棋块的强弱。',
  84: '白在上边提两子。回看右侧与上侧，哪几颗黑棋仍需联络，哪几颗可以舍弃？',
  108: '白在右边提三子。这一带从中盘的战场逐渐变成可以兑现的边界。',
  134: '白在左下提掉九子。先比较两条可逃方向，再回看黑棋何时已经赶不及联络。',
  161: '黑在下边反提四子。这时中央和右侧的连接仍有断点，还不到把局部都当作实空的时候。',
  186: '白在下边提掉十二子。比较此手前后下方黑棋的外气，找出转折发生在哪里。',
  214: '白收回下边三颗黑残子。下完全盘仍剩几手边线提子，先检查再选择虚手。',
  224: '双虚手结束。本教学范谱按当前盘面和中国规则计分，白 118.5，黑 58。',
}
const middleAlternateNotes = {
  30: '比较谱白改从左下中央一带落子，以新的立足点牵制中腹。观察后续接触如何分散到全盘。',
  60: '白在右边提四子。先对照第 30 手附近的形状，再看这串黑棋哪一边失去后援。',
  76: '白在中央提九子。黑马上转向下边，提示我们中盘得失要连同下一手一起看。',
  77: '黑在下边提两子。将这次反击和白刚才在中央的战果分开记录，再看终局的地盘归属。',
  125: '白提左上四子。左上边界还没有固定，双方要留意残子能不能再次构成切断。',
  133: '黑在右下提七子。这一路与主谱的右下结果不同，回看边与中腹的转向点。',
  160: '白回到上边提六子，但没能抹去黑在右下取得的利益。先把各战场的得失分别估算。',
  202: '双虚手结束。本教学比较谱按当前盘面和中国规则计分，黑 90，白 86.5。',
}

const yoseOpening = `cc gg cg gc ee gd dg fg ed cf fd fc ff gf df eg ce bf bg ef fe ec
  be af ag ae ad dc ge dd hb de he hc cb cd hf hg db bd hh ac bc ae
  af ad gb gh eb ih hi gi id ii eh fb hd fa ab ga ha ib ic ea da dd
  ia cd fh dc ec gc bd gd de fi fc ei hc dh ch bi ci dd di eh bh ai
  ah ba dc aa cd ad bb fa ca fb ea if`.split(/\s+/)
const yoseOpeningNotes = {
  1: '黑占左上星。前四手让四角各有归属，小棋盘上两地之间的联络很快就变得重要。',
  5: '黑抢天元，白第六手从右下临近天元的一侧走起。比较中央外势和角部实地各自需要多少补棋。',
  27: '黑在左边提四子，取得左侧的主动。提完要回头检查棋块联络和对手可能的反提。',
  44: '白沿左边提回一子。少量残子仍可能影响双方后续收官的先后手。',
  65: '黑在上边提掉十七子，中央大片棋被重新划分。复盘可先定位这手，再向前找白棋失去联络的原因。',
  80: '白在下方提两子。领先方也要检查边界的断点，局部被提就是实际损失。',
  97: '黑在左上提掉两颗白子。来到 100 手时先暂停，分别找出上边能立即兑现的提子和左边仍可试探的手段。',
}
const yoseMain = `ga -- ac -- ae -- ie ig -- --`.split(/\s+/)
const yoseAlternate = `ae -- ga -- ac -- ie ig -- --`.split(/\s+/)
const yoseMainNotes = {
  101: '主谱黑先在上边提两子。这里能直接兑现两颗残子，白仍可选择在别处下棋。',
  102: '白选择虚手。黑先检查左边是否还存在有意义的紧气，而后再决定停止。',
  103: '黑先试左边靠角的一点，白再次虚手后，黑换到邻点提掉一子。',
  105: '黑在左边提走一颗白残子。对照比较谱，白没有争先，两条次序最终围出相同大小的实空。',
  108: '白走完右边最后可落的交点。已有双方确认的边界时，单看能否落子还不够，需检查这手能否改变计分。',
  110: '双方虚手进入点目。本谱按当前盘面计数为黑 62，白 26.5。',
}
const yoseAlternateNotes = {
  101: '比较谱黑改从左边试探，白也虚手。下一手能否仍在上边提掉两子？先算再翻谱。',
  103: '黑回上边提掉两子，说明这个分支里两处可以分开处理。如果白有更大的反击，先后手的取舍就会改变。',
  105: '黑收掉左边另一点的残子。两条路线的左边摆法略有差别，按本谱计数得失相同。',
  110: '双方虚手，黑 62，白 26.5。复盘时可在沙盘试走白应，以检验上边提子是否真有先手价值。',
}

export const KIFU_LIBRARY: KifuEntry[] = [
  { id: 'shusai-go-1933', title: '三三·星·天元 新布局开篇', category: 'classic', size: 19,
    summary: '吴清源执黑挑战本因坊秀哉。对照实战开篇与白棋先取外势的教学变化。',
    source: 'https://senseis.xmp.net/?GameOfTheCentury',
    sgf: `(;GM[1]FF[4]CA[UTF-8]SZ[19]RU[Japanese]KM[0]DT[1933-10-16]PB[吴清源]PW[本因坊秀哉]GN[三三·星·天元 新布局开篇]
C[主谱取自 1933 年吴清源与本因坊秀哉对局的前十手。附录变化是教学推演。此局为不贴目棋。]
;B[qc]C[黑先占右上三三，先把角部实地的主动权拿在手里。]
;W[cd]C[白以传统小目回应，把左边发展方向留给后续。]
;B[dp]C[黑转向左下星位。三三偏实地，星位偏全局发展。]
;W[pq]C[白占右下小目，四角布子完毕。]
;B[jj]C[黑第五手落在天元。中央的一子没有就地围空，却能同时照应多处战斗。]
(;W[pd]C[实战白先挂右上，限制黑三三向上边舒展。]
;B[qd]C[黑贴住白棋，加强角边联系。]
;W[pe]C[白向外长，避免被黑压到边线。]
;B[ob]C[黑转向上边，保留从低位侵消的空间。]
;W[qn]C[白转去右下守角，实战前十手至此。])
(;W[fc]C[教学变化。白先在上边展开左上小目，以实地效率应对黑天元。]
;B[oc]C[黑也借机在右上延伸，双方暂时把战斗留给以后。]
;W[qn]C[白再守右下，比较这一路与实战先挂角的节奏。]))` },
  { id: 'shusaku-opening', title: '秀策流小目布局典范', category: 'classic', size: 19,
    summary: '以经典三小目开局为例，理解尖顶为什么能兼顾守角和全局。',
    source: 'https://senseis.xmp.net/?ShusakuFuseki',
    sgf: `(;GM[1]FF[4]CA[UTF-8]SZ[19]RU[Japanese]KM[0]GN[秀策流小目布局典范]
C[主谱是传统秀策流的典型布阵，采用古谱不贴目的口径。右上尖顶是辨认这一布局的线索。]
;B[qd]C[右上小目朝向上边，这个方向的挂角尤其值得留意。]
;W[dc]C[白占左上小目，两边都保留展开余地。]
;B[pq]C[黑抢右下小目，准备沿右边相互照应。]
;W[oc]C[白从上边低挂。如果黑立即回应，白就有机会抢最后一个空角。]
;B[cp]C[黑脱先占左下，形成三小目的布局。]
;W[qo]C[白挂右下，右边的黑阵受到两端的试探。]
(;B[pe]C[秀策尖顶。黑在右上斜连，以较稳健的厚度保护小目。]
;W[kc]C[教学续招。白沿上边拆开，争取让挂角之子取得根据。]
;B[qk]C[黑回看右边大场，右上、右下开始产生呼应。])
(;B[po]C[教学变化。黑先接近右下白子，比较局部紧凑与右上尖顶的全局收益。]
;W[qn]C[白向右边伸展，右上仍有后续挂角战斗。]))` },
  { id: 'chinese-fuseki', title: '中国流布局与侵入应对', category: 'classic', size: 19,
    summary: '并排研究高、低中国流，比较肩冲、入侵和外侧应接。',
    source: 'https://senseis.xmp.net/?ChineseFuseki',
    sgf: `(;GM[1]FF[4]CA[UTF-8]SZ[19]RU[Chinese]KM[7.5]GN[中国流布局与侵入应对]
C[这是一份布局示意。黑先建立右边的同侧阵势，白在选择侵入之前要估算逃跑方向。]
;B[pd]C[黑占右上星位，四线子更容易向中央发力。]
;W[dp]C[白占左下，避免一开始就集中到同一侧。]
;B[pq]C[右下小目给黑提供角地支点。]
;W[dd]C[白占左上。现在黑有机会把右边三颗棋子组织起来。]
(;B[pk]C[高中国流。第四线留给中央更多潜力，边上也留下较深的侵入空间。]
;W[rg]C[白从右上侧试探，选看黑棋夹击后仍能就地求活的方向。]
;B[pf]C[黑从内侧照应上角，给白边线上做活的空间，争取外侧主动。]
;W[ri]C[白沿右边拆开，先顾自身根据。])
(;B[qk]C[低中国流。第三线先照顾边空，受到外侧肩冲时要留意中央。]
;W[pp]C[白靠右下黑子，借局部接触逼黑决定发展方向。]
;B[qp]C[黑从右侧扳，挡住白向阵势内部展开。]
;W[oq]C[白转向下边，利用两面接触减轻受攻。]
;B[po]C[黑再扳，开始组织外侧联络。]
;W[op]C[白连络左侧，力争让右下角与左下呼应。]
;B[qq]C[黑补出角上根基，白棋可以继续向外求安定。]
;W[oo]C[白在中央长出，随后可以考虑转身。]))` },
  { id: 'kobayashi-fuseki', title: '小林流布局与实地均衡', category: 'classic', size: 19,
    summary: '研究小林流的紧凑阵势，再比较右下打入和从下边侵消。',
    source: 'https://senseis.xmp.net/?KobayashiFuseki',
    sgf: `(;GM[1]FF[4]CA[UTF-8]SZ[19]RU[Japanese]KM[6.5]GN[小林流布局与实地均衡]
C[主干为常见小林流构形，两个后续分支供比较。重点看黑棋守住的实地和仍需照应的薄处。]
;B[pd]C[黑先落右上星位。]
;W[dp]C[白占左下星位。]
;B[pq]C[黑占右下小目，落子方向朝向下边。]
;W[dd]C[左上交给白。]
;B[fq]C[黑挂左下，以右下的呼应支持这颗挂角子。]
;W[cn]C[白向左边守住角地，黑获得向下边布阵的机会。]
;B[jp]C[黑在第四线接应挂角一子，小林流的下边阵势由此成形。]
(;W[qn]C[白先挂右下，从右边给小目施压。]
;B[qo]C[黑从下方靠住，尽量让战斗远离己方下边的实空。]
;W[po]C[白扳向中央，为打入子留出腾挪空间。])
(;W[hq]C[白沿下边直接试探。这里离左下白角近，黑逼迫过紧可能帮白接回。]
;B[hp]C[黑从上方封住，优先保持外侧的联系。]
;W[gr]C[白向左下腾挪，比较这个方向和从右下挂角的区别。]))` },
  { id: 'joseki-san-san', title: '星位小飞挂与点三三定式', category: 'joseki', size: 19,
    summary: '比较点三三后的挡向、连扳和伸长，也可另选小飞挂角。先看哪一边有配合。',
    source: 'https://senseis.xmp.net/?33Invasion',
    sgf: `(;GM[1]FF[4]CA[UTF-8]SZ[19]RU[Chinese]KM[7.5]GN[星位小飞挂与点三三定式]AB[dd][pd]AW[dp][fq]PL[W]
C[左下白以星位加小飞守角为对照，本题重点在右上。白可直接点三三，也可小飞挂角。]
(;W[qc]C[白先点三三。角上两条边容易做眼，黑可决定从哪一侧把白封住。]
(;B[pc]C[黑从上边挡，将来重视上边的厚势。]
;W[qd]C[白沿右边长，给角里争气。]
;B[qe]C[黑扳住白棋的头。]
;W[re]C[白反扳，准备沿边取得眼位。]
;B[qf]C[黑从外侧连扳，后续先看有无断点和征子。]
;W[rf]C[白沿二路长，增加右侧的眼位。]
;B[qg]C[黑从外侧长出。可对照角里的白棋和朝向外部的黑棋。])
(;B[qd]C[黑从右边挡，想把外侧势力留给右边。]
;W[pc]C[白沿上边长。]
;B[oc]C[黑顺势压住上边。]
;W[ob]C[白借二路扳出眼位。]
;B[pb]C[黑在上边切入，中间仍有后续交换，先数双方的气。]
;W[qb]C[白补紧角上联系，避免三三子在角里孤立。])
(;B[pc]C[仍从上边挡，比较下一手选长的结果。]
;W[qd]C[白沿右边发展。]
;B[pe]C[黑选择长出，先把外侧棋形接稳。]
;W[qe]C[白顺着右侧扩大角里的空间，外势的收益较缓。]
;B[qf]C[黑再封住边路，后续重点是黑外棋的联络。]))
(;W[nc]C[白小飞挂星位，争取从上边取得根据。]
;B[oc]C[黑从斜上方贴住，用尖靠施压。]
;W[nd]C[白向中央长，保留与上边的联系。]
;B[pf]C[黑向右边守护星位，白可回头经营上边。]))` },
  { id: 'joseki-komoku-high', title: '小目高挂一间低夹定式', category: 'joseki', size: 19,
    summary: '小目高挂受一间低夹后，试走托退、点三三与向外反夹。',
    sgf: `(;GM[1]FF[4]CA[UTF-8]SZ[19]RU[Chinese]KM[7.5]GN[小目高挂一间低夹定式]AB[qd]PL[W]
C[从右上小目起摆。夹击后的三条路线展示不同的取舍，局部下完仍要回看全局。]
;W[od]C[白高挂，在第四线争取走向中央。]
;B[mc]C[黑一间低夹，限制白棋直接沿边拆开。]
(;W[oc]C[白先靠近角边，试图用托退建立根据。]
;B[pc]C[黑贴住白，保护小目外侧。]
;W[nc]C[白沿边退，保持与高挂之子的联络。]
;B[md]C[黑长出，局部接触后优先稳住夹击子。])
(;W[qc]C[白利用三三试探角里的做活空间。]
;B[pc]C[黑挡住靠上的出路。]
;W[rc]C[白从边线长开，仍需处理角里与外部挂角子的联系。]
;B[rd]C[黑扳住边线，白若再下应先数角里的眼位。])
(;W[kc]C[白到夹击子外侧反夹，主动把局部战斗扩大。]
;B[ld]C[黑向中央出头，同时防止夹击子被两边封死。]
;W[nd]C[白接应原高挂子，两侧同时存在断点。]
;B[me]C[黑继续向中腹发展。此变化尤其依赖附近配合。]))` },
  { id: 'joseki-komoku-low', title: '小目低挂托退与守角定式', category: 'joseki', size: 19,
    summary: '以低挂为起点，比较托退、守角和暂时脱先三种处理。',
    sgf: `(;GM[1]FF[4]CA[UTF-8]SZ[19]RU[Chinese]KM[7.5]GN[小目低挂托退与守角定式]AB[qd]PL[W]
C[黑有右上小目。低挂后先分清白棋求根据与黑棋守住实地的目标。]
;W[oc]C[白从上边低挂，兼顾向左展开和向角里试探。]
(;B[pc]C[黑托住挂角子，先阻止白直接向里滑。]
;W[od]C[白长出，保持角外的联络。]
;B[pe]C[黑尖顶，右上角形成稳健的形状。]
;W[lc]C[白沿边拆开，处理好挂角一带的根据。])
(;B[qf]C[黑向右边守角，角里更安定，但白在上边容易展开。]
;W[lc]C[白拆上边，先把低挂的收益拿到手。]
;B[dc]C[黑赶去左上，占住下一处空角。])
(;B[dp]C[黑脱先占左下。局部压力仍在，前提是左下收益值得交换。]
;W[qc]C[白马上探入三三，要求黑重新处理角地。]
;B[rd]C[黑从右边接应小目，白仍有上边的后续。]
;W[pc]C[白连起两颗低位棋子，取得角边的活动空间。]))` },
  { id: 'ninexnine-full', title: '9 路中盘攻防与收官全谱', category: 'game', size: 9,
    summary: '从四角争夺走到双虚手、点目。可从右边攻防或收官阶段开始猜招。',
    sgf: '(;GM[1]FF[4]CA[UTF-8]SZ[9]RU[Chinese]KM[7.5]RE[B+14.5]GN[9 路中盘攻防与收官全谱]PB[黑方]PW[白方]'
      + 'C[由手谈 AI 自弈得到的教学范局。对照 29、61、69 手，观察边角外气变少时为什么会出现大提子。]'
      + annotatedMoves(finalMoves, finalNotes) + ')' },

  { id: 'ear-reddening-opening', title: '耳赤之局开篇与大斜构思', category: 'classic', size: 19,
    summary: '重走秀策对幻庵因硕的实战开篇，在右下大斜接触处对照实战和教学变化。',
    source: 'https://homepages.cwi.nl/~aeb/go/games/games/Shusaku/126.sgf',
    sgf: `(;GM[1]FF[4]CA[UTF-8]SZ[19]RU[Japanese]KM[0]DT[1846-09-11]PB[安田秀策]PW[井上幻庵因硕]GN[耳赤之局开篇与大斜构思]
C[主谱取自 1846 年耳赤之局的前 34 手。右下是大斜定式的早期交锋。耳赤一手出现在实战第 127 手，可沿来源继续打全谱。]
;B[qd]C[秀策以右上小目开始。]
;W[dc];B[pq]C[黑在右下再占小目，方向转向下边。]
;W[oc];B[cp]C[白先挂右上，黑转占左下，留下三小目布阵。]
;W[cf];B[ep];W[qo]C[白挂右下。黑左下已有配合，可以决定把战斗引向哪边。]
;B[pe]C[黑先在右上走秀策尖顶。]
;W[np];B[po]C[白从下边再靠近右下角，黑以大斜应接，争取向右边发展。]
;W[pp];B[op];W[qp];B[oq]C[纠缠从挂角点转到角外：分开看靠上和靠左的两串白棋。]
;W[oo];B[pn];W[qq];B[nq];W[on];B[pm];W[om];B[pl];W[mp]C[白从下边顶住。黑接下来要选择顺势压住，还是向底边取得更宽的根据。]
(;B[mq]C[实战第 25 手。黑沿下边接触，经典讲评常以此手对照更舒展的下边滑入。]
;W[ol];B[pk];W[lq];B[lr];W[kr]C[白先走外侧，再在下边接触。黑角边联络与白外侧发展要分别评估。]
;B[lp];W[kq];B[qr];W[rr]C[实战开篇到此。角里外面都有余味，原谱后续的重点还会多次转移。])
(;B[lr]C[教学变化。黑直接滑向下边，先利用边线和左下黑棋的接应。]
;W[lq]C[白从上方压，尝试掌握外部的方向。]
;B[kr]C[黑沿边伸长，比较这一手与贴住白棋时黑自身的气和根据。]))` },
  { id: 'sanrensei-opening', title: '三连星宇宙流布局', category: 'classic', size: 19,
    summary: '右边三颗星组成宇宙流阵势。比较三线打入取根据和四线阵外肩冲浅消。',
    source: 'https://senseis.xmp.net/?Sanrensei',
    sgf: `(;GM[1]FF[4]CA[UTF-8]SZ[19]RU[Chinese]KM[7.5]GN[三连星宇宙流布局]
C[参考三连星布阵写成的教学谱。两个后续分支分别展示深打与浅消，实战仍需根据两侧棋子选择方向。]
;B[pd]C[黑占右上星，四线棋给中央留出发力空间。]
;W[dp];B[pp]C[黑抢右下星，让上下两角在同一侧互相照应。]
;W[dd];B[pj]C[黑占右边星，三连星成形。上、下两段三线有潜入空间，向中央仍有很大模样。]
(;W[qg]C[白从右上侧三线深打。离上角较近，先找借角的路线，也留意中央出头。]
;B[pg]C[黑从外侧封住中腹。白若能沿边取得根据，黑要把外势用到别处。]
;W[qe];B[pe];W[rg]C[白把棋展开到边线，继续数眼位，同时留意上角能不能利用。])
(;W[oi]C[白先从阵外肩冲中间一颗星子，避免同时落入两角夹击。]
;B[pi]C[黑在靠边一侧应接，仍保有右边的发展。]
;W[ni];B[ph];W[nh]C[白向中央长并保持退路。模样已缩小，下一手可脱先比较全局。]))` },
  { id: 'joseki-star-double-approach', title: '星位小飞挂一间高夹定式', category: 'joseki', size: 19,
    summary: '同一起点下比较点三三、托退与反夹，判断白要实地、根据还是外侧主动。',
    sgf: `(;GM[1]FF[4]CA[UTF-8]SZ[19]RU[Chinese]KM[7.5]GN[星位小飞挂一间高夹定式]AB[pd]PL[W]
C[手谈教学谱，从右上星位起摆。三个分支到达可以比较的局部形状，脱先前仍需检查全盘的厚薄和征子。]
;W[nc]C[白低位小飞挂，准备在上边展开。]
;B[ld]C[黑隔一间在四线高夹，限制白向左拆，给中央留有出头方向。]
(;W[qc]C[白点三三，暂且把挂角子留在外面。]
;B[pc];W[qd];B[qe];W[re];B[qf];W[rf]C[白沿边找眼，黑在外侧筑墙。若左边已有己方厚棋，黑还要避免把两块厚势用在同一处。])
(;W[oc]C[白从挂角子贴近星位方向，争取以接触换来边上的根据。]
;B[od]C[黑挡在四线，靠紧白棋，避免白轻松进入角地。]
;W[nb]C[白退向边线。保留腾挪空间的同时，仍要防夹击子从外侧压上。]
;B[nd];W[mb]C[黑沿外侧走厚，白向边上伸，比较两方棋的后续发展。])
(;W[jc]C[白从高夹子外侧反夹，把争夺从右上角扩大到上边。]
;B[md];W[nd];B[me]C[黑向中央舒展，白照应原挂角子。两侧黑白都是多块棋，附近的援子往往决定后续。]))` },
  { id: 'joseki-komoku-enclosure', title: '小目无忧角与侵消应对', category: 'joseki', size: 19,
    summary: '围绕小飞守角比较肩冲浅消、直接试探和外侧挂逼，观察黑棋怎样兼顾边角。',
    sgf: `(;GM[1]FF[4]CA[UTF-8]SZ[19]RU[Chinese]KM[7.5]GN[小目无忧角与侵消应对]AB[qd][rf][pk]PL[W]
C[手谈教学谱。右上黑以小目加小飞成无忧角，右边另有一子接应。白根据附近援子比较外消和直接试探。]
(;W[oj]C[白先在右边黑子靠中腹的一侧肩冲，争取缩小右边的潜力。]
;B[pj];W[nj];B[pi];W[nh]C[黑贴走并延伸，白保持向中腹的退路。右边已受限制，可停下来比较还有没有必要继续围绕此处。])
(;W[qc]C[白直接点三三试探。从这里入角很紧，必须先算黑封锁时向哪边连。]
;B[pc];W[rc];B[rd];W[qb]C[白在角的边线上延伸。眼位还有限，须继续读角里是否能活、外面能否接应。])
(;W[nc]C[白先在上边挂逼。从外侧施压，留下往左拆开和将来接触角部的选择。]
;B[oc];W[nd];B[od];W[lc]C[一轮接触后白沿上边取得根据。黑角较稳，白仍可回头减轻右边模样。]))` },
  { id: 'thirteen-middle-game', title: '13 路中盘攻防与转型范局', category: 'game', size: 13,
    summary: '从布阵到双虚手，比较白第 30 手分流后的中腹、两翼战斗和最终转换。',
    sgf: '(;GM[1]FF[4]CA[UTF-8]SZ[13]RU[Chinese]KM[7.5]GN[13 路中盘攻防与转型范局]PB[黑方]PW[白方]'
      + 'C[由手谈 AI 自弈制作。两条完整路线在第 30 手分岔，观察局部提子如何转换成不同的全盘结果。最后按当前盘面、中国规则和白贴 7.5 计分。]'
      + annotatedMoves(middleOpening, middleOpeningNotes)
      + '(' + annotatedMoves(middleMain, middleMainNotes, middleOpening.length) + 'RE[W+60.5])'
      + '(' + annotatedMoves(middleAlternate, middleAlternateNotes, middleOpening.length) + 'RE[B+3.5]))' },
  { id: 'endgame-yose-drill', title: '9 路官子收束专项范谱', category: 'game', size: 9,
    summary: '从第 100 手开始比较两处边线收尾次序。两路均保留完整终局，便于复盘对照。',
    sgf: '(;GM[1]FF[4]CA[UTF-8]SZ[9]RU[Chinese]KM[7.5]GN[9 路官子收束专项范谱]PB[黑方]PW[白方]'
      + 'C[由手谈 AI 自弈制作。跳到第 100 手，用上边和左边的两处手段复习虚手、出入和落子次序。]'
      + annotatedMoves(yoseOpening, yoseOpeningNotes)
      + '(' + annotatedMoves(yoseMain, yoseMainNotes, yoseOpening.length) + 'RE[B+35.5])'
      + '(' + annotatedMoves(yoseAlternate, yoseAlternateNotes, yoseOpening.length) + 'RE[B+35.5]))' },
]
