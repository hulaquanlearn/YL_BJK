'use strict';

const { normalizeAgvTerms } = require('./agv-terms');
const { isGreeting } = require('./ai-topic-guard');
const { WORKSHOPS } = require('./workshop-scope');

const MODES = ['auto', 'inventory', 'knowledge', 'maintenance'];
const INVENTORY = /库存(?!显示|传感|控制)|库位|货位|货架|货区|补货|缺货|现货|在哪(?:里|儿)?存放|还有货|(?:备件|配件|物料)(?:$|有|在哪|放在|编码|编号|种类|总数|数量|多少|清单|列表)/;
const KNOWLEDGE = /^(?:知识库|设备资料|工程资料|说明书|图纸|什么是)|有图(?:吗|呢)?$|什么型号|什么规格|是什么|有哪些型号/;
const ALARM_CODE = /(?:报警|报错|报|故障(?:代码)?|错误(?:代码)?|代码)\s*[:：#]?\s*([A-Z][A-Z0-9._/-]*\d[A-Z0-9._/-]*|\d{2,8})(?=$|[^A-Za-z\d._/-])/i;
const MAINTENANCE = /故障|报警|报错|维修|检修|保养|点检|异响|噪音|发热|过热|漏油|漏气|振动|抖动|跑偏|跳闸|堵料|堵塞|卡料|不转|不工作|不动作|不走|没反应|无法|不开机|不能|打不开|开不[了起来]|不启动|不出料|时好时坏|如何修|怎么修|怎么检查|怎么处理|怎么办|怎么排查/;
const PROMPT_PREFIX = /^(?:(?:你好|您好|请问一下|麻烦帮我|能帮我|帮我|想了解一下|想了解|我想|请问|请|查询|查找|查一下|搜一下|查看|了解一下|找一下|查|找|看一下|看看|关于|请教|能否提供|给我介绍一下|介绍一下|然后|我们?这里的|我们?这边的)[，, ]*|那[，, ]+)+/;
const REQUEST_PREFIX = /^(?:有没有|有无|有哪些|是否有|哪里有|有关|关于|相关的|有关的|我想知道|给我|提供|介绍|说明)+\s*/;
const SUBJECT_SUFFIX = /(?:的?(?:相关)?(?:设备资料|工程资料|故障资料|资料|(?:使用|维修)?说明书|(?:技术|维修|使用|操作)?手册|操作规程|使用方法|结构图|工作原理|原理|结构|电路图|电气图|接线图|原理图|图纸|参数|型号|规格)(?:在(?:哪(?:里|儿)?|什么地方)|有哪些|是什么|有什么|有吗|呢|是啥|吗)?|的?(?:是什么|是干什么的|是什么东西|怎么样|是什么型号|有哪些型号|是什么规格)|还?(?:有些|有没有|有哪些|有什么|有无|有)(?:相关)?(?:设备资料|工程资料|资料|图纸|(?:电路|电气|接线|原理|结构)?图|(?:使用|维修)?说明书|(?:技术|维修|使用|操作)?手册|故障案例)(?:吗|呢)?)$/;
const SYMPTOM_START = /(?:出现(?:了)?|发生(?:了)?|遇到(?:了)?|会不会|经常|一直|突然|(?:一(?:开机|打开|开|启动|运行|通电)就)|运行时|启动时|停机时|使用时|开机时|工作时|(?:下一步|接下来)?(?:应该|该|要)?(?:怎么|如何|怎样)|为什么|故障|报警|报错|维修|检修|保养|点检|异响|噪音|发热|过热|漏油|漏气|振动|抖动|跑偏|跳闸|堵料|堵塞|卡料|不转|不工作|不动作|不走|没反应|无法|不开机|不能|打不开|开不[了起来]|不启动|不出料|时好时坏)/;
const DEVICE_TAIL = /^(?:(?:检测|测量|监测|控制|保护|记录|传感|处理|显示|收集)?(?:系统|装置|模块|开关|仪|器|机|车|阀|轮|辊|泵|管|棒|筛|台|板|头|计))/;
const STOCK_REQUEST = /(?:库存不足|低库存|需要补货|补货清单|查库存|有多少库存|还有多少(?:库存|备件|配件)?|余多少|剩多少|总库存量?|库存总量|库存量?|有多少(?:个|件|套)?|还有货吗|有没有货|有货吗|哪里有|哪儿有|现货|缺货|货位|库位|放在哪里|放在哪|在哪(?:里|儿)?|在什么地方|存放位置|存放|位置|价格|在库)/g;
const STOCK_COUNT = /(?:(?:库存量?\s*)?(?:现在|目前|当前)?(?:还?有|还?剩|余)(?:几[个件套台只根条米支包盒瓶]|多少[个件套台只根条米支包盒瓶]?)(?:库存|备件|配件)?|(?:库存量?|数量)(?:有)?多少)/;
const STOCK_LOCATION = /(?:具体|准确)?(?:存放|放)?(?:在哪(?:个|一处)?(?:库位|货位|货架|货区)|在(?:哪(?:里|儿)?|什么地方)|(?:库位|货位|位置)(?:在)?哪(?:里|儿)?)/;
const STOCK_FOLLOW_UP = new RegExp(`^(?:${STOCK_COUNT.source}|${STOCK_LOCATION.source}|还?有货|有没有货)(?:呢|吗)?$`);
const KNOWLEDGE_FOLLOW_UP = /^(?:(?:还?(?:有(?:没有|哪些|什么|无)?|能(?:查到|找到)(?:哪些|什么)?))?(?:相关)?(?:图纸|(?:接线|电路|电气|结构|原理)?图|(?:使用|维修)?说明书|(?:维修|使用|技术|操作)?手册|操作规程|(?:设备|工程)?资料|故障案例)(?:吗|呢|在哪(?:里|儿)?)?|是?什么型号|型号(?:是什么|是啥|呢)?|什么原理|工作原理|有哪些型号)$/;
const MAINTENANCE_ACTION = /(?:应该|该|要)?(?:怎么|如何|怎样)(?:修|保养|维护|检查|排查|处理|解决|点检)/;
const MAINTENANCE_FOLLOW_UP = new RegExp(`^(?:下一步(?:怎么做|呢)|(?:下一步)?${MAINTENANCE_ACTION.source}|(?:(?:检查|排查|维修|处理|试|重启)(?:过)?(?:之后|以后|后|了)?[，, ]*)?(?:还是|仍然|依然)(?:不行|故障|没解决|没好)|没解决|怎么办|为什么)(?:呢|吗)?$`);
const FOLLOW_UP_PREFIX = /^(?:(?:那|然后|接下来|请问)(?:[，,、\s]*))+/;
const FOLLOW_UP_REFERENCE = /^(?:这个(?:备件|设备|型号|物料)?|它|这台(?:设备|机器)?|刚才(?:的(?:备件|设备|型号|物料))?)(?:的)?[，,、\s]*/;
const SYMPTOM_GROUPS = [
  ['无法上电', '不能上电', '上不了电', '不开机', '无法开机', '开不了机', '打不开机', '无法启动', '不能启动', '不启动', '启动失败'],
  ['异响', '噪音', '异常响声', '咔咔响', '嘎嘎响'],
  ['过热', '发热', '温度高', '温升'],
  ['堵料', '堵塞', '卡料', '堵住'],
  ['抖动', '振动', '震动'],
  ['跑偏', '走偏'],
  ['跳闸', '断路器动作'],
  ['不转', '停止转动', '不运转'],
  ['没反应', '不动作', '不工作'],
  ['漏油', '渗油'],
  ['漏气', '泄漏气体']
];
const REFERENCED_SYMPTOM = new RegExp(`^(?:(?:现在|刚才|又|也|仍然|一直|突然|运行时|开机时|启动时)\\s*)*(?:(?:开始|出现(?:了)?|发生(?:了)?|遇到(?:了)?|有)\\s*)?(?:${SYMPTOM_GROUPS.flat().join('|')}|${ALARM_CODE.source})(?:了)?(?:[，, ]*(?:怎么办|${MAINTENANCE_ACTION.source}))?(?:呢|吗)?$`, 'i');
const STOP_SUBJECT = /^(?:这|那|它|有|是|的|在|这个|那个|这台|那台|设备|机械|机器|这个设备|那台设备|工作站|备件|配件|库存|物料|文档|资料库|知识库|资料|故障|维护|检修|没有|如何|怎么|为什么|怎么办|异常|故障原因|原因|什么|东西|多少|名称|编码|型号|数量|的?情况|设备信息|维修知识)$/;
const HARD_OFF_TOPIC = /^(?:今天(?:的)?|明天(?:的)?)?(?:天气|股票|股市|基金|彩票|旅游|酒店|电影|做饭|菜谱|讲(?:个|一个)?笑话)/;
const MATERIAL_CODE = /^[0-9]{7,20}$/;
const MODEL_CODE = /^(?:[0-9]{5,20}|(?=[A-Za-z\d._/+:-]*[A-Za-z])(?=[A-Za-z\d._/+:-]*\d)[A-Za-z\d][A-Za-z\d._/+:-]{1,78})$/;
const workshopNames = WORKSHOPS.map(workshop => workshop.name).join('|');
const workshopPhrase = new RegExp(`(?:在|到|从)?(?:${workshopNames})(?:[ 、，,]*(?:和|与|或|以及)?[ 、，,]*(?:${workshopNames}))*的?`,'g');

function normalizeQuestion(value) {
  return typeof value === 'string'
    ? normalizeAgvTerms(value.normalize('NFKC')).replace(/\s+/g, ' ').trim()
    : '';
}

function questionWithoutWorkshops(value) {
  return normalizeQuestion(value).replace(workshopPhrase,'').trim();
}

function trimQuestion(value) {
  return value.replace(/^[\s，,.。！？!?：:；;、]+|[\s，,.。！？!?：:；;、]+$/g, '');
}

function parseFollowUp(text) {
  const content = text.replace(FOLLOW_UP_PREFIX, '');
  const reference = FOLLOW_UP_REFERENCE.exec(content)?.[0] || '';
  const request = content.slice(reference.length);
  if (STOCK_FOLLOW_UP.test(request)) return { kind:'inventory', request, stockFocus:STOCK_LOCATION.test(request)?'location':'quantity' };
  if (KNOWLEDGE_FOLLOW_UP.test(request)) return { kind:'knowledge', request };
  if (MAINTENANCE_FOLLOW_UP.test(request) || reference && REFERENCED_SYMPTOM.test(request)) return { kind:'maintenance', request };
}

function followUpKind(question) {
  return parseFollowUp(trimQuestion(normalizeQuestion(question)))?.kind || '';
}

function plainSubject(value) {
  let result = trimQuestion(value)
    .replace(/^(?:[请帮想]?(?:查询|查找)|看看|有关|相关)+/, '')
    .replace(/^(?:["“「『]|关于(?:的)?)|(?:["”」』]|的相关|的|呢|吗)$/g, '');
  result = trimQuestion(result);
  if (!/[\p{L}\p{N}]/u.test(result) || STOP_SUBJECT.test(result) || result.length > 100) return '';
  return result;
}

function symptomStart(text) {
  const words = [...text.matchAll(new RegExp(SYMPTOM_START.source,'g'))];
  const found = words.find(match => !DEVICE_TAIL.test(text.slice(match.index + match[0].length)));
  return found?.index ?? -1;
}

function parseInquiry(question, mode = 'auto', context = {}) {
  const text = trimQuestion(normalizeQuestion(question));
  if (isGreeting(text) || /^(?:hello|hi)$/i.test(text)) return { kind: 'message', reason: 'greeting' };
  if (HARD_OFF_TOPIC.test(text)) return { kind: 'message', reason: 'off-topic' };

  const follow = parseFollowUp(text);
  if (follow) {
    const kind = mode === 'auto' ? follow.kind : mode;
    const sameSubject = context && plainSubject(normalizeQuestion(context.subject));
    const continueSymptom = kind === 'maintenance' && follow.kind === 'maintenance' &&
      context?.kind === 'maintenance' && !identifyTopic(follow.request).length;
    return {
      kind,
      subject: sameSubject || '',
      topic: continueSymptom ? trimQuestion(normalizeQuestion(context.topic)).slice(0, 120) : follow.request,
      followUp: true,
      ...(kind === 'inventory' && follow.stockFocus ? {stockFocus:follow.stockFocus} : {})
    };
  }

  const clean = trimQuestion(text.replace(PROMPT_PREFIX, '').replace(REQUEST_PREFIX, ''));
  // Explicit stock terms outrank generic device words. A standalone numeric material
  // code is a stock query, while unit/model identifiers remain intact for clarification.
  const numericStock = MATERIAL_CODE.test(stockSubject(clean)) || /^(?:物料|备件)?(?:编码|编号)\s*[:：]?\s*\d{7,20}$/.test(clean);
  const alarmAt = clean.search(ALARM_CODE);
  const symptomAt = symptomStart(clean);
  const inferred = INVENTORY.test(text) || numericStock ? 'inventory'
    : KNOWLEDGE.test(clean) || SUBJECT_SUFFIX.test(clean) ? 'knowledge'
      : alarmAt >= 0 || (MAINTENANCE.test(clean) || MAINTENANCE_ACTION.test(clean)) && symptomAt >= 0 ? 'maintenance' : 'clarify';
  const kind = mode === 'auto' ? inferred : mode;

  if (kind === 'inventory') return { kind, subject: stockSubject(clean) };
  const knowledge = trimQuestion(clean.replace(/^(?:设备资料|工程资料|资料|说明书|图纸)[:：\s]+|^(?:知识库(?:里|中)?|什么是)/, '')
    .replace(REQUEST_PREFIX,''));
  let subject = plainSubject(knowledge.replace(SUBJECT_SUFFIX, ''));
  let topic = '';
  if (kind === 'maintenance') {
    const markers = [symptomStart(knowledge), knowledge.search(ALARM_CODE)].filter(index => index >= 0);
    const start = markers.length ? Math.min(...markers) : -1;
    if (start >= 0) {
      subject = plainSubject(knowledge.slice(0, start));
      topic = trimQuestion(knowledge.slice(start)).slice(0, 120);
    }
  } else if (subject && subject !== knowledge) {
    topic = trimQuestion(knowledge.slice(subject.length)).slice(0, 120);
  }
  const alternateSubject = topic && /^那[\p{L}\p{N}]{2,}/u.test(subject) ? plainSubject(subject.slice(1)) : '';
  return { kind, subject, topic, ...(alternateSubject ? {alternateSubject} : {}) };
}

function stockSubject(value) {
  return plainSubject(trimQuestion(value
    .replace(PROMPT_PREFIX, '')
    .replace(/^(?:有没有|有无|物料编码|备件编码|物料编号|备件编号)\s*[:：]?\s*/, '')
    .replace(STOCK_COUNT, ' ')
    .replace(STOCK_LOCATION, ' ')
    .replace(STOCK_REQUEST, ' ')
    .replace(/(?:备件|物料)库(?:内|里|中)?|(?:系统|仓库)(?:内|里|中)/g, ' ')
    .replace(/(?:中的|里的|的)?(?:相关)?(?:备件|配件|物料)(?:有哪些|有什么|有多少|清单|列表)?/g, ' ')
    .replace(/(?:有没有|有无|有哪些|有什么|有啥|有什么|要查|查找|放在|还有|现在|当前|实时)/g, ' ')
    .replace(/\s+/g, ' ').replace(/^的\s*|\s*的$/g, '').trim()));
}

function identifyTopic(value) {
  const text = normalizeQuestion(value);
  const diagram = /电路图|电气图|接线图|原理图|结构图|图纸|有图|无图|(?:^|的)图(?:$|吗|呢)/.exec(text)?.[0];
  if (diagram) return ['电路图','电气图','接线图','原理图','结构图'].includes(diagram) ? [diagram]
    : ['电路图','电气图','原理图','接线图','结构图','图纸'];
  const guide = /使用手册|使用说明书|维修手册|维修说明书|技术手册|说明书|操作手册|操作规程|手册/.exec(text)?.[0];
  if (guide) return ['手册','说明书'].includes(guide) ? ['手册','说明书'] : [guide];

  // Only whole, recognizable symptoms are evidence qualifiers. A generic word
  // such as “故障” or “怎么修” cannot match an unrelated equipment case.
  const alarm = ALARM_CODE.exec(text)?.[1];
  if (alarm) return [alarm];
  if (/型号|规格/.test(text)) return ['型号'];
  const groups = [
    ...SYMPTOM_GROUPS,
    ['保养', '维护', '润滑'],
    ['点检', '巡检'],
    ['工作原理', '原理'],
    ['结构', '构造']
  ];
  return groups.find(terms => terms.some(term => text.includes(term))) || [];
}

module.exports = { MODES, normalizeQuestion, questionWithoutWorkshops, parseInquiry, stockSubject, followUpKind, identifyTopic, MATERIAL_CODE, MODEL_CODE };
