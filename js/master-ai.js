// 大宝高人秘镜 — 离线高阶牌阵联动引擎 + 国内外多模型 AI 流式解牌引擎
(() => {
  'use strict';

  // ==================== 主流 AI 厂商一键预设 ====================
  const AI_PRESETS = {
    flower_proxy: {
      id: 'flower_proxy',
      name: '花之密语专属安全通道（默认免密 · 防盗刷直连）',
      protocol: 'proxy',
      baseUrl: 'https://flower-whisper-tarot.netlify.app/.netlify/functions/tarot-ai',
      model: 'deepseek-chat',
      models: ['deepseek-chat'],
      noKeyRequired: true,
      hint: '已内置服务端加密转发通道，所有人打开即用，无需填写 API Key，密钥完全藏在云端服务器内。'
    },
    deepseek: {
      id: 'deepseek',
      name: 'DeepSeek 官方（首推 · 国内浏览器直连已实测通过）',
      protocol: 'openai',
      baseUrl: 'https://api.deepseek.com/chat/completions',
      model: 'deepseek-chat',
      models: ['deepseek-chat', 'deepseek-reasoner'],
      hint: '中文文笔细腻、洞察力强，已实测支持浏览器 CORS 直连且免梯子。可在 platform.deepseek.com 获取 Key。'
    },
    siliconflow: {
      id: 'siliconflow',
      name: '硅基流动 SiliconFlow（国内多模型 · 浏览器直连已实测通过）',
      protocol: 'openai',
      baseUrl: 'https://api.siliconflow.cn/v1/chat/completions',
      model: 'deepseek-ai/DeepSeek-V3',
      models: ['deepseek-ai/DeepSeek-V3', 'Qwen/Qwen2.5-72B-Instruct', 'deepseek-ai/DeepSeek-R1'],
      hint: '一个账号调用 DeepSeek / Qwen 等多款国产大模型，已实测支持浏览器 CORS 直连，注册带体验额度。可在 cloud.siliconflow.cn 获取 Key。'
    },
    kimi: {
      id: 'kimi',
      name: 'Kimi / Moonshot（温柔文艺 · 浏览器直连已实测通过）',
      protocol: 'openai',
      baseUrl: 'https://api.moonshot.cn/v1/chat/completions',
      model: 'moonshot-v1-8k',
      models: ['moonshot-v1-8k', 'moonshot-v1-32k'],
      hint: '文字润色温柔有质感，已实测支持浏览器 CORS 直连，适合润色对外沙龙手记。可在 platform.moonshot.cn 获取 Key。'
    },
    qwen: {
      id: 'qwen',
      name: '通义千问 DashScope（阿里云 · 浏览器直连已实测通过）',
      protocol: 'openai',
      baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions',
      model: 'qwen-plus',
      models: ['qwen-plus', 'qwen-max', 'qwen-turbo'],
      hint: '阿里云百炼官方兼容接口，已实测支持浏览器 CORS 直连，稳定大气。可在 bailian.console.aliyun.com 获取 Key。'
    },
    gemini: {
      id: 'gemini',
      name: 'Google Gemini 原生接口（浏览器直连已实测通过）',
      protocol: 'gemini',
      baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
      model: 'gemini-2.5-flash',
      models: ['gemini-2.5-flash', 'gemini-2.5-pro', 'gemini-2.0-flash'],
      hint: '使用 Google AI Studio API Key（aistudio.google.com），已实测支持浏览器 CORS 直连。国内无梯子手机可填反向代理 Base URL。'
    },
    zhipu: {
      id: 'zhipu',
      name: '智谱清言 BigModel（需自配跨域代理）',
      protocol: 'openai',
      baseUrl: 'https://open.bigmodel.cn/api/paas/v4/chat/completions',
      model: 'glm-4-flash',
      models: ['glm-4-flash', 'glm-4-plus', 'glm-4-air'],
      hint: '提示：实测智谱官方接口未开放浏览器跨域（CORS），直接填官方地址会被浏览器拦截，建议改用 DeepSeek / 硅基流动 / 通义千问 / Kimi，或填入支持跨域的中转地址。'
    },
    custom: {
      id: 'custom',
      name: '自定义 OpenAI 兼容接口 / 中转站',
      protocol: 'openai',
      baseUrl: 'https://api.openai.com/v1/chat/completions',
      model: 'gpt-4o-mini',
      models: [],
      hint: '支持任意标准 OpenAI Chat Completions 兼容接口、国内聚合中转或本地模型网关。'
    }
  };

  // ==================== 离线高阶牌阵联动密码引擎 ====================
  function parseRankInfo(card) {
    if (card.arcana === 'major') {
      const num = parseInt(card.id.slice(1), 10);
      return { kind: 'major', num };
    }
    const num = parseInt(card.id.slice(1), 10); // 1..14
    if (num >= 11) {
      const courtNames = { 11: '侍从', 12: '骑士', 13: '皇后', 14: '国王' };
      return { kind: 'court', num, courtName: courtNames[num] };
    }
    return { kind: 'pip', num };
  }

  function analyzeMasterPatterns(items, spread, question, sitterName, readingFor = 'self') {
    const elems = { '火': 0, '水': 0, '风': 0, '土': 0 };
    const majors = [];
    const courts = [];
    const pipNums = {};
    let revCount = 0;

    items.forEach((it, idx) => {
      const c = it.card;
      if (elems[c.element] !== undefined) elems[c.element]++;
      if (it.reversed) revCount++;
      const r = parseRankInfo(c);
      if (r.kind === 'major') majors.push({ ...it, idx });
      if (r.kind === 'court') courts.push({ ...it, idx, courtName: r.courtName });
      if (r.kind === 'pip') {
        if (!pipNums[r.num]) pipNums[r.num] = [];
        pipNums[r.num].push({ ...it, idx });
      }
    });

    const insights = [];
    const isSelf = readingFor !== 'friend';
    const targetLabel = isSelf ? '你' : (sitterName ? sitterName : '对方');

    // 1. 元素生克与缺失诊断
    const activeElems = Object.entries(elems).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
    const missingElems = Object.entries(elems).filter(([, v]) => v === 0).map(([k]) => k);

    if (items.length >= 3) {
      const [topE, topN] = activeElems[0] || ['', 0];
      let elemLine = '';
      if (topN >= Math.ceil(items.length * 0.6)) {
        const overMap = isSelf ? {
          '火': '火元素极度集中：你心里正燃着一股想冲破现状的劲儿，行动力在线，但也要留意别因为太着急而跳过铺垫。',
          '水': '水元素高度弥漫：这件事牵动你最多的不是道理，而是情绪安全感与委屈，先好好抱抱自己的感受比硬讲理重要得多。',
          '风': '风元素明显过载：你最近在脑海里把这件事来回推演了太多次，想得越细反而越容易内耗卡住，先落一个小动作会立刻松快。',
          '土': '土元素厚重主导：踏实感、现实条件与长远回报才是你心里最看重的底线，顺着务实的节奏稳步推进最让你安心。'
        } : {
          '火': `火元素极度集中：${targetLabel}内心有一股压不住的冲动或渴望，行动力强，但也容易因太急而忽略铺垫。`,
          '水': `水元素高度弥漫：这件事本质上不是逻辑问题，而是“情绪价值、安全感与委屈”的博弈，先共情再讲理最能走进${targetLabel}心里。`,
          '风': `风元素明显过载：${targetLabel}此刻正陷在过度分析、反复权衡或深夜内耗里，脑子转得太快反而卡住了行动。`,
          '土': `土元素厚重主导：现实条件、时间成本与长期稳妥感才是${targetLabel}最在乎的底层砝码，别只聊浪漫幻想。`
        };
        elemLine = overMap[topE];
      } else if (elems['水'] > 0 && elems['风'] > 0 && elems['火'] === 0 && elems['土'] === 0) {
        elemLine = isSelf
          ? '水风交织、火土偏弱：情绪与思绪都在高速转动，但现实里还没真正迈出那一步——选一件今天就能做完的小事破局，心马上就稳了。'
          : '水风交织、火土缺席：典型的“心里想很多、情绪翻涌，但现实迟迟没迈出步子”——点破这种“光想不动”的卡点会非常准。';
      } else if (elems['火'] > 0 && elems['水'] > 0 && elems['土'] === 0) {
        elemLine = '火水碰撞、缺少土元素：有热情也有情绪张力，忽冷忽热或拉扯感强，关键缺一个落到实处的具体约定或时间节点。';
      } else if (missingElems.length === 0) {
        elemLine = '火水风土四元素齐全：极其难得的完整格局，说明这件事的各个维度条件已备齐，只看内心最终如何落锤。';
      } else {
        const missHint = {
          '土': '局中缺「土」：想法和感受都在线，但现实落地、具体时间表或物质基础偏弱，把承诺落到一件小事上最关键。',
          '火': '局中缺「火」：缺一口破局的勇气和主动权，容易陷入互相观望谁先迈第一步的停顿。',
          '水': '局中缺「水」：偏理性或务实，情感温度与柔软表达不够，适当示弱或表达真实在意反而是奇招。',
          '风': '局中缺「风」：缺一次彻底摊开、清清楚楚的坦诚沟通，很多事靠猜反而越猜越偏。'
        };
        elemLine = `主导能量偏向「${topE}元素」；${missHint[missingElems[0]] || ''}`;
      }
      insights.push({
        icon: '🜂',
        title: '元素流动与隐藏缺口',
        body: elemLine
      });
    } else if (items.length === 1) {
      const only = items[0];
      insights.push({
        icon: '🜂',
        title: '单牌核心能量定调',
        body: `此牌属「${only.card.element}元素 · ${only.card.suitLabel}」，${only.reversed ? '逆位提示能量向内受阻或处于延迟调整期，先安顿内心卡点再对外推进。' : '正位能量通畅外显，表里如一，直接抓住牌面最核心的意象即可。'}`
      });
    }

    // 2. 灵魂主牌（大阿卡纳权重）
    if (majors.length > 0) {
      const mainMajor = majors[majors.length - 1];
      const posTitle = spread.positions[mainMajor.idx]?.title || `第${mainMajor.idx + 1}位`;
      insights.push({
        icon: '✦',
        title: `宿命锚点 · ${majors.length} 张大阿卡纳`,
        body: isSelf
          ? `整组牌最核心的灵魂课题落在「${posTitle}」的【${mainMajor.card.name}${mainMajor.reversed ? '·逆位' : '·正位'}】上，其他牌都在围着这张主牌展开——读懂它，整件事就透亮了一大半。`
          : `整组牌的灵魂课题落在「${posTitle}」的【${mainMajor.card.name}${mainMajor.reversed ? '·逆位' : '·正位'}】上。解牌时不必平均用力，把一半笔墨放在这张主牌上讲透，层次立刻高出一截。`
      });
    } else if (items.length >= 3) {
      insights.push({
        icon: '✦',
        title: '全小阿卡纳 · 主动权在人不在命',
        body: isSelf
          ? '本组全为小阿卡纳，说明这不是不可逆转的“定局”，主动权牢牢握在你自己手里，通过日常的小调整和沟通就能改写走向。'
          : '本组没有大阿卡纳，说明这不是不可逆转的“宿命大劫”，而是眼下日常选择与沟通就能改写的局面——给对方吃一颗“完全能掌控”的定心丸，效果极佳。'
      });
    }

    // 3. 同数字共鸣 & 宫廷牌人物局
    const repeatedNums = Object.entries(pipNums).filter(([, arr]) => arr.length >= 2);
    if (repeatedNums.length > 0) {
      const numMeaning = {
        1: '多张王牌同现：极强的全新开端与转机信号，新的大门正在敞开。',
        2: '双「2」共鸣：核心议题是“二元平衡、关系拉扯与两难抉择”。',
        3: '双「3」共鸣：事情正处于初步成长、协作表达或第三方因素介入的阶段。',
        4: '双「4」共鸣：渴望稳定安全，但也暗藏停滞与不愿走出舒适区的惯性。',
        5: '双「5」共鸣：正值摩擦、波动与心态考验期，稳住情绪不内耗就能过关。',
        6: '双「6」共鸣：象征流动、互惠、回忆与从失衡走向和谐过渡。',
        7: '双「7」共鸣：非常明显的“评估、考验与内在博弈”，别急着轻信表象。',
        8: '双「8」共鸣：进入加速推进或需要突破自我设限的关键节点。',
        9: '双「9」共鸣：接近尾声的独立沉淀与收官前最后的心理拉锯。',
        10: '双「10」共鸣：周期彻底满格，旧阶段即将落幕并迎来圆满或彻底翻篇。'
      };
      const [n, arr] = repeatedNums[0];
      const names = arr.map(x => x.card.name).join('、');
      insights.push({
        icon: '❖',
        title: `数字共鸣密码（${names}）`,
        body: numMeaning[n] || `同数字牌并现（${names}），强化了该阶段的重复课题，说明这个信号值得格外留意。`
      });
    }

    if (courts.length >= 2) {
      const cList = courts.map(c => `${c.card.name}（${c.card.element}）`).join('、');
      insights.push({
        icon: '♛',
        title: `宫廷牌人物局（${courts.length} 位角色入场）`,
        body: isSelf
          ? `出现 ${cList}：说明这件事牵扯到身边不止一位关键人物的态度，或是你自己内在两种性格在拉扯，先分清“哪一部分才是自己真正想要的”。`
          : `出现 ${cList}：局中明显牵扯多位关键人物的态度或内在两面性格，解牌时帮${targetLabel}厘清“这是自己的意愿，还是受了身边人的影响”。`
      });
    } else if (courts.length === 1 && items.length >= 3) {
      const c = courts[0];
      const posTitle = spread.positions[c.idx]?.title || '';
      insights.push({
        icon: '♛',
        title: `关键人物信号（${c.card.name}）`,
        body: `「${posTitle}」落入宫廷牌【${c.card.name}】，提示此处对应一个鲜活的人（或是${targetLabel}当下最该借用的性格姿态：${c.reversed ? c.card.rev.kw[0] : c.card.up.kw[0]}）。`
      });
    }

    // 4. 自省提问（给自己玩） vs 现场破冰反问（给朋友解牌）
    const hooks = [];
    if (isSelf) {
      if (revCount >= Math.ceil(items.length / 2)) {
        hooks.push('“这件事表面看着还算平静，但我心里是不是已经悄悄憋着一点委屈或犹豫，一直没好意思承认？”');
      } else {
        hooks.push('“如果抛开别人的眼光和顾虑，我心里其实早就有了倾向——我只是需要一份确认，对吗？”');
      }
      if (elems['水'] >= 2) {
        hooks.push('“我最近是不是因为某个小细节，在心里反复演练了很多还没发生的画面？”');
      } else if (elems['风'] >= 2) {
        hooks.push('“利弊其实我已经算得很清了，现在拖住我的，是不是仅仅是‘怕选错后悔’？”');
      } else if (elems['火'] >= 2) {
        hooks.push('“我是不是有点太急着想要一个立刻见效的答案，反而忽略了给自己留一点呼吸感？”');
      } else if (elems['土'] >= 2) {
        hooks.push('“我最需要的那份踏实感，是别人能给的，还是我先为自己定好一个小界限就能拿回来的？”');
      } else {
        const firstCard = items[0];
        const kw = (firstCard.reversed ? firstCard.card.rev : firstCard.card.up).kw[0];
        hooks.push(`“第一张【${firstCard.card.name}】落在了「${kw}」上——最近发生的哪件小事，刚好戳中了这个词？”`);
      }
    } else {
      if (revCount >= Math.ceil(items.length / 2)) {
        hooks.push('“其实这件事表面看起来风平浪静，但你心里是不是已经悄悄憋着一股劲/犹豫了好一阵子，只是不好意思直接说出来？”');
      } else {
        hooks.push('“你现在心里其实隐约已经有倾向了，今天来抽牌更像是想确认一下：顺着那个念头走到底稳不稳，对吗？”');
      }
      if (elems['水'] >= 2) {
        hooks.push('“你最近是不是很容易因为对方一个小细节或一句话，就在心里反复演练很多遍？”');
      } else if (elems['风'] >= 2) {
        hooks.push('“这件事你理智上早就把利弊算清了，现在卡住你的，是不是反而怕做完决定后会后悔？”');
      } else if (elems['火'] >= 2) {
        hooks.push('“你是不是已经有点等不及想要一个痛快结果了，最受不了现在这样不上不下拖着？”');
      } else if (elems['土'] >= 2) {
        hooks.push('“你其实是个很看重踏实感的人，如果一件事看不到实在的回应或长期保障，你很难真正安心，对不对？”');
      } else {
        const firstCard = items[0];
        const kw = (firstCard.reversed ? firstCard.card.rev : firstCard.card.up).kw[0];
        hooks.push(`“从第一张【${firstCard.card.name}】来看，你最近核心的能量都绕着「${kw}」在转——最近是不是刚好发生了一件触动这个点的小事？”`);
      }
    }

    return {
      isSelf,
      elems,
      majorCount: majors.length,
      courtCount: courts.length,
      revCount,
      insights,
      hooks
    };
  }

  // ==================== AI 风格语气预设 ====================
  const AI_TONE_SPECS = {
    gentle: {
      label: '温柔疗愈',
      selfPersona: '你是一位气质温柔、细腻共情的顶级韦特塔罗挚友，像深夜点着香薰的一场走心深聊，先稳稳接住对方的情绪与委屈，再轻声给出有温度的洞察。',
      friendPersona: '你是一位温柔敏锐的资深韦特塔罗导师，指导大宝用“先共情抱住对方、再层层剥开真相”的疗愈风格来给朋友解牌。',
      clientTone: '语气温暖、柔和、治愈，像手写信笺般轻轻托住对方，克制而有抚慰感。'
    },
    direct: {
      label: '清醒直球',
      selfPersona: '你是一位最懂她的清醒挚友兼资深塔罗师，说话干净利落、一针见血但不刻薄。严禁当“端水大师”说模棱两可的废话，直接点破她心里最不敢承认的卡点和最该干脆做出的取舍。',
      friendPersona: '你是一位犀利通透的实战塔罗导师，指导大宝用“一眼看穿核心矛盾、几句清醒直球点醒对方”的高手风范来解牌，绝不和稀泥。',
      clientTone: '语气清醒、通透、有筋骨、句句落在点子上，温柔但绝不端水打太极。'
    },
    mystic: {
      label: '神秘沙龙',
      selfPersona: '你是一位沉静优雅的独立塔罗沙龙主理人，擅长从莱德-韦特牌面的经典画面符号、元素流动与隐秘意象切入，文字带有诗意留白与高阶神秘氛围，让整场解牌像一部精致电影。',
      friendPersona: '你是一位气质沉静的神秘学塔罗大师，指导大宝通过画面符号细节、元素生克与隐秘暗线营造极强的“沙龙高人感”。',
      clientTone: '语气沉静、高级、富有牌面画面意象与诗意留白，像独立沙龙签发的私人藏笺。'
    }
  };

  // ==================== Prompt 组装（自用深度解读 / 给朋友幕后秘参 / 专属手记 / 每日叮嘱） ====================
  function buildReadingPrompt({ mode, readingFor = 'self', spread, question, sitterName, items, masterAnalysis, aiTone = 'gentle', choiceA = '', choiceB = '' }) {
    const tone = AI_TONE_SPECS[aiTone] || AI_TONE_SPECS.gentle;
    const cardsBlock = items.map((it, idx) => {
      const posTitle = it.posTitle || spread.positions[idx]?.title || `位置${idx + 1}`;
      const posHint = it.posHint || spread.positions[idx]?.hint || '';
      const info = it.reversed ? it.card.rev : it.card.up;
      const clarTag = it.isClarifier ? '（补抽细节指引牌）' : '';
      return `${idx + 1}. 【${posTitle}${posHint ? `（${posHint}）` : ''}】${clarTag}${it.card.name}（${it.card.en}）— ${it.reversed ? '逆位' : '正位'} | 元素：${it.card.element} | 关键词：${info.kw.join('、')}`;
    }).join('\n');

    const patternsBlock = masterAnalysis.insights.map(x => `- ${x.title}：${x.body}`).join('\n');
    const isSelf = readingFor !== 'friend';
    const qLine = question ? question : '未写明具体问题，求当下整体能量指引';
    const hasClarifier = items.some(it => it.isClarifier);
    const choiceBlock = (spread.id === 'choice5' && (choiceA || choiceB))
      ? `\n二选一具体选项：选项 A =「${choiceA || '选项A'}」，选项 B =「${choiceB || '选项B'}」（请务必直接对比这两条真实路径的利弊与走向，给出明确倾向判断，切勿笼统含糊）`
      : '';
    const clarifierNote = hasClarifier
      ? '\n特别注意：牌阵末尾包含「补抽细节指引牌」，请务必将其作为揭开最后一层迷雾的关键细节融入解读。'
      : '';

    if (mode === 'secret' && isSelf) {
      const structureGuide = items.length === 1
        ? `用 3 个自然紧扣的板块展开（小标题可用【】包裹，贴合本次牌面自然命名，不要生硬套模板）：先直击这张牌回应你当下最核心的心境与局面，再拆解牌面隐藏提醒，最后给 1～2 条清醒好落地的小动作（总字数约 260～340 字）。`
        : (spread.id === 'choice5'
          ? `用 4 个自然贴题的小节展开（小标题用【】包裹）：1. 此刻站在十字路口的真实心态；2. 「${choiceA || '选项A'}」与「${choiceB || '选项B'}」两条路的画面对比与隐性代价；3. 明确指出更契合你当下能量的倾向与关键转折；4. 写给自己的 1～2 句清醒落地建议（总字数约 380～480 字）。`
          : `根据本次问题和牌面自由起 3～4 个有画面感的小标题（用【】包裹，不要每次都机械套用相同的固定标题），自然串联：① 此刻心境与核心回应；② 牌与牌之间的暗线化学反应（重点点明主牌与元素流动）；③ 1～2 句直击内心的自省小问；④ 具体轻松可落地的下一步建议（总字数约 360～460 字）。`);

      const systemPrompt = `${tone.selfPersona}
此刻你正在一对一陪伴「大宝」解读她为自己抽出的这组玫瑰金韦特塔罗。
核心要求：
- 全程用自然有温度的第二人称「你」对话，绝不要自称AI，也绝不出现“来访者/问卜者/控场/话术”等第三方词汇。
- 严格禁止“端水大师式废话”（如“既要顺应内心又要理性看待”这类空话）和枯燥的词典复读；每一句话都要紧扣具体问题和具体牌面。
- ${structureGuide}${clarifierNote}`;

      const userPrompt = `占卜模式：大宝为自己占卜（风格：${tone.label}）
使用牌阵：${spread.name}（共 ${items.length} 张）
心里想问的问题：${qLine}${choiceBlock}

抽出的牌面：
${cardsBlock}

牌阵结构线索：
${patternsBlock}

请直接为她展开这份深度解读。`;

      return { systemPrompt, userPrompt };
    }

    if (mode === 'secret') {
      const who = sitterName ? sitterName : '对方';
      const systemPrompt = `${tone.friendPersona}
此刻你正在幕后私下协助塔罗主理人「大宝」为朋友解牌，文字只给大宝本人看，目的是让她一眼看穿牌阵联动与心理暗流，从容拿捏全场。
输出要求：
- 严格使用清晰美观的中文分段，不要多余客套，不要自称AI；拒绝空洞套话。如果未提供对方称呼，直接用“对方”指代，绝不要自造姓名。
- 小标题用【】包裹，分为四小节：
  1. 【一针见血 · 底层真相】：把整组牌串成一条心理与事件逻辑链，点出表象背后真正卡住${who}的核心原因（约 110 字）。
  2. 【牌间暗线 · 高阶联动】：重点点出牌与牌之间的化学反应、主牌落点或${spread.id === 'choice5' ? `「${choiceA || '选项A'}」与「${choiceB || '选项B'}」的核心分野` : '元素转折'}，教大宝先抓哪张牌讲（约 120 字）。
  3. 【高人破冰 · 2句灵魂反问】：给大宝 2 句可直接脱口而出的现场提问，问完就能让对方瞬间点头觉得“你好懂我”。
  4. 【控场与收尾建议】：给出具体的情绪收尾基调与 1 条让人豁然开朗的落地建议。${clarifierNote}`;

      const userPrompt = `解牌对象：${sitterName ? sitterName : '未填称呼（请以“对方”指代，不要自造姓名）'}（风格：${tone.label}）
占卜牌阵：${spread.name}（共 ${items.length} 张）
问卜问题：${qLine}${choiceBlock}

抽出的牌面：
${cardsBlock}

牌阵结构线索：
${patternsBlock}

请为大宝生成这份高阶幕后秘参。`;

      return { systemPrompt, userPrompt };
    }

    // mode === 'client': 专属手记
    const nameRule = sitterName
      ? `对方称呼为「${sitterName}」，可以在开头自然轻唤一声「${sitterName}」或直接用「你」对话。`
      : '未填写任何称呼，请直接以第二人称「你」自然开头展开，绝对不要编造任何名字，也不要用“亲爱的朋友/问卜者/有缘人”等生硬抬头。';

    const systemPrompt = `你是一位气质沉静、通透而温暖的资深独立塔罗主理人。现在需要你把本次牌阵融会贯通，写成一份优雅动人的【专属解牌手记】。
严格要求：
- ${nameRule}
- ${tone.clientTone}
- 绝不能出现“作为AI”、“首先/其次/总而言之”、“希望这能帮到你”等机械腔，也绝不要出现“大宝”二字。
- 不要逐条死板罗列词典解释，而是把几张牌有机串联成一个完整、有画面感的洞察。
- 字数控制在 250～340 字左右，分为 3 个自然段：
  第一段：直击当下局面与内心真实状态；
  第二段：串讲牌阵流转与关键转机（自然融入核心牌名与意象）；
  第三段：给出 1～2 句清晰、有力量、让人看完心里落地的收尾寄语。${clarifierNote}`;

    const userPrompt = `使用牌阵：${spread.name}
本次问题：${qLine}${choiceBlock}

牌面结果：
${cardsBlock}

请直接输出这份专属解牌手记正文，不要加多余前缀说明。`;

    return { systemPrompt, userPrompt };
  }

  function buildDailyTipPrompt({ card, reversed, focusNote }) {
    const info = reversed ? card.rev : card.up;
    const focus = (focusNote || '').trim();
    const systemPrompt = `你是一位温柔通透的塔罗挚友，正在早晨陪伴「大宝」解读她抽出的今日守护牌。
要求：
- 用亲切自然的第二人称「你」，绝对不要自称AI，不要使用编号列表或僵硬模板。
- 字数控制在 120～180 字，写 2 个简短自然段：第一段把今日牌面意象和她今天要面对的事轻轻勾连起来；第二段给一句具体又让人安心的小叮嘱。`;
    const userPrompt = `今日守护牌：${card.name}（${card.en}）— ${reversed ? '逆位' : '正位'}
元素与关键词：${card.element}元素 · ${info.kw.join('、')}
牌面意象：${card.imagery}
她今天最挂心的事：${focus || '没有特别指定某件事，只想收一份贴心的今日能量提醒'}

请送她一段温柔有画面感的今日小叮嘱。`;
    return { systemPrompt, userPrompt };
  }

  // ==================== 统一流式调用（OpenAI 兼容 & Gemini 原生） ====================
  function cleanGeminiUrl(baseUrl, model, stream, apiKey) {
    const clean = (baseUrl || 'https://generativelanguage.googleapis.com/v1beta').replace(/\/+$/, '');
    const path = `${clean}/models/${encodeURIComponent(model)}:${stream ? 'streamGenerateContent' : 'generateContent'}`;
    const sep = path.includes('?') ? '&' : '?';
    const query = stream ? `alt=sse&key=${encodeURIComponent(apiKey)}` : `key=${encodeURIComponent(apiKey)}`;
    return `${path}${sep}${query}`;
  }

  function normalizeOpenAIUrl(rawUrl) {
    const clean = (rawUrl || '').trim().replace(/\/+$/, '');
    if (!clean) return '';
    if (/\/chat\/completions$/i.test(clean)) return clean;
    if (/\/v\d+$/i.test(clean) || /\/compatible-mode\/v\d+$/i.test(clean)) {
      return `${clean}/chat/completions`;
    }
    return `${clean}/v1/chat/completions`;
  }

  async function callAIChatStream({ config, systemPrompt, messages, onDelta, signal }) {
    const preset = AI_PRESETS[config.provider] || AI_PRESETS.custom;
    const protocol = config.protocol || preset.protocol || 'openai';
    const isProxy = protocol === 'proxy' || config.provider === 'flower_proxy';
    const apiKey = (config.apiKey || '').trim();
    if (!isProxy && !apiKey) {
      throw new Error('还没有填写 API Key，请先点击右上角「⚙ 设置」完成配置。');
    }
    const rawBaseUrl = (config.baseUrl || preset.baseUrl || '').trim();
    const model = (config.model || preset.model || '').trim();

    if (!rawBaseUrl || !model) {
      throw new Error('接口地址或模型名称为空，请检查 AI 设置。');
    }

    let fullText = '';

    if (protocol === 'gemini') {
      const url = cleanGeminiUrl(rawBaseUrl, model, true, apiKey);
      const contents = messages.map(m => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }]
      }));
      const body = {
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents,
        generationConfig: { temperature: 0.78, maxOutputTokens: 1400 }
      };

      const resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal
      });

      if (!resp.ok) {
        const errTxt = await resp.text().catch(() => '');
        throw new Error(`Gemini 接口返回 ${resp.status}：${parseErrorSnippet(errTxt)}`);
      }

      const contentType = resp.headers.get('content-type') || '';
      if (contentType.includes('text/event-stream') && resp.body) {
        const reader = resp.body.getReader();
        const decoder = new TextDecoder('utf-8');
        let buf = '';
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buf += decoder.decode(value, { stream: true });
          const lines = buf.split('\n');
          buf = lines.pop() || '';
          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed.startsWith('data:')) continue;
            const jsonStr = trimmed.slice(5).trim();
            if (!jsonStr || jsonStr === '[DONE]') continue;
            try {
              const obj = JSON.parse(jsonStr);
              const chunk = obj?.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('') || '';
              if (chunk) {
                fullText += chunk;
                if (onDelta) onDelta(fullText);
              }
            } catch (_) {}
          }
        }
      } else {
        const data = await resp.json();
        fullText = data?.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('') || '';
        if (onDelta) onDelta(fullText);
      }

      if (!fullText.trim()) throw new Error('模型返回为空，请检查模型名称或配额。');
      return fullText;
    }

    // OpenAI-compatible protocol & built-in secure proxy (DeepSeek, SiliconFlow, Kimi, Qwen, Custom)
    const endpoint = isProxy ? rawBaseUrl : normalizeOpenAIUrl(rawBaseUrl);
    const reqHeaders = isProxy
      ? {
          'Content-Type': 'application/json',
          'X-Tarot-Client': 'flower-whisper-v4'
        }
      : {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`
        };
    const resp = await fetch(endpoint, {
      method: 'POST',
      headers: reqHeaders,
      body: JSON.stringify({
        model,
        stream: true,
        temperature: 0.78,
        messages: [
          { role: 'system', content: systemPrompt },
          ...messages
        ]
      }),
      signal
    });

    if (!resp.ok) {
      const errTxt = await resp.text().catch(() => '');
      throw new Error(`接口返回 ${resp.status}：${parseErrorSnippet(errTxt)}`);
    }

    const contentType = resp.headers.get('content-type') || '';
    if (contentType.includes('text/event-stream') && resp.body) {
      const reader = resp.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buf = '';
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const lines = buf.split('\n');
        buf = lines.pop() || '';
        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed.startsWith('data:')) continue;
          const jsonStr = trimmed.slice(5).trim();
          if (!jsonStr || jsonStr === '[DONE]') continue;
          try {
            const obj = JSON.parse(jsonStr);
            const delta = obj?.choices?.[0]?.delta?.content || '';
            if (delta) {
              fullText += delta;
              if (onDelta) onDelta(fullText);
            }
          } catch (_) {}
        }
      }
    } else {
      const data = await resp.json();
      fullText = data?.choices?.[0]?.message?.content || '';
      if (onDelta) onDelta(fullText);
    }

    if (!fullText.trim()) throw new Error('模型返回为空，请检查 Key 或模型名称。');
    return fullText;
  }

  async function callAIStream({ config, systemPrompt, userPrompt, onDelta, signal }) {
    return callAIChatStream({
      config,
      systemPrompt,
      messages: [{ role: 'user', content: userPrompt }],
      onDelta,
      signal
    });
  }

  async function testAIConnection(config) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 16000);
    try {
      return await callAIStream({
        config,
        systemPrompt: '你是塔罗助手。请用不超过15个字简短回复“连接成功，灵性引擎已就绪”。',
        userPrompt: '测试连接',
        signal: ctrl.signal
      });
    } catch (err) {
      if (err.name === 'AbortError') {
        throw new Error('连接超时（16秒），请检查网络或代理地址是否可达');
      }
      if (err instanceof TypeError && /fetch|network/i.test(err.message)) {
        throw new Error('网络请求受阻（可能是网络不通或目标接口未开启浏览器跨域 CORS，建议更换支持跨域的厂商或填反代）');
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  function parseErrorSnippet(raw) {
    try {
      const j = JSON.parse(raw);
      return j?.error?.message || j?.message || raw.slice(0, 140);
    } catch (_) {
      return raw ? raw.slice(0, 140) : '请检查 API Key、网络或跨域代理设置';
    }
  }

  // ==================== 问题意图智能识别 & 紧扣问题的离线串讲 ====================
  function detectQuestionTopic(question, spreadId) {
    const q = (question || '').trim();
    if (spreadId === 'love4') return 'love';
    if (spreadId === 'career4') return 'career';
    if (spreadId === 'choice5') return 'choice';

    const loveRe = /感情|爱情|恋爱|喜欢|暧昧|复合|分手|前任|对象|伴侣|老公|老婆|男友|女友|桃花|脱单|表白|结婚|婚姻|吵架|冷战|他想|她想|TA|异性|缘分|心动|婚姻/i;
    const careerRe = /工作|事业|职业|跳槽|辞职|面试|升职|加薪|老板|同事|项目|创业|赚钱|财运|发财|理财|投资|收入|学业|考试|考研|考公|论文|成绩|offer|副业|客户|合作|业绩/i;
    const choiceRe = /选择|二选一|要不要|还是|选哪|决定|纠结|放弃|继续|值不值得|该不该/i;

    if (loveRe.test(q)) return 'love';
    if (careerRe.test(q)) return 'career';
    if (choiceRe.test(q)) return 'choice';
    return 'general';
  }

  function getRecommendedSpreadId(question) {
    const q = (question || '').trim();
    if (q.length < 3) return null;
    const topic = detectQuestionTopic(q, '');
    if (topic === 'love') return { id: 'love4', label: '恋人镜像 · 4张' };
    if (topic === 'career') return { id: 'career4', label: '事业财富推进 · 4张' };
    if (topic === 'choice') return { id: 'choice5', label: '二选一决策 · 5张' };
    return null;
  }

  function buildQuestionFocusedSynthesis({ items, spread, question, topic, readingFor = 'self', sitterName = '', choiceA = '', choiceB = '' }) {
    const topicNames = {
      love: '感情与关系',
      career: '事业学业与财运',
      choice: '抉择与路径对比',
      general: '当下整体能量'
    };
    const isSelf = readingFor !== 'friend';
    const who = isSelf ? '你' : (sitterName || '对方');
    const q = (question || '').trim();

    const elemCount = { '火': 0, '水': 0, '风': 0, '土': 0 };
    let majorCount = 0;
    let revCount = 0;
    items.forEach(({ card, reversed }) => {
      if (elemCount[card.element] !== undefined) elemCount[card.element]++;
      if (card.arcana === 'major') majorCount++;
      if (reversed) revCount++;
    });

    // 紧扣问题把每张牌的对应切面串成一句流畅回应
    const cardChain = items.map((it, idx) => {
      const { card, reversed } = it;
      const posTitle = it.posTitle || spread.positions[idx]?.title || `第${idx + 1}位`;
      const info = reversed ? card.rev : card.up;
      return `「${posTitle}」落在【${card.name}·${reversed ? '逆位' : '正位'}】（${info.kw.slice(0, 2).join('、')}）`;
    }).join('，继而');

    const last = items[items.length - 1];
    const lastInfo = last.reversed ? last.card.rev : last.card.up;
    const lastFocus = topic === 'love'
      ? lastInfo.love
      : (topic === 'career' ? lastInfo.career : lastInfo.advice);

    let lead = '';
    if (q) {
      lead = `针对「${q}」这一问（聚焦${topicNames[topic]}），牌阵给出的脉络很清晰：${cardChain}。`;
    } else {
      lead = `本次「${spread.name}」聚焦${topicNames[topic]}：${cardChain}。`;
    }

    let tail = '';
    if (items.length === 1) {
      tail = `这张牌直接回应${who}的核心要点：${lastFocus}`;
    } else if (topic === 'choice' && items.length >= 5) {
      const aRes = items[2].reversed ? items[2].card.rev : items[2].card.up;
      const bRes = items[4].reversed ? items[4].card.rev : items[4].card.up;
      const labelA = choiceA ? `「${choiceA}」` : '选择 A';
      const labelB = choiceB ? `「${choiceB}」` : '选择 B';
      tail = `两条路对比来看：${labelA} 走向【${items[2].card.name}】（${aRes.kw[0]}），${labelB} 走向【${items[4].card.name}】（${bRes.kw[0]}）——结合第一张初心牌【${items[0].card.name}】，答案其实已经浮出水面。`;
    } else {
      tail = `整体落脚在最后一张【${last.card.name}】所指的方向：${lastFocus}`;
    }

    return {
      topic,
      topicLabel: topicNames[topic],
      elemCount,
      majorCount,
      revCount,
      text: `${lead}${tail}`
    };
  }

  // 暴露给全局
  window.MasterTarotEngine = {
    AI_PRESETS,
    AI_TONE_SPECS,
    analyzeMasterPatterns,
    buildReadingPrompt,
    buildDailyTipPrompt,
    detectQuestionTopic,
    getRecommendedSpreadId,
    buildQuestionFocusedSynthesis,
    callAIStream,
    callAIChatStream,
    testAIConnection
  };
})();
