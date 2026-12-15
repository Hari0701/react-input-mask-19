const { test } = require('node:test');
const assert = require('node:assert');
const { JSDOM } = require('jsdom');

const dom = new JSDOM('<!doctype html><body></body>', { pretendToBeVisual: true });
global.window = dom.window;
global.document = dom.window.document;
global.navigator = dom.window.navigator;
global.IS_REACT_ACT_ENVIRONMENT = true;

const React = require('react');
const { createRoot } = require('react-dom/client');
const InputMask = require('..');
const h = React.createElement;

async function mount(element) {
  const container = document.body.appendChild(document.createElement('div'));
  const root = createRoot(container);
  await React.act(async () => root.render(element));
  return container.querySelector('input');
}

test('renders and formats a value', async () => {
  const input = await mount(h(InputMask, { mask: '99-99', defaultValue: '1234' }));
  assert.strictEqual(input.value, '12-34');
});

test('inputRef takes a function or a ref object', async () => {
  const ref = React.createRef();
  let node;
  const a = await mount(h(InputMask, { mask: '99', inputRef: ref }));
  const b = await mount(h(InputMask, { mask: '99', inputRef: (n) => (node = n) }));
  assert.strictEqual(ref.current, a);
  assert.strictEqual(node, b);
});

test('keeps a ref set inside the children function', async () => {
  const ref = React.createRef();
  const input = await mount(
    h(InputMask, { mask: '99', defaultValue: '12' }, (props) => h('input', { ...props, ref }))
  );
  assert.strictEqual(ref.current, input);
  assert.strictEqual(input.value, '12');
});

test('works with import as well as require', async () => {
  const esm = await import('react-input-mask-19');
  assert.strictEqual(esm.default, InputMask);
});
