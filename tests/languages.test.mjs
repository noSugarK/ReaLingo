import assert from 'node:assert/strict';
import test from 'node:test';
import {
  LANGUAGES,
  MODEL_BAIDU,
  MODEL_GEMINI,
  MODEL_QWEN3_8,
  PRESETS,
  PROTOCOLS,
  canSpeak,
  languageCodes,
} from '../src/core/languages.ts';

test('the shared table carries Gemini-only languages without widening Qwen', () => {
  const gemini = new Set(languageCodes('gemini', MODEL_GEMINI));
  const qwen = new Set(languageCodes('qwen38', MODEL_QWEN3_8));
  // Gemini's extra languages live in the table now...
  for (const code of ['ta', 'km', 'hy', 'lt', 'sr', 'uz', 'zu']) assert.ok(gemini.has(code), code);
  // ...but Qwen keeps exactly its own 60 and never offers them.
  for (const code of ['ta', 'km', 'hy', 'lt', 'sr']) assert.ok(!qwen.has(code), code);
  assert.equal(qwen.size, 60);
  assert.equal(gemini.size, 76);
  // The six Gemini still cannot do stay out.
  for (const code of ['yue', 'ast', 'bs', 'ceb', 'ky', 'tg']) assert.ok(!gemini.has(code), code);
  assert.equal(new Set(LANGUAGES.map((l) => l.code)).size, LANGUAGES.length);
});

test('every preset announces the languages its pickers actually offer', () => {
  for (const protocol of Object.keys(PROTOCOLS)) {
    const codes = languageCodes(protocol, PRESETS[protocol][0].id);
    assert.equal(PRESETS[protocol][0].langs, codes.length, protocol);
    assert.equal(new Set(codes).size, codes.length, protocol);
  }
});

test('Baidu offers the five languages its own list had all along', () => {
  const codes = languageCodes('baidu', MODEL_BAIDU);
  assert.equal(codes.length, 45);
  for (const code of ['km', 'ne', 'si', 'sr', 'hy']) assert.ok(codes.includes(code), code);
  // Its TTS arrives as mp3 and this app does not play it.
  assert.equal(canSpeak('baidu', 'zh'), false);
  // Gemini speaks every language it lists, the new ones included.
  assert.equal(canSpeak('gemini', 'ta'), true);
});
