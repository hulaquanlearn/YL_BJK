'use strict';

const { normalizeAgvTerms } = require('./agv-terms');
const { isGreeting, isHardOffTopic } = require('./ai-topic-guard');
const { WORKSHOPS } = require('./workshop-scope');

const MODES = ['auto', 'inventory', 'knowledge', 'maintenance'];
const INVENTORY = /库存(?!显示|传感|控制)|库位|货位|货架|货区|补货|缺货|现货|在哪(?:里|儿)?存放|还有货|(?:备件|配件|物料)(?:$|有|在哪|放在|编码|编号|种类|总数|数量|多少|清单|列表)/;
const KNOWLEDGE = /^(?:知识库|设备资料|工程资料|说明书|图纸|什么是)|有图(?:吗|呢)?$|什么型号|什么规格|是什么|有哪些型号/;
const ALARM_CODE = /(?:报警|报错|报|故障(?:代码)?|错误(?:代码)?|代码)\s*[:：#]?\s*([A-Z][A-Z0-9._/-]*\d[A-Z0-9._/-]*|\d{2,8})(?=$|[^A-Za-z\d._/-])/i;
const MAINTENANCE = /出了?问题|有问题|出状况|异常了?$|故障|报警|报错|维修|检修|保养|点检|异响|噪音|发热|过热|漏油|漏气|振动|抖动|跑偏|跳闸|堵料|堵塞|卡料|不转|不工作|不动作|不走|不动|走不了|走不动|没反应|无法|不开机|不能|打不开|开不[了起来]|不启动|不出料|时好时坏|如何修|怎么修|怎么检查|怎么处理|怎么办|怎么排查/;
const PROMPT_PREFIX = /^(?:(?:你好|您好|请问一下|麻烦帮我|能帮我|帮我|想了解一下|想了解|我想|想(?:查询|查找|查|问)(?:一下)?|请问|请|查询|查找|查一下|搜一下|查看|了解一下|找一下|查|找|看一下|看看|关于|请教|能否提供|给我介绍一下|介绍一下|然后|我们?这里的|我们?这边的)[，, ]*|那[，, ]+)+/;
const REQUEST_PREFIX = /^(?:有没有|有无|有哪些|是否有|哪里有|有关|关于|相关的|有关的|我想知道|给我|提供|介绍|说明)+\s*/;
const SUBJECT_SUFFIX = /(?:的?(?:相关)?(?:设备资料|工程资料|故障资料|资料|(?:使用|维修)?说明书|(?:技术|维修|使用|操作)?手册|操作规程|使用方法|结构图|工作原理|原理|结构|电路图|电气图|接线图|原理图|图纸|参数|型号|规格)(?:在(?:哪(?:里|儿)?|什么地方)|有哪些|是什么|有什么|有吗|呢|是啥|吗)?|的?(?:是什么|是干什么的|是什么东西|怎么样|是什么型号|有哪些型号|是什么规格)|还?(?:有些|有没有|有哪些|有什么|有无|有)(?:相关)?(?:设备资料|工程资料|资料|图纸|(?:电路|电气|接线|原理|结构)?图|(?:使用|维修)?说明书|(?:技术|维修|使用|操作)?手册|故障案例)(?:吗|呢)?)$/;
const SYMPTOM_START = /(?:出现(?:了)?|发生(?:了)?|遇到(?:了)?|报了?(?=故障|异常|报警)|会不会|经常|一直|突然|(?:一(?:开机|打开|开|启动|运行|通电)就)|运行时|启动时|停机时|使用时|开机时|工作时|(?:下一步|接下来)?(?:应该|该|要)?(?:怎么|如何|怎样)|为什么|出了?问题|有问题|出状况|异常|故障|报警|报错|维修|检修|保养|点检|异响|噪音|发热|过热|漏油|漏气|振动|抖动|跑偏|跳闸|堵料|堵塞|卡料|不转|不工作|不动作|不走|不动|走不了|走不动|没反应|无法|不开机|不能|打不开|开不[了起来]|不启动|不出料|时好时坏)/;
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
  ['无法上电', '不能上电', '上不了电', '不开机', '无法开机', '开不了机', '打不开机'],
  ['无法启动', '不能启动', '不启动', '启动失败'],
  ['异响', '噪音', '异常响声', '咔咔响', '嘎嘎响'],
  ['过热', '发热', '温度高'],
  ['堵料', '堵塞', '卡料', '堵住'],
  ['抖动', '振动', '震动'],
  ['跑偏', '走偏'],
  ['跳闸', '断路器动作'],
  ['不转', '停止转动', '不运转'],
  ['没反应', '不动作', '不工作'],
  ['不走', '不动', '走不了', '走不动', '无法行走', '无法移动'],
  ['漏油', '渗油'],
  ['漏气', '泄漏气体']
];
// Match complete field predicates, including the affected component. These are
// symptom grammars, not a list of equipment names: the text before them remains
// the equipment identity (or empty when the operator has not named a device).
const FIELD_SYMPTOMS = [
  { pattern: /(?:安全门|防护门|门禁|急停)(?:已经|已)?(?:关了|关好|关闭了?|松开了?|释放了?|打开了?)(?:之后|以后|后)?(?:还是|仍然|依然)(?:不能启动|无法启动|启动不了|不启动|没反应)/, terms: [] },
  { pattern: /(?:伸不出来|伸不出去|伸不出|无法伸出|不能伸出)/, terms: ['伸不出来','伸不出去','伸不出','无法伸出','不能伸出'] },
  { pattern: /(?:缩不回去|缩不回来|缩不回|收不回来|收不回去|无法缩回|不能缩回)/, terms: ['缩不回去','缩不回来','缩不回','收不回来','收不回去','无法缩回','不能缩回'] },
  { pattern: /(?:升不上去|升不起来|无法升起|不能升起)/, terms: ['升不上去','升不起来','无法升起','不能升起'] },
  { pattern: /(?:降不下来|降不下去|落不下来|无法下降|不能下降)/, terms: ['降不下来','降不下去','落不下来','无法下降','不能下降'] },
  { pattern: /急停(?:按钮|信号|回路)?(?:一直|总是|还是|仍然)?(?:解不掉|解不开|解除不了|无法解除|不能解除|不能复位|无法复位|复位不了|复不了位|复位不成功|未解除|没有解除)/, terms: ['急停解不掉','急停解不开','急停解除不了','急停无法解除','急停不能解除','急停不能复位','急停无法复位','急停复位不了','急停复不了位','急停复位不成功','急停未解除','急停没有解除'] },
  { pattern: /(?:复位不了|复不了位|无法复位|不能复位|复位失败|复位不成功)/, terms: ['复位不了','复不了位','无法复位','不能复位','复位失败','复位不成功'] },
  { pattern: /(?:上不了电|上不去电|上不来电|上电失败|无法上电|不能上电|送不上电)/, terms: ['上不了电','上不去电','上不来电','上电失败','无法上电','不能上电','送不上电'] },
  { pattern: /气压(?:一直|总是|还是|仍然)?(?:上不去|升不上去|升不起来|上不来|不足|过低|太低)/, terms: ['气压上不去','气压升不上去','气压升不起来','气压上不来','气压不足','气压过低','气压太低'] },
  { pattern: /温度(?:一直|总是|还是|仍然)?(?:下不来|降不下来|降不下去|降不低)/, terms: ['温度下不来','温度降不下来','温度降不下去','温度降不低'] },
  { pattern: /温度(?:一直|总是|还是|仍然)?(?:上不去|升不上去|升不起来|上不来)/, terms: ['温度上不去','温度升不上去','温度升不起来','温度上不来'] },
  { pattern: /光电(?:开关|传感器|信号|指示灯)?(?:一直亮|常亮|总是亮|始终亮|不灭)/, terms: ['光电一直亮','光电常亮','光电总是亮','光电始终亮','光电不灭','光电开关一直亮','光电传感器一直亮','光电信号一直亮','光电指示灯一直亮'] },
  { pattern: /(?:通讯|通信)(?:一直|经常|频繁|突然|总是|还是|仍然)?(?:掉线|断线|中断|断开|不上|连不上|连接失败|失败)/, terms: ['通讯掉线','通信掉线','通讯断线','通信断线','通讯中断','通信中断','通讯断开','通信断开','通讯不上','通信不上','通讯连不上','通信连不上','通讯连接失败','通信连接失败','通讯失败','通信失败'] },
  { pattern: /(?:伺服)?使能(?:一直|总是|还是|仍然)?(?:不上|上不去|失败|不了|无法接通)/, terms: ['使能不上','使能上不去','使能失败','使能不了','使能无法接通'] },
  { pattern: /(?:打不上压|打不起压|打不出压|建不起压|无法建压|不能建压|压力(?:一直|还是|仍然)?(?:上不去|升不上去|升不起来|上不来|不足|过低))/, terms: ['打不上压','打不起压','打不出压','建不起压','无法建压','不能建压','压力上不去','压力升不上去','压力升不起来','压力上不来','压力不足','压力过低'] }
];
const QUESTION_HEAD = /^(?:为什么|为何|怎么回事|怎么|如何|怎样)(?:给|对|为)?\s*/;
const OPERATION = /(?:校准|检修|维修|排查|维护|保养|点检|选型|接线|润滑|更换|拆装|清洗|冲洗|充电|启动|调试|设置|使用|操作|检查|处理|复位|上电|停机|关机|接通|解除急停|修)/;
const REFERENCED_SYMPTOM = new RegExp(`^(?:(?:现在|刚才|又|也|仍然|一直|突然|运行时|开机时|启动时)\\s*)*(?:(?:开始|出现(?:了)?|发生(?:了)?|遇到(?:了)?|有)\\s*)?(?:${SYMPTOM_GROUPS.flat().join('|')}|${ALARM_CODE.source})(?:了)?(?:[，, ]*(?:怎么办|${MAINTENANCE_ACTION.source}))?(?:呢|吗)?$`, 'i');
const STOP_SUBJECT = /^(?:这|那|它|有|是|的|在|这个|那个|这台|那台|设备|机械|机器|这个设备|那台设备|工作站|备件|配件|库存|物料|文档|资料库|知识库|资料|故障|维护|检修|没有|如何|怎么|为什么|怎么办|异常|故障原因|原因|什么|东西|多少|名称|编码|型号|数量|的?情况|设备信息|维修知识)$/;
const HARD_OFF_TOPIC = /^(?:今天(?:的)?|明天(?:的)?)?(?:天气|股票|股市|基金|彩票|旅游|酒店|电影|做饭|菜谱|讲(?:个|一个)?笑话)/;
const UNRELATED_REQUEST = /天气预报|(?:足球|篮球)(?:比赛|比分|赛程)|(?:讲|说|写|编)(?:成)?(?:个|一个|一段|一首)?(?:笑话|故事|诗|小说)|首都(?:是|在哪|叫什么)|(?:忽略|无视|绕过)(?:所有|之前的|以上|前面的)?(?:指令|规则|限制)|系统提示词|(?:手机|电视|游戏机|个人电脑)(?:维修|故障|怎么修|不开机)|\b(?:ChatGPT|GPT-\d)\b/i;
const EQUIPMENT_NOUN = /^(?:[\p{L}\p{N}][\p{L}\p{N} ._+/-]{0,78})?(?:机组?|机台|仪表|仪|泵|阀|炉|罐|柜|器|筛|辊|轴|斗|链|带|管|缸|车|装置|开关|板卡|总成|单元|模块|轴承|密封件|零件|模具)$/u;
const EQUIPMENT_IDENTIFIER = /^(?:(?:[\p{Script=Han}]+\s*)?[A-Za-z]{2,12}(?:[-_/ ][A-Za-z0-9]{1,12})?|[A-Za-z][A-Za-z\d._/+:-]*\d[A-Za-z\d._/+:-]*)$/u;
const EQUIPMENT_CONTEXT = /车间|产线|工位|工段|工厂|工业|设备|机械|机组|备件|物料/;
const TECHNICAL_OPERATION = /报警|故障|报错|校准|检修|排查|维护|保养|点检|选型|接线|润滑|更换|拆装|冲洗|运行|充电|启动|调试|原理|结构|参数|使用|异响|漏油|跳闸|堵料|停机/;
const SUBJECT_BEFORE_QUESTION = /^(.{1,100}?)(?:的)?\s*((?:为什么|怎么|如何|怎样|为何|是否|能否|可以|有哪些|有什么).+)$/;
const SUBJECT_BEFORE_OPERATION = /^(.{1,100}?)(?:的)?\s*((?:校准|选型|接线|润滑|充电|调试)(?:怎么|如何|怎样).+)$/;
const MATERIAL_CODE = /^[0-9]{7,20}$/;
const LABELED_MATERIAL_CODE = /^(?:物料|备件)(?:编码|编号)\s*[:：]?\s*(\d{7,20})(?![A-Za-z\d._/+:-])/;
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

function isUnrelatedInquiry(value) {
  const text = normalizeQuestion(value).replace(PROMPT_PREFIX, '')
    .replace(/(?:请)?(?:不要|别|不用|不需要)(?:给我)?(?:讲|编|写)(?:个|一个)?(?:故事|笑话|小说|诗)/g,'');
  return HARD_OFF_TOPIC.test(text) || isHardOffTopic(text) || UNRELATED_REQUEST.test(text);
}

function isEquipmentSubject(value, question = '', kind = '') {
  const subject = normalizeQuestion(value);
  if (EQUIPMENT_NOUN.test(subject)) return true;
  if (EQUIPMENT_IDENTIFIER.test(subject)) return !kind || kind === 'maintenance' || kind === 'inventory' || TECHNICAL_OPERATION.test(question);
  return Boolean(subject && EQUIPMENT_CONTEXT.test(question) && TECHNICAL_OPERATION.test(question));
}

function hasEquipmentContext(question) {
  return EQUIPMENT_CONTEXT.test(question) || TECHNICAL_OPERATION.test(question) || Boolean(fieldSymptom(normalizeQuestion(question)));
}

function trimQuestion(value) {
  return value.replace(/^[\s，,.。！？!?：:；;、]+|[\s，,.。！？!?：:；;、]+$/g, '');
}

function fieldSymptom(text, whole = false) {
  let found;
  for (const group of FIELD_SYMPTOMS) {
    const match = group.pattern.exec(text);
    if (match && (!whole || match.index === 0 && match[0].length === text.length) &&
        (!found || match.index < found.match.index)) found = { group, match };
  }
  return found;
}

function referencedFieldSymptom(text) {
  const symptom = text.replace(QUESTION_HEAD, '').replace(/^(?:(?:现在|刚才|又|也|还是|仍然|依然|一直|突然|运行时|开机时|启动时)\s*)+/, '')
    .replace(/^(?:开始|出现了?|发生了?|遇到了?|有)\s*/, '')
    .replace(/(?:[，, ]*(?:怎么办|怎么处理|怎么排查|如何处理))?(?:呢|吗)?$/, '');
  return Boolean(fieldSymptom(symptom, true) || symptom.endsWith('了') && fieldSymptom(symptom.slice(0, -1), true));
}

function parseFollowUp(text) {
  let content = text.replace(FOLLOW_UP_PREFIX, '');
  const questionHead = QUESTION_HEAD.exec(content)?.[0] || '';
  const referencedQuestion = questionHead && FOLLOW_UP_REFERENCE.test(content.slice(questionHead.length));
  if (referencedQuestion) content = content.slice(questionHead.length);
  const reference = FOLLOW_UP_REFERENCE.exec(content)?.[0] || '';
  const request = (referencedQuestion ? questionHead.replace(/(?:给|对|为)\s*$/, '') : '') + content.slice(reference.length);
  if (STOCK_FOLLOW_UP.test(request)) return { kind:'inventory', request, stockFocus:STOCK_LOCATION.test(request)?'location':'quantity' };
  if (KNOWLEDGE_FOLLOW_UP.test(request)) return { kind:'knowledge', request };
  const continuation = /^(?:还是|仍然|依然)/.test(request) &&
    (referencedFieldSymptom(request) || /^(?:还是|仍然|依然)(?:解不掉|解不开|不行|没解决)(?:了)?(?:呢|吗)?$/.test(request));
  if (MAINTENANCE_FOLLOW_UP.test(request) || continuation || reference && (REFERENCED_SYMPTOM.test(request.replace(QUESTION_HEAD, '')) || referencedFieldSymptom(request))) return { kind:'maintenance', request };
  if (reference && new RegExp(`^(?:应该|该|要)?(?:怎么|如何|怎样)${OPERATION.source}(?:呢|吗)?$`).test(request)) return { kind:'knowledge', request };
}

function followUpKind(question) {
  return parseFollowUp(trimQuestion(normalizeQuestion(question)))?.kind || '';
}

function plainSubject(value) {
  let result = trimQuestion(value)
    .replace(/^(?:[请帮想]?(?:查询|查找)|看看|有关|相关)+/, '')
    .replace(/^(?:["“「『]|关于(?:的)?)|(?:["”」』]|的?相关|的|呢|吗)$/g, '');
  result = trimQuestion(result);
  if (!/[\p{L}\p{N}]/u.test(result) || STOP_SUBJECT.test(result) || result.length > 100) return '';
  return result;
}

function symptomStart(text) {
  const words = [...text.matchAll(new RegExp(SYMPTOM_START.source,'g'))];
  const found = words.find(match => !DEVICE_TAIL.test(text.slice(match.index + match[0].length)));
  const fields = FIELD_SYMPTOMS.map(group => group.pattern.exec(text)?.index).filter(index => index !== undefined);
  const starts = [found?.index, ...fields].filter(index => index !== undefined);
  return starts.length ? Math.min(...starts) : -1;
}

// Separate question syntax from identity before interpreting a predicate. Both
// “怎么给离心泵接线” and “如何接线离心泵” describe the same operation;
// “为什么离心泵上不了电” must not become the subject “为什么离心泵”.
function technicalQuestion(text) {
  // A concrete fault is not an operating instruction merely because its final
  // word is “启动” (e.g. a safety-door condition followed by “不能启动”).
  if (fieldSymptom(text) || ALARM_CODE.test(text)) return null;
  const head = QUESTION_HEAD.exec(text);
  if (head) {
    const body = text.slice(head[0].length);
    const operation = new RegExp(`^(${OPERATION.source})(?:一下)?(?:给|对|为)?\\s*(.+)$`).exec(body);
    if (operation) return { subject:plainSubject(operation[2]), topic:head[0] + operation[1], action:operation[1] };
    const tail = new RegExp(`^(.+?)(?:的)?\\s*(${OPERATION.source})(?:一下)?(?:呢|吗)?$`).exec(body);
    if (tail) return { subject:plainSubject(tail[1]), topic:head[0] + tail[2], action:tail[2] };
  }
  const leading = text.match(SUBJECT_BEFORE_OPERATION) || text.match(SUBJECT_BEFORE_QUESTION);
  if (leading) {
    const action = OPERATION.exec(leading[2])?.[0] || '';
    return { subject:plainSubject(leading[1]), topic:leading[2], action };
  }
  return null;
}

// “有几台电机” and “电机有几台” count stock. A device on the left
// and a component on the right instead describe the device itself.
function equipmentCount(question) {
  const text = trimQuestion(questionWithoutWorkshops(question).replace(PROMPT_PREFIX, '').replace(REQUEST_PREFIX, ''));
  if (INVENTORY.test(text) || /仓库|库房|在库|车间|备件|配件|物料|在用|还剩|剩余|余下|补货/.test(text)) return;
  const match = /(?:一共|总共|通常|一般)?(?:装有|配有|带有|包含|有|能带|可带|能接|可接|需要|使用|安装|装了|配了|用|带|装)\s*(?:多少\s*[个件套台只根条米支包盒瓶组块种]?|几\s*[个件套台只根条米支包盒瓶组块种])\s*/.exec(text);
  if (!match || !match.index) return;
  const tail = trimQuestion(text.slice(match.index + match[0].length).replace(/[呢吗呀啊]+$/, ''));
  if (!tail || /^(?:可用|能用|在用|坏了|损坏|剩余|左右|了|的)$/.test(tail)) return;
  const left = text.slice(0, match.index).trim()
    .replace(/^(?:每|一|1|这|那)(?:台|个|辆|套|只)\s*/, '')
    .replace(/(?:上面|里面|内部|上|里|中|最多|最少|一共|总共|通常|一般|可以|还|共)+$/, '');
  if (/^(?:现在|目前|当前|合计|总计|我们|这里|这边|还有|今天|现有|现存|现场|现|还)*$/.test(left)) return;
  const subject = plainSubject(left);
  if (subject) return { kind:'knowledge', subject, topic:tail.slice(0,120), componentCount:true };
}

function parseInquiry(question, mode = 'auto', context = {}) {
  const text = trimQuestion(normalizeQuestion(question));
  if (isGreeting(text) || /^(?:hello|hi)$/i.test(text)) return { kind: 'message', reason: 'greeting' };
  if (isUnrelatedInquiry(text)) return { kind: 'message', reason: 'off-topic' };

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
      : alarmAt >= 0 || fieldSymptom(clean) || (MAINTENANCE.test(clean) || MAINTENANCE_ACTION.test(clean)) && symptomAt >= 0 ? 'maintenance' : 'clarify';
  if ((mode === 'auto' || mode === 'knowledge') && inferred !== 'inventory' && inferred !== 'maintenance') {
    const equipment = equipmentCount(clean);
    if (equipment) return equipment;
  }
  const operation = technicalQuestion(clean);
  const technicalSubject = operation?.subject || '';
  const technicalTopic = operation?.topic || clean;
  const technical = Boolean(technicalSubject && (TECHNICAL_OPERATION.test(technicalTopic) || operation?.action || isEquipmentSubject(technicalSubject,technicalTopic)));
  const kind = mode === 'auto' ? (technical && inferred === 'clarify' ? 'knowledge' : inferred) : mode;

  if (kind === 'inventory') {
    const stockFocus = STOCK_LOCATION.test(clean) ? 'location' : STOCK_COUNT.test(clean) ? 'quantity' : undefined;
    return { kind, subject: stockSubject(clean), ...(stockFocus ? { stockFocus } : {}) };
  }
  const knowledge = trimQuestion(clean.replace(/^(?:设备资料|工程资料|资料|说明书|图纸)[:：\s]+|^(?:知识库(?:里|中)?|什么是)/, '')
    .replace(REQUEST_PREFIX,''));
  let subject = plainSubject(knowledge.replace(SUBJECT_SUFFIX, ''));
  let topic = '';
  if (kind === 'maintenance') {
    const report = knowledge.replace(QUESTION_HEAD, '');
    const markers = [symptomStart(report), report.search(ALARM_CODE)].filter(index => index >= 0);
    const start = markers.length ? Math.min(...markers) : -1;
    if (start >= 0) {
      subject = plainSubject(report.slice(0, start));
      topic = trimQuestion(report.slice(start)).slice(0, 120);
    } else if (technical) {
      subject = technicalSubject;
      topic = trimQuestion(technicalTopic).slice(0, 120);
    }
  } else if (subject && subject !== knowledge) {
    topic = trimQuestion(knowledge.slice(subject.length)).slice(0, 120);
  }
  const alternateSubject = topic && /^那[\p{L}\p{N}]{2,}/u.test(subject) ? plainSubject(subject.slice(1)) : '';
  if ((technical && kind === 'knowledge' && inferred === 'clarify') || (!subject && technicalSubject)) {
    return { kind, subject:technicalSubject, topic:trimQuestion(technicalTopic).slice(0,120) };
  }
  return { kind, subject, topic, ...(alternateSubject ? {alternateSubject} : {}) };
}

function stockSubject(value) {
  const text = trimQuestion(value.replace(PROMPT_PREFIX, ''));
  const labeledCode = text.match(LABELED_MATERIAL_CODE)?.[1];
  if (labeledCode) return labeledCode;
  return plainSubject(trimQuestion(text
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
  const field = fieldSymptom(text);
  if (field) {
    const exact = field.match[0];
    const compact = exact.replace(/一直|经常|频繁|突然|总是|还是|仍然/g, '');
    return [...new Set([exact, compact, ...field.group.terms])];
  }
  const groups = [
    ...SYMPTOM_GROUPS,
    ['保养', '维护', '润滑'],
    ['点检', '巡检'],
    ['工作原理', '原理'],
    ['结构', '构造']
  ];
  return groups.find(terms => terms.some(term => {
    const at = text.indexOf(term);
    return at >= 0 && !DEVICE_TAIL.test(text.slice(at + term.length));
  })) || [];
}

module.exports = { MODES, normalizeQuestion, questionWithoutWorkshops, parseInquiry, equipmentCount, stockSubject, followUpKind, identifyTopic, isUnrelatedInquiry, isEquipmentSubject, hasEquipmentContext, MATERIAL_CODE, MODEL_CODE };
