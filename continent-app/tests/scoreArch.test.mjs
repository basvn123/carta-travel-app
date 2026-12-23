import test from 'node:test';
import assert from 'node:assert/strict';
import { archFigure, archTone } from '../src/lib/scoreArch.js';

test('the arch prints one decimal in the reader\'s notation, and 10 bare', () => {
  assert.equal(archFigure(9, 'nl'), '9,0');
  assert.equal(archFigure(9.04, 'en'), '9.0');
  assert.equal(archFigure(9.96, 'nl'), '10');
  assert.equal(archFigure(null), archFigure(0));
  assert.equal(archFigure(undefined), '');
});

test('the honey follows the printed figure', () => {
  assert.equal(archTone(8.96), 'is-1');
  assert.equal(archTone(8.94), 'is-2');
  assert.equal(archTone(7.94), 'is-3');
});
