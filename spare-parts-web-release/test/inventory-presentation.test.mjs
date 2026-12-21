import test from 'node:test'
import assert from 'node:assert/strict'
import { showPartPrice } from '../src/utils/inventory-presentation.mjs'

test('legacy zero and explicit zero have distinct meanings in 制曲', () => {
  const workshopCode = 'qu_making'
  assert.equal(showPartPrice({ workshopCode, price: '0.0000' }), false)
  assert.equal(showPartPrice({ workshopCode, price: '0.0000', priceIsExplicit: 1 }), true)
  assert.equal(showPartPrice({ workshopCode, price: null, priceIsExplicit: 1 }), false)
  assert.equal(showPartPrice({ workshopCode, price: '42.0125' }), true)
})

test('warehouse price display preserves entered zero and rejects blanks for every workshop', () => {
  for (const workshopCode of ['raw_grain', 'brewing']) {
    assert.equal(showPartPrice({ workshopCode, price: 0 }), true)
    assert.equal(showPartPrice({ workshopCode, price: ' ' }), false)
    assert.equal(showPartPrice({ workshopCode, price: null }), false)
  }
})
