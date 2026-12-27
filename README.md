# react-input-mask-19

A drop-in replacement for [react-input-mask](https://github.com/sanniassin/react-input-mask) that works with React 19, written in TypeScript.

`react-input-mask` 2.0.4 calls `findDOMNode`, which React 19 removed, so it crashes with `findDOMNode is not a function`. This package is a port of 2.0.4 with that replaced.

## What's new

Compared with `react-input-mask` 2.0.4:

- Works with React 19: `findDOMNode` is replaced by refs.
- Type definitions are included.
- `inputRef` accepts a ref object as well as a function.
- No runtime dependencies.
- The workaround for Windows Phone browsers is removed.

```bash
npm install react-input-mask-19
```

```jsx
import InputMask from 'react-input-mask-19';

<InputMask mask="+1 (999) 999-9999" value={phone} onChange={(e) => setPhone(e.target.value)} />
```

## Moving from react-input-mask

Change the import. The props are those of 2.0.4: `mask`, `maskChar`, `formatChars`, `alwaysShowMask`, `inputRef`, `beforeMaskedValueChange` and the `children` function. If you have `@types/react-input-mask` installed, remove it; types are included.

`inputRef` also accepts a ref object, and your own `ref` on the element returned by `children` is kept.

## Custom inputs on React 19

With the `children` function, pass the props you receive on to your input, including `ref`.

```jsx
<InputMask mask="99/99">{(props) => <MyInput {...props} />}</InputMask>
```

If `MyInput` is a **class** component, React 19 has no public way to get from it to its DOM node. The package reads React's internal tree for that one case, which a future React version could change. A function component that passes `ref` to its input does not rely on this.

## Tests

The original project's 56 tests run against this package on React 18 and 19.

## License

MIT. Based on react-input-mask by Nikita Lobachev.
