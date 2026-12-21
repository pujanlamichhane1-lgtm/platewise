import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultEnergyUnitForRegion, displayEnergy, kcalToKj } from './energy.ts';

test('kcal to kJ', () => {
  assert.equal(Math.round(kcalToKj(100)), 418);
});

test('display rounds in the chosen unit', () => {
  assert.equal(displayEnergy(418.4, 'kcal'), 100);
  assert.equal(displayEnergy(418.4, 'kJ'), 418);
});

test('default unit by region', () => {
  assert.equal(defaultEnergyUnitForRegion('AU'), 'kJ');
  assert.equal(defaultEnergyUnitForRegion('nz'), 'kJ');
  assert.equal(defaultEnergyUnitForRegion('US'), 'kcal');
  assert.equal(defaultEnergyUnitForRegion('NP'), 'kcal');
  assert.equal(defaultEnergyUnitForRegion(null), 'kcal');
});
