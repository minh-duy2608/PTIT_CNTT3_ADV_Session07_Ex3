import test from 'node:test';
import assert from 'node:assert/strict';
import {ALLOWED_EQUIPMENT, normalizeEquipment, parseEquipment} from './equipment.js';

const INVALID_ERROR = 'Thiết bị không hợp lệ. Chỉ chấp nhận: Máy chiếu, Micro, Bảng trắng';

test('ALLOWED_EQUIPMENT keeps exact spec order', () => {
  assert.deepEqual(ALLOWED_EQUIPMENT, ['Máy chiếu', 'Micro', 'Bảng trắng']);
});

test('normalizeEquipment treats undefined and null as empty array', () => {
  assert.deepEqual(normalizeEquipment(undefined), {ok: true, value: []});
  assert.deepEqual(normalizeEquipment(null), {ok: true, value: []});
});

test('normalizeEquipment sorts valid items into canonical order and deduplicates', () => {
  assert.deepEqual(normalizeEquipment(['Micro', 'Máy chiếu']), {
    ok: true,
    value: ['Máy chiếu', 'Micro'],
  });
  assert.deepEqual(normalizeEquipment(['Micro', 'Micro']), {
    ok: true,
    value: ['Micro'],
  });
  assert.deepEqual(normalizeEquipment(['Bảng trắng', 'Micro', 'Máy chiếu']), {
    ok: true,
    value: ['Máy chiếu', 'Micro', 'Bảng trắng'],
  });
});

test('normalizeEquipment rejects non-arrays and unknown or mis-cased items', () => {
  assert.deepEqual(normalizeEquipment(['Tivi']), {ok: false, error: INVALID_ERROR});
  assert.deepEqual(normalizeEquipment('Máy chiếu'), {ok: false, error: INVALID_ERROR});
  assert.deepEqual(normalizeEquipment(['máy chiếu']), {ok: false, error: INVALID_ERROR});
  assert.deepEqual(normalizeEquipment(['']), {ok: false, error: INVALID_ERROR});
  assert.deepEqual(normalizeEquipment([123]), {ok: false, error: INVALID_ERROR});
});

test('parseEquipment safely handles null, empty, invalid JSON, and unsorted arrays', () => {
  assert.deepEqual(parseEquipment(null), []);
  assert.deepEqual(parseEquipment(undefined), []);
  assert.deepEqual(parseEquipment(''), []);
  assert.deepEqual(parseEquipment('[]'), []);
  assert.deepEqual(parseEquipment('not-json'), []);
  assert.deepEqual(parseEquipment('["Micro","Máy chiếu"]'), ['Máy chiếu', 'Micro']);
});
