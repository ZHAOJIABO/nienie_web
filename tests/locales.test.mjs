import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { getLocale, setLocale, t } from '../js/i18n.js';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const toys = Array.from(html.matchAll(/data-toy="([\w-]+)"/g), m => m[1]);
const labels = Array.from(html.matchAll(/data-i18n(?:-title|-aria|-placeholder)?="([^"]+)"/g), m => m[1]);

test('English is the default and every toy has a localized label', () => {
  assert.equal(getLocale(), 'en');
  assert.ok(toys.length >= 32);
  assert.equal(new Set(toys).size, toys.length);
  for (const id of toys) {
    const key = `toy.${id}`;
    const english = t(key);
    assert.notEqual(english, key);
    assert.doesNotMatch(english, /\p{Script=Han}/u);
    setLocale('zh', { persist: false });
    assert.notEqual(t(key), english, id);
    setLocale('en', { persist: false });
  }
});

test('English UI labels resolve, including interpolated strings', () => {
  assert.ok(labels.length > 0);
  for (const key of labels) {
    assert.notEqual(t(key), key);
    assert.doesNotMatch(t(key), /\p{Script=Han}/u);
  }
  assert.match(t('rec.saved', { filename: 'test.mp4' }), /test\.mp4/);
});
