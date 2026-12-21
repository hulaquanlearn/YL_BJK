// File availability, visual review and dimensional accuracy are separate claims.
export function modelEvidence(review, status, variant) {
  if(variant)return {label:'规格参考',basis:variant.evidenceNote||variant.quality,limit:'范围见资料说明，不能据此安装'}
  const source=review?.source
  const label=status?.key==='pending'?'外观示意 · '+status.label:status?.label==='人工核对通过'?'外观已核对':'外观示意'
  const basis=[source?.manufacturer,source?.document || source?.basis || source?.standard,source?.printedPage?'第 '+source.printedPage+' 页':'']
    .filter(value=>typeof value==='string'&&value.trim()).join(' · ')
  return {label,basis,limit:'安装尺寸以原厂图纸或实测为准'}
}
