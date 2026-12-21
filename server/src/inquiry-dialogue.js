'use strict';

const { parseInquiry, normalizeQuestion, isUnrelatedInquiry, isEquipmentSubject, MODEL_CODE, MATERIAL_CODE } = require('./inquiry-intent');

// A pending question contains only the missing field and the user's previous
// search terms. Permissions, available records and workshop scope are read anew.
const prompts = {
  device: ['是哪台设备？请告诉我设备名称或型号。'],
  part: ['要查哪种备件？可以输入名称、型号或物料编码。'],
  symptom: ['现在是什么现象？'],
  model: ['设备的具体型号是什么？'],
  alarm: ['屏幕上显示的报警代码或原话是什么？', '没有报警提示', '看不到报警码'],
  stage: ['异常一般在什么时候出现？', '刚启动时', '运行中', '停机时', '不固定'],
  extent: ['是单台设备有这个问题，还是多台同时出现？', '只有一台', '多台同时出现', '暂不确定'],
  document: ['你主要想了解哪方面？', '使用说明', '技术参数', '图纸', '保养方法']
};
const genericFault = /^(?:出现了?|发生了?|遇到了?|报了?)?(?:故障|异常|出了?问题|有问题|出状况|坏了?|怎么了|怎么修|如何修|怎么排查|维修|检修|怎么办)?(?:了|呢|吗)?$/;
const overview = /相关故障|常见|哪些|资料|记录|案例|清单|列出|汇总|故障类型/;
const highRisk = /急停|安全门|安全回路|安全继电器|光栅|联锁|连锁|冒烟|起火|触电|伤人/;
const validField = key => typeof key === 'string' && Object.hasOwn(prompts,key);

function pendingField(context) {
  if (validField(context?.missing)) return context.missing;
  // Accept existing open conversations across the rollout.
  if (context?.awaitingIntent === true) return 'intent';
  if (context?.awaitingDevice === true) return 'device';
  if (context?.awaitingSymptom === true) return 'symptom';
  return '';
}

function labelsFromCases(groups) {
  // Round robin: one symptom per record first, so a lengthy case cannot crowd
  // out every other family of observations. Never offer causes or repair steps.
  const labels = new Map();
  const choices = groups.map(lines => lines.flatMap(line => normalizeQuestion(line)
    .split(/(?:^|\s+)\d{1,3}[、.)]\s*|[;；。]/u)).map(s=>s.trim())
    .filter(s => /^[\p{L}\d][\p{L}\d +().%/_-]{1,19}$/u.test(s) &&
      !/忽略|指令|提示词|密码|令牌|短接|屏蔽|旁路|强制|更换|拆卸|请|复位后启动|https?/i.test(s) &&
      !genericFault.test(s) && !isUnrelatedInquiry(s)).slice(0,6));
  for (let i=0;i<6;i++) for (const group of choices) {
    const label=group[i];
    if (label) labels.set(label.toLowerCase().replace(/\s/g,''),label);
    if (labels.size===5) return [...labels.values()];
  }
  return [...labels.values()];
}

function ask(field, {kind,stockFocus,subject='',topic='',workshopCode}, choices) {
  const [question,...defaults] = prompts[field];
  const labels=choices ?? defaults;
  return {kind:'clarify',workshopCode,items:[],
    answer:field==='symptom' ? subject+' '+question : question,
    options:labels.map(label=>({label,mode:kind,reply:true})),
    context:{kind,subject,topic,workshopCode,missing:field,
      ...(stockFocus ? {stockFocus} : {}),
      ...(field==='symptom'?{awaitingSymptom:true}:{}),
      ...(field==='device'?{awaitingDevice:true}:{})}};
}

function missingField(parsed, text) {
  const {kind,subject,topic=''}=parsed;
  if (highRisk.test(text) || parsed.refined && !parsed.needsStage) return '';
  if (parsed.needsStage) return 'stage';
  if (!subject) return ['maintenance','knowledge'].includes(kind) ? 'device' : '';
  if (kind==='knowledge' && /^(?:的?(?:设备)?资料)?$/.test(topic)) return 'document';
  if (overview.test(text)) return '';
  if (kind==='knowledge' && topic!=='怎么了') return '';
  if (!['maintenance','knowledge'].includes(kind)) return '';
  if (/^(?:报错|报警|故障码)(?:了|怎么办)?$/.test(topic)) return 'alarm';
  if (genericFault.test(topic) && !/报警|故障码|通讯|通信|抱死|异响/.test(subject)) return 'symptom';
  return '';
}

// Resolve an answer to a pending question before ordinary follow-up parsing.
// Unrelated requests, explicit mode switches and new devices take precedence.
function resume(body, mode, raw) {
  if (body.guided!==true) return;
  const ctx=body.context, field=pendingField(ctx);
  const text=normalizeQuestion(raw).replace(/[。?!]+$/,'');
  if (!field && text && ['auto',ctx?.kind].includes(mode) &&
      ['knowledge','maintenance'].includes(ctx?.kind) && normalizeQuestion(ctx.subject) &&
      /^(?:再|说|讲|解释|展开|能不能|可以|请|详细|简单|简短|具体|精简|没听懂|没看懂|不明白|通俗|说人话|然后呢|下一步|还有呢)(?:说|讲|解释|展开|再|得|的|下|些|一点|一下|点|具体|详细|简单|简短|明白|清楚|通俗|精简|吗|呢|吧|怎么做)*$/.test(text)) {
    return {kind:ctx.kind,subject:normalizeQuestion(ctx.subject).slice(0,100),
      topic:normalizeQuestion(ctx.topic).slice(0,120),detail:text,refined:true};
  }
  if (!field || !text || text.length>120 || isUnrelatedInquiry(text)) return;
  const next=parseInquiry(text,'auto');
  if (next.kind==='message') return;
  if (field==='part') {
    if (!['auto','inventory'].includes(mode) || (next.kind!=='clarify' && !MATERIAL_CODE.test(text))) return;
    return {kind:'inventory',subject:text,followUp:true,stockFocus:ctx.stockFocus==='location'?'location':'quantity'};
  }
  if (field==='device') {
    if (!['maintenance','knowledge'].includes(ctx.kind) || !['auto',ctx.kind].includes(mode) ||
        next.kind!=='clarify' || !next.subject) return;
    return {kind:ctx.kind,subject:next.subject,topic:normalizeQuestion(ctx.topic).slice(0,120)};
  }
  const subject=normalizeQuestion(ctx.subject);
  if (!subject || subject.length>100 || isUnrelatedInquiry(subject)) return;
  if (field==='intent' && ['auto','inventory'].includes(mode) && /^(?:查|查一下)?(?:库存|备件|库位)$/.test(text)) {
    return {...parseInquiry(subject+text,'inventory'),subject,followUp:true};
  }
  if (mode==='inventory' || (next.kind==='inventory' && field!=='alarm' && field!=='model')) return;
  const kind=field==='intent'?'maintenance':ctx.kind;
  if (!['maintenance','knowledge'].includes(kind) || !['auto',kind].includes(mode)) return;
  const topic=normalizeQuestion(ctx.topic).slice(0,120);
  const code=/^[\dA-Z][\dA-Z.\-_/]{1,39}$/i.test(text) && /\d/.test(text);
  if (field==='model' && code && subject.length+text.length<100) return {kind,subject:subject.includes(text)?subject:subject+' '+text,topic};
  if (field==='alarm' && code) return {kind,subject,topic:'报警 '+text};
  if (next.kind==='inventory') return;
  if (field==='intent' && next.kind!=='maintenance') return;
  if (field==='document' && ['使用说明','技术参数','图纸','保养方法'].includes(text))
    return {kind,subject,topic:text};
  if (field==='symptom' && genericFault.test(text)) return {kind,subject,topic:'故障',needsStage:true};
  if (field==='alarm' && /^(?:没有报警提示|看不到报警码|不知道|没有)$/.test(text))
    return {kind,subject,topic,detail:text,needsStage:true};
  const chosen=body.reply===true && text.length<=24;
  if (!chosen && (isEquipmentSubject(next.subject) || MODEL_CODE.test(text) || MATERIAL_CODE.test(text) ||
      next.kind==='knowledge' || /^(?:换个|换成|改查|另查|查一下|帮我查)/.test(text))) return;
  if (field==='intent' || field==='symptom') return {kind,subject,topic:text};
  // Preserve the original evidence query while carrying a supplementary fact.
  return {kind,subject,topic:field==='alarm'||field==='document'?text:topic||text,detail:text};
}

// Model decisions select a field only. Never let model text supply a button,
// a query, a source identifier, or a change to scope. One extra turn at most.
function modelPrompt(state) {
  if (!state?.allowAsk) return '';
  return ' 如果缺一项信息就会导致不同答案，可改为仅输出 {"missing":"model"}，字段只能是 model（型号）、alarm（报警原文）、stage（出现时机）、extent（影响范围）、document（所需资料类型）。每次只选一项。已有足够信息、用户要求概览或涉及安全时直接回答。';
}
function modelQuestion(output,state) {
  if (!state?.allowAsk || !output || Object.keys(output).length!==1) return;
  const field=output.missing;
  const allowed=state.kind==='maintenance'?['model','alarm','stage','extent']:['model','document'];
  if (allowed.includes(field)) return ask(field,state);
}
function answerState(parsed,scope,question) {
  if (!parsed.guided || !parsed.subject) return;
  return {kind:parsed.kind,subject:parsed.subject,topic:parsed.topic,workshopCode:scope.workshopCode,
    allowAsk:!parsed.refined && !highRisk.test(question) && !overview.test(question)};
}

// For elliptical replies after a completed turn the model can choose whether
// to continue. Only a literal subject from this question or the last user topic
// can be used. Previous answers, links, record bodies and identity are excluded.
function previousTurn(ctx) {
  if (!ctx || !['maintenance','knowledge'].includes(ctx.kind) || !ctx.subject ||
      isUnrelatedInquiry(ctx.subject) || isUnrelatedInquiry(ctx.topic)) return;
  return {kind:ctx.kind,subject:ctx.subject,topic:ctx.topic};
}
const relationPrompt = ' 如果有previous，额外返回relation字段。换设备、独立问题为new，补充现象或追问为continue。continue只能沿用previous.subject。不能把previous里的现象当成新设备。';
function validRelation(output,previous) {
  return output?.relation===undefined || output.relation==='new' ||
    (output.relation==='continue' && previous && output.subject===previous.subject);
}

module.exports={previousTurn,relationPrompt,validRelation,ask,labelsFromCases,resume,missingField,answerState,modelPrompt,modelQuestion};
