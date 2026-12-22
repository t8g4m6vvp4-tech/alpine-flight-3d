import test from 'node:test';
import assert from 'node:assert/strict';
import { Journal, describe, formatReport } from '../src/diag/journal.js';
import { Settings, DEFAULTS } from '../src/core/Settings.js';

const memory = (o = {}) => ({ o, getItem: (k) => o[k] ?? null, setItem(k, v) { o[k] = String(v); } });
const KEY = 'alpineflight.journal.v1';

test('journal : doublons regroupés, taille bornée, session précédente relue', () => {
  const m = memory(); let t = 0;
  const a = new Journal(m, () => (t += 1000));
  for (let i = 0; i < 50; i++) a.add('console', 'même erreur');
  assert.equal(a.items.length, 1); assert.equal(a.items[0].n, 50);
  for (let i = 0; i < 60; i++) a.add('console', `erreur ${i}`, new Error('x'.repeat(5000)));
  assert.ok(a.items.length <= 24 && a.items.every((i) => i.text.length <= 700));
  a.mark('flying trainer high');
  const b = new Journal(m);
  assert.equal(b.previous.length, 24); assert.equal(b.unexpected.phase, 'flying trainer high'); assert.equal(b.items.length, 0);
  b.mark('menu', true);
  assert.equal(new Journal(m).unexpected, null);
});

test('journal : stockage illisible, plein ou absent', () => {
  for (const s of ['{', 'null', '[]', '{"items":5}', '{"items":[null,{"text":3}]}']) assert.deepEqual(new Journal(memory({ [KEY]: s })).previous, []);
  const j = new Journal({ getItem() { throw new Error('non'); }, setItem() { throw new Error('plein'); } });
  j.add('erreur', undefined, { a: 1 }); assert.equal(j.items[0].text, 'undefined {"a":1}');
  new Journal(null).add('x', 'y');
  assert.match(describe({ name: 'TypeError', message: 'pile sans message', stack: 'f@a.js:1' }), /TypeError: pile sans message\nf@a\.js/);
});

test('rapport : sections, valeurs vides omises, incidents', () => {
  const j = new Journal(memory()); j.add('webgl', 'contexte perdu');
  const r = formatReport([['Jeu', [['Qualité', 'eco'], ['Vide', undefined], ['Zéro', 0]]]], j);
  assert.match(r, /# Jeu\nQualité : eco\nZéro : 0\n/); assert.doesNotMatch(r, /Vide/); assert.match(r, /\[webgl\] contexte perdu/);
});

test('réglages enregistrés abîmés : valeurs d’origine conservées', () => {
  const saved = { quality: 'max', targetFps: '60', volume: null, sensitivity: 1.4, muted: 'oui', controlsLayout: { stick: { x: 0.2, y: 0.5 } }, flightMode: 'simulation', inconnu: 1, toString: 'x' };
  globalThis.localStorage = memory({ 'alpineflight.settings.v1': JSON.stringify(saved) });
  const s = new Settings(); delete globalThis.localStorage;
  for (const k of ['quality', 'targetFps', 'volume', 'muted']) assert.equal(s.get(k), DEFAULTS[k], k);
  assert.equal(s.get('sensitivity'), 1.4); assert.equal(s.get('flightMode'), 'simulation'); assert.deepEqual(s.get('controlsLayout'), saved.controlsLayout); assert.equal(s.get('inconnu'), undefined);
});
