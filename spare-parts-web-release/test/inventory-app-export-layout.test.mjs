import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
const css=fs.readFileSync(new URL('../src/mobile-app.css',import.meta.url),'utf8')
const start=css.indexOf('/* Keep the App export action on the inventory heading row,')
const end=css.indexOf('body.workbench-mobile .page-content .el-table ',start)
const rules=css.slice(start,end)
test('App inventory export stays in a compact right-hand heading column without changing desktop styles',()=>{
  assert.ok(start>0&&end>start)
  assert.match(rules,/grid-template-columns:minmax\(0,1fr\) auto/)
  assert.match(rules,/\.table-actions \{display:contents;/)
  assert.match(rules,/\.el-button:last-child \{grid-area:1\/2;justify-self:end;min-height:36px;height:36px;/)
  assert.match(rules,/\.table-actions>\.el-button \{grid-column:1\/-1;/)
  for(const selector of rules.replace(/\/\*[\s\S]*?\*\//g,'').matchAll(/([^{}]+)\{/g)) assert.ok(selector[1].trim().startsWith('body.workbench-mobile #app .inventory-page'),selector[1])
})
