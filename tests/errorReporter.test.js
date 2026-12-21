import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatError, installErrorReporter, isLoadFailure, isResizeNotice } from '../src/core/errorReporter.js';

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

test('code that never came is told from code that is wrong', () => {
  for (const message of [
    'Failed to fetch dynamically imported module: https://example.com/src/data/ledger.js',
    'error loading dynamically imported module: https://example.com/src/data/ledger.js',
    'Importing a module script failed.',
  ]) assert.ok(isLoadFailure(new TypeError(message)), message);
  assert.ok(!isLoadFailure(new TypeError('x is not a function')));
  assert.ok(!isLoadFailure(new SyntaxError('Unexpected token')));
  assert.ok(!isLoadFailure(undefined));
});
