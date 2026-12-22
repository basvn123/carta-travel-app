/**
 * The warm sweep of the all-tabs polish round (K1, owner note 86): no white or
 * cool ground comes back, and no page slides sideways.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = (f) => readFileSync(new URL(`../src/styles/${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const tokens = css('01-tokens.css');
const rule = (src, sel) => {
  const at = src.indexOf(`\n${sel} {`);
  assert.ok(at >= 0, `${sel} is there`);
  return src.slice(at, src.indexOf('}', at));
};

test('every flat ground a missing photo or a small plate shows is warm', () => {
  for (const name of ['--world-water', '--world-lowland', '--world-rock', '--map-sea-soft', '--surface', '--neutral-50', '--neutral-100', '--umber-50', '--umber-100']) {
    const hex = tokens.match(new RegExp(`\\n  ${name}: +#([0-9a-f]{6})`))?.[1];
    assert.ok(hex, `${name} is a hex`);
    const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
    assert.ok(r > g && g > b, `${name} #${hex} leans warm`);
  }
});

test('the map library\'s own white buttons stand on cream', () => {
  assert.match(css('14-filters-panels.css'), /\.maplibregl-map \.maplibregl-ctrl-group \{ background: var\(--surface\); \}/);
});

test('a page scroller never slides sideways', () => {
  for (const [file, sel] of [
    ['23-places-pages.css', '.places-tab'], ['23-places-pages.css', '.tpage-scroll'],
    ['24-destination-workspace.css', '.explore-tab'], ['24-destination-workspace.css', '.destp-scroll'],
    ['25-feature-pages.css', '.rgnp-scroll'], ['14-filters-panels.css', '.panel'], ['72-pricing.css', '.prc-scroll'],
  ]) assert.match(rule(css(file), sel), /overflow-x: hidden/, `${sel} in ${file}`);
});

test('the place page\'s cards leave Explore\'s outdoor rows alone', () => {
  // Both are .pcard; unscoped, the later file stacked every row's photo over its words.
  assert.doesNotMatch(css('88-place-template.css'), /\n\s*\.pcard(-title|-note)?(:[^{]*)? \{/);
  assert.match(css('70-item-pages.css'), /\.places-list \.card\.card-row \.card-title :is\(\.card-open, \.places-card-name\) \{[^}]*white-space: normal/);
});
