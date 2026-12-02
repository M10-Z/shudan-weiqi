export const GLOSSARY_CATEGORIES = ['规则基础', '棋形步法', '战术手筋', '布局官子'] as const
export type GlossaryCategory = (typeof GLOSSARY_CATEGORIES)[number]

export interface GlossaryEntry {
  id: string
  term: string
  pinyin: string
  english: string
  category: GlossaryCategory
  summary: string
  tip: string
}

function entry(category: GlossaryCategory, id: string, term: string, pinyin: string, english: string,
  summary: string, tip: string): GlossaryEntry {
  return { id, term, pinyin, english, category, summary, tip }
}

export const GLOSSARY: GlossaryEntry[] = [
  entry('规则基础', 'liberty', '气', 'qì', 'Liberty',
    '与一块棋横竖相邻的空交点。同一块棋的棋子共享气，每个交点只计一次。', '沿棋块外围一圈数；斜着相邻的空点不算气。'),
  entry('规则基础', 'atari', '打吃', 'dǎ chī', 'Atari',
    '棋块只剩一口气，对手下一手可以将它提走。也称叫吃。', '打吃前先算对方伸长之后的气，免得替对方走顺。'),
  entry('规则基础', 'capture', '提子', 'tí zǐ', 'Capture',
    '一块棋最后一口气被对方占据时，它的棋子一起从盘上移走。', '先提无气的对方棋块，再检查落子方的气。'),
  entry('规则基础', 'suicide', '禁着点', 'jìn zhuó diǎn', 'Forbidden point',
    '本站禁止落子后己方棋块无气的自杀着，也禁止违反劫规则的着法。', '进虎口前先问能否提子；能提走对手就可能有气。'),
  entry('规则基础', 'ko', '打劫', 'dǎ jié', 'Ko',
    '双方可以轮流提回一颗棋，但立即回提会重复局面，需要先在别处交换。', '找对方值得应的劫材，顺便算清消劫要付多少代价。'),
  entry('规则基础', 'eyes', '真眼与假眼', 'zhēn yǎn yǔ jiǎ yǎn', 'True and false eyes',
    '真眼由同一块棋稳固包围；假眼看似被圈住，围眼的棋子却可能被分断或打吃。', '先看外围联络，再检查眼位的斜角。'),
  entry('规则基础', 'seki', '双活', 'shuāng huó', 'Seki',
    '相邻的两方棋块都无法先紧气并吃掉对方，因而共同存活。', '点目前确认公气，切勿顺手填上对杀的公共气。'),
  entry('规则基础', 'komi-scoring', '贴目与数子／数目', 'tiē mù yǔ shǔ zǐ / shǔ mù', 'Komi, area and territory scoring',
    '贴目补偿白方后行。中国数子看活子与围空，日韩数目看围空、提子与死子等。', '从开局就确认规则和贴目，形势判断时沿用同一口径。'),

  entry('棋形步法', 'extend', '长', 'cháng', 'Extension',
    '从己方棋子沿横线或竖线紧邻延伸一格。', '接触战先数长出后的气和后续断点。'),
  entry('棋形步法', 'stand', '立', 'lì', 'Descent',
    '从己方棋子朝最近边线直走一格，常用于做眼、封边或阻渡。', '立下之前也要算对手能否沿一路扳过。'),
  entry('棋形步法', 'diagonal', '尖', 'jiān', 'Diagonal move',
    '从己方棋子斜走一格，兼有联络与发展的作用。', '遇到对手点象眼，检查另一个连接点是否安全。'),
  entry('棋形步法', 'knight', '飞', 'fēi', 'Knight’s move',
    '小飞走成日字，大飞比小飞更远，用较少手数拓宽范围。', '附近有敌子时，先算小飞之间能否被跨断。'),
  entry('棋形步法', 'jump', '跳', 'tiào', 'Jump',
    '沿直线隔空前进。单关跳中间隔一个交点，常用于出头。', '弱棋先向宽处跳，落子前看看中间的断点。'),
  entry('棋形步法', 'cap-pincer', '镇与夹', 'zhèn yǔ jiā', 'Cap and pincer',
    '镇从中腹压住出头方向；夹从沿边的另一端限制对方就地取得根据。', '附近有己方支援时，封锁通常更容易兑现。'),
  entry('棋形步法', 'tiger-mouth', '虎口', 'hǔ kǒu', 'Tiger’s mouth',
    '三颗棋子在三个方向围住同一个交点，可借这个空点联络。', '防扑和倒扑时，要把外围棋子的气一并算进去。'),
  entry('棋形步法', 'bad-shape', '愚形三角与裂形', 'yú xíng sān jiǎo yǔ liè xíng', 'Empty triangle and split shape',
    '空三角常让三子重复用力；裂形被敌子刺入，棋子彼此难以照应。', '先检查相邻棋子是否已经能连，再决定要不要多补一手。'),

  entry('战术手筋', 'ladder', '征子', 'zhēng zǐ', 'Ladder',
    '从两侧交替打吃，把对方沿阶梯形赶到边缘提掉。', '开征前沿整条阶梯检查引征子。'),
  entry('战术手筋', 'net', '枷吃', 'jiā chī', 'Net',
    '先从外面罩住逃跑路线，使被围棋子跑向任一侧都无法脱身。', '征不动时看能否布网，再分别验证两侧的逃路。'),
  entry('战术手筋', 'snapback', '扑与倒扑', 'pū yǔ dào pū', 'Throw-in and snapback',
    '扑是在虎口送子迫使对手应接；倒扑利用其提子后只剩一气，在原处反提整块。', '算到对手提完那一刻，确认对方整块只有一口气。'),
  entry('战术手筋', 'connect-and-die', '接不归', 'jiē bù guī', 'Connect and die',
    '被围棋看似能连到旁边，连接以后整块仍气短而被提。', '把连接后的整块棋当作一个整体，再数一遍气。'),
  entry('战术手筋', 'squeeze', '滚打包收', 'gǔn dǎ bāo shōu', 'Squeeze',
    '利用连续打吃和弃子，把对方逼成气短的一团，顺势在外围封锁。', '每次打吃都问两件事：对方的气变多还是变少，己方外势能否连成。'),
  entry('战术手筋', 'wedge-crosscut', '挖与跨', 'wā yǔ kuà', 'Wedge and crosscut',
    '挖是插进两子之间的空点，跨是在对方斜连等棋形上交叉切断。', '读完对方反打，再判断自己哪边能长、哪边可弃。'),
  entry('战术手筋', 'under-connect', '渡过', 'dù guò', 'Connection underneath',
    '沿边线从对方棋子下方通过，把原本分开的两块棋联络起来。', '扳渡或小飞渡之前，先算对方顶断后双方的气。'),
  entry('战术手筋', 'eye-race', '有眼杀无眼', 'yǒu yǎn shā wú yǎn', 'An eye wins a liberty race',
    '对杀中有眼一方常能先占公气，眼位可留作最后一气。结论取决于外气、眼形和应手。', '先分外气、公气和眼内气，再算谁先提。'),

  entry('布局官子', 'corners-first', '金角银边草肚皮', 'jīn jiǎo yín biān cǎo dù pí', 'Corners, sides, then center',
    '圈同样大小的空，角可借两条边，边可借一条，中腹需要四面围。', '空角通常值得优先占，已有弱棋受攻时先看急所。'),
  entry('布局官子', 'corner-play', '占角、守角、挂角', 'zhàn jiǎo, shǒu jiǎo, guà jiǎo', 'Corner occupation, enclosure and approach',
    '占空角取得据点，守已有角增加安定，挂角从外侧接近并限制对手发展。', '选择挂角方向时，先看相邻一边是谁的棋多。'),
  entry('布局官子', 'urgent-big', '急所与大场', 'jí suǒ yǔ dà chǎng', 'Urgent point and big point',
    '急所关系到生死、联络或分断；大场是能带来较多空或发展潜力的地方。', '试想对手抢先走一手，再比较两处的实际损失。'),
  entry('布局官子', 'thickness', '厚势与薄味', 'hòu shì yǔ bó wèi', 'Thickness and weakness',
    '厚势是联络稳固、可以向外施力的棋；薄味是可利用的断点、气紧或眼位不足。', '借厚势攻击远处薄棋，少在厚棋脚下重复围小空。'),
  entry('布局官子', 'leaning-attack', '缠绕攻击', 'chán rào gōng jī', 'Double attack',
    '用同一方向的行棋同时压迫两块弱棋，让对手难以兼顾。', '先分清两块棋的强弱，并准备把攻击所得换成地盘或外势。'),
  entry('布局官子', 'sacrifice', '弃子转身', 'qì zǐ zhuǎn shēn', 'Sacrifice and switch',
    '放掉价值较小或难救的棋子，换取先手、外势或另一处的实地。', '先确认那些棋子是否承担分断任务，再计算放弃后的回报。'),
  entry('布局官子', 'sente-reverse', '先手与逆收官子', 'xiān shǒu yǔ nì shōu guān zǐ', 'Sente and reverse sente',
    '先手官子带有值得回应的后续威胁；逆收抢掉对手原本的先手官子。', '先核实手段是否真能逼应，再算逆收能挡去多少损失。'),
  entry('布局官子', 'endgame-swing', '出入计算', 'chū rù jì suàn', 'Endgame swing',
    '分别假设黑先、白先，比较两个结果的净目差，得到局部的出入大小。', '把双方的提子和地盘都算进去，并始终使用同一套规则。'),
]
