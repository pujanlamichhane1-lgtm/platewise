import { test } from 'node:test';
import assert from 'node:assert/strict';
import { expandUpcE, isValidGtin, lookupVariants, normalizeBarcode } from './barcode.ts';

test('EAN-13 is padded to GTIN-14', () => {
  assert.equal(normalizeBarcode('4006381333931'), '04006381333931');
});

test('UPC-A and its EAN-13 form give the same canonical code', () => {
  assert.equal(normalizeBarcode('036000291452'), '00036000291452');
  assert.equal(normalizeBarcode('0036000291452'), '00036000291452');
});

test('lost leading zeros are restored', () => {
  assert.equal(normalizeBarcode('36000291452'), '00036000291452');
});

test('spaces and dashes are ignored', () => {
  assert.equal(normalizeBarcode('0 36000 29145 2'), '00036000291452');
});

test('EAN-8 is accepted', () => {
  assert.equal(normalizeBarcode('96385074'), '00000096385074');
});

test('UPC-E expands to UPC-A', () => {
  assert.equal(expandUpcE('04252614'), '042100005264');
  assert.equal(normalizeBarcode('04252614'), '00042100005264');
});

test('bad check digits are rejected', () => {
  assert.equal(normalizeBarcode('4006381333932'), null);
  assert.equal(normalizeBarcode('hello'), null);
  assert.equal(normalizeBarcode('123'), null);
  assert.equal(isValidGtin('4006381333931'), true);
});

test('lookup variants', () => {
  assert.deepEqual(lookupVariants('00036000291452'), ['0036000291452', '036000291452']);
  assert.deepEqual(lookupVariants('00000096385074'), ['0000096385074', '000096385074', '96385074']);
});
