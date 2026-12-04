const test = require('node:test');
const assert = require('node:assert/strict');
const { normalizeTags, safeExtension, normalizeUploadFilename, knowledgePayload, knowledgeProcessStage } = require('../src/knowledge-utils');

test('normalizes and deduplicates knowledge tags', () => {
  assert.equal(normalizeTags('高温, 曲房；高温  风机'), '高温,曲房,风机');
});

test('accepts only the documented attachment extensions', () => {
  assert.equal(safeExtension('操作规程.PDF'), '.pdf');
  assert.equal(safeExtension('设备照片.GIF'), '.gif');
  assert.equal(safeExtension('脚本.exe'), '');
});

test('repairs UTF-8 upload names decoded as latin1 without changing normal names', () => {
  const expected = '背负式AGV说明书.pptx';
  const mojibake = Buffer.from(expected, 'utf8').toString('latin1');
  assert.equal(normalizeUploadFilename(mojibake), expected);
  assert.equal(normalizeUploadFilename(expected), expected);
});

test('builds separate document and fault payloads', () => {
  assert.equal(knowledgePayload({ entryType: 'fault', title: ' 风机异响 ' }).entryType, 'fault');
  assert.equal(knowledgePayload({ entryType: 'other' }).entryType, 'document');
});
test('fault knowledge uses the selected AGV or workstation category and shares the qu workshop process', () => {
  assert.equal(knowledgePayload({entryType:'fault',category:'潜伏式AGV维修'}).category,'AGV');
  assert.equal(knowledgePayload({entryType:'fault',category:'故障经验',title:'交叉码垛电机编码器异常'}).category,'工作站');
  assert.equal(knowledgePayload({entryType:'fault',category:'工作站',title:'AGV对接工作站传感器故障'}).category,'工作站');
  assert.equal(knowledgeProcessStage('qu_making','fault','工作站','AGV运维'),'工作站');
  assert.equal(knowledgeProcessStage('qu_making','document','设备资料','AGV运维'),'AGV');
  assert.equal(knowledgeProcessStage('raw_grain','fault','工作站','投料'),'投料');
});
