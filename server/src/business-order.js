// Presentation order only: never rewrite labels, identifiers or stored values.
const collator = new Intl.Collator('zh-CN', { numeric: true, sensitivity: 'variant' });
const digits = { 零:0, 〇:0, 一:1, 二:2, 两:2, 三:3, 四:4, 五:5, 六:6, 七:7, 八:8, 九:9 };
const units = { 十:10, 百:100, 千:1000, 万:10000 };
function chineseNumber(value) {
  if (!/[十百千万]/.test(value)) return [...value].map(char => digits[char]).join('');
  let total=0, section=0, digit=0;
  for (const char of value) {
    if (Object.hasOwn(digits,char)) digit=digits[char];
    else if (units[char]===10000) { total+=(section+digit || 1)*10000; section=0; digit=0; }
    else { section+=(digit || 1)*units[char]; digit=0; }
  }
  return String(total+section+digit);
}
const numberedUnit = '(?:号?(?:车间|工段|货架|单元|楼|层|栋|幢|区|部|仓|库|线|组|段|室|站|厂|期|列|排|架|台|车|机|甑)|号)';
const chineseOrdinal = new RegExp('第?([零〇一二两三四五六七八九十百千万]+)(?='+numberedUnit+')','g');
const arabicOrdinal = new RegExp('第([0-9]+)(?='+numberedUnit+')','g');
const cache = new Map();
function orderKey(value) {
  const text=String(value ?? '').normalize('NFKC').trim();
  if (cache.has(text)) return cache.get(text);
  // Convert numbered locations, but retain real words such as “五粮” and “三角带”.
  const key=/^[零〇一二两三四五六七八九十百千万]+$/.test(text)?chineseNumber(text):text.replace(chineseOrdinal,(_all,number)=>chineseNumber(number)).replace(arabicOrdinal,'$1');
  if (cache.size>=2000) cache.clear();
  cache.set(text,key);
  return key;
}
function unspecified(value) {
  return !value || /^(?:未(?:指定|分区|填写|分类|命名|设置)|未知)(?:货区|区域)?$/.test(value);
}
function compareBusinessNames(left,right) {
  const a=orderKey(left),b=orderKey(right);
  return Number(unspecified(a))-Number(unspecified(b)) || collator.compare(a,b);
}
module.exports={compareBusinessNames};
