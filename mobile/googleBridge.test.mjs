import { test } from 'node:test';
import assert from 'node:assert/strict';
import { googleNonce, origin } from './googleBridge.js';

const nonce = 'a_b-c' + '1'.repeat(38);
const message = 'smartdoc-google:' + nonce;

test('accept Android source origin and legacy page URLs', () => {
  for (const suffix of ['', '/', '/login', '/register?next=workspace']) {
    assert.equal(googleNonce(origin + suffix, message), nonce);
  }
});

test('reject unrelated origins and malformed requests', () => {
  for (const url of [undefined, 'null', origin + '.example.org/', origin + '@example.org/', 'http://smartdoc-m52p.vercel.app/']) {
    assert.equal(googleNonce(url, message), null);
  }
  for (const data of [null, nonce, message.slice(1), message + 'a', message.slice(0, -1)]) {
    assert.equal(googleNonce(origin, data), null);
  }
});
