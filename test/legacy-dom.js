// Gives the original test suite the ReactDOM calls that newer React removed.
const { createRoot } = require('react-dom/client');
const { flushSync } = require('react-dom');

const roots = new Map();

const ReactDOM = {
  render(element, container, callback) {
    if (!roots.has(container)) roots.set(container, createRoot(container));
    flushSync(() => roots.get(container).render(element));
    if (callback) callback();
  },
  unmountComponentAtNode(container) {
    const root = roots.get(container);
    if (!root) return false;
    flushSync(() => root.unmount());
    roots.delete(container);
    return true;
  },
  findDOMNode: (instance) => instance.getInputDOMNode(),
};

const fire = (node, event) => flushSync(() => node.dispatchEvent(event));

const TestUtils = {
  Simulate: {
    // React listens for focusin and focusout
    focus: (node) => fire(node, new window.FocusEvent('focusin', { bubbles: true })),
    blur: (node) => fire(node, new window.FocusEvent('focusout', { bubbles: true })),
    mouseDown: (node, init) =>
      fire(node, new window.MouseEvent('mousedown', { bubbles: true, ...init })),
    change(node) {
      // Forget the tracked value so React reports the change
      node._valueTracker.setValue(`${node.value}\u0000`);
      fire(node, new window.Event('input', { bubbles: true }));
    },
    paste: (node) => fire(node, new window.Event('paste', { bubbles: true, cancelable: true })),
  },
};

module.exports = { ReactDOM, TestUtils };
