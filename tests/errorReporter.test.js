import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatError, installErrorReporter, isResizeNotice } from '../src/core/errorReporter.js';

test('formats Error instances with name, message and stack', () => {
  const err = new TypeError('bad thing');
  const out = formatError(err, 'Startup failed');
  assert.equal(out.message, 'Startup failed: TypeError: bad thing');
  assert.equal(out.detail, err.stack);
});

test('formats strings, null, undefined and objects', () => {
  assert.equal(formatError('oops').message, 'Error: oops');
  assert.equal(formatError(null).message, 'Error: null was thrown');
  assert.equal(formatError(undefined).message, 'Error: undefined was thrown');
  assert.equal(formatError({ code: 7 }).message, 'Error: {"code":7}');
  assert.equal(formatError(42).message, 'Error: 42');
});

test('handles values JSON cannot serialise', () => {
  const cyclic = {};
  cyclic.self = cyclic;
  assert.equal(formatError(cyclic).message, 'Error: [object Object]');
  assert.equal(formatError(10n).message, 'Error: 10');
  assert.equal(formatError(Symbol('s')).message, 'Error: Symbol(s)');
});

test('the browser\'s ResizeObserver notice is not an error; anything else is shown', () => {
  assert.ok(isResizeNotice({ error: null, message: 'ResizeObserver loop completed with undelivered notifications.' }));
  assert.ok(isResizeNotice({ message: 'ResizeObserver loop limit exceeded' }));
  assert.ok(!isResizeNotice({ message: 'Script error.' }));
  assert.ok(!isResizeNotice({}));
  const thrown = new Error('ResizeObserver loop limit exceeded');
  assert.ok(!isResizeNotice({ error: thrown, message: thrown.message }));

  const on = {};
  const node = () => ({ children: [], hidden: true, appendChild(c) { this.children.push(c); }, addEventListener() {} });
  const panel = node();
  const list = node();
  installErrorReporter({ panel, list, dismiss: node() }, { document: { createElement: node }, addEventListener: (type, fn) => { on[type] = fn; } });
  on.error({ error: null, message: 'ResizeObserver loop completed with undelivered notifications.' });
  assert.equal(panel.hidden, true);
  assert.equal(list.children.length, 0);
  on.error({ error: new Error('real'), message: 'real' });
  assert.equal(panel.hidden, false);
  assert.equal(list.children.length, 1);
});
