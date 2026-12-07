import * as React from 'react';
import * as ReactDOM from 'react-dom';

import parseMask from './parseMask';
import processChange from './processChange';
import {
  formatValue,
  getFilledLength,
  isFilled,
  isEmpty,
  getRightEditablePosition,
  getStringValue
} from './string';
import { MaskOptions, Selection } from './types';

declare namespace InputMask {
  interface State {
    value: string;
    selection: { start: number; end: number } | null;
  }

  interface Props extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'children'> {
    mask?: string;
    maskChar?: string | null;
    formatChars?: Record<string, string>;
    alwaysShowMask?: boolean;
    inputRef?: React.Ref<HTMLInputElement>;
    beforeMaskedValueChange?: (
      newState: State,
      oldState: State,
      userInput: string | null,
      maskOptions: any
    ) => State;
    children?: (inputProps: any) => React.ReactElement;
  }
}

// Removed in React 19
const findDOMNode: ((component: React.Component) => any) | undefined = (ReactDOM as any).findDOMNode;

// A class component's ref is the instance, not its DOM node, and React 19 has no
// public way from one to the other. This walks React's internal tree instead.
function findHostNode(instance: any): any {
  let fiber = instance && instance._reactInternals;
  while (fiber && !(fiber.stateNode && fiber.stateNode.nodeType)) {
    fiber = fiber.child;
  }
  return fiber ? fiber.stateNode : null;
}

const isFunction = (value: unknown): value is Function => typeof value === 'function';

const warned: Record<string, boolean> = {};
function warn(message: string) {
  if (!warned[message]) {
    warned[message] = true;
    console.error('Warning: ' + message);
  }
}

function setInputSelection(input: HTMLInputElement, start: number, end: number) {
  input.selectionStart = start;
  input.selectionEnd = end;
}

function getInputSelection(input: HTMLInputElement): Selection {
  const start = input.selectionStart as number;
  const end = input.selectionEnd as number;
  return { start, end, length: end - start };
}

const defer = (fn: () => void): number => window.requestAnimationFrame(fn);
const cancelDefer = (id: number) => window.cancelAnimationFrame(id);

class InputElement extends React.Component<InputMask.Props> {
  maskOptions!: MaskOptions;
  value!: string;
  node: any = null;
  childRef: any = null;
  childInstance: any = null;
  beforePasteState: any = null;
  mouseDownX = 0;
  mouseDownY = 0;
  mouseDownTime = 0;
  focused = false;
  mounted = false;
  previousSelection: any = null;
  selectionDeferId: number | null = null;
  saveSelectionLoopDeferId: number | null = null;

  constructor(props: InputMask.Props) {
    super(props);

    const { mask, maskChar, formatChars, alwaysShowMask, beforeMaskedValueChange } = props;
    let { defaultValue, value } = props as any;

    this.maskOptions = parseMask(mask, maskChar, formatChars);

    if (defaultValue == null) {
      defaultValue = '';
    }
    if (value == null) {
      value = defaultValue;
    }

    let newValue = getStringValue(value);

    if (this.maskOptions.mask && (alwaysShowMask || newValue)) {
      newValue = formatValue(this.maskOptions, newValue);

      if (isFunction(beforeMaskedValueChange)) {
        let oldValue = props.value;
        if (props.value == null) {
          oldValue = defaultValue;
        }
        oldValue = getStringValue(oldValue);

        const modifiedValue = beforeMaskedValueChange(
          { value: newValue, selection: null },
          { value: oldValue, selection: null },
          null,
          this.getBeforeMaskedValueChangeConfig()
        );

        newValue = modifiedValue.value;
      }
    }

    this.value = newValue;
  }

  componentDidMount() {
    this.mounted = true;

    // workaround for react-test-renderer
    // https://github.com/sanniassin/react-input-mask/issues/147
    if (!this.getInputDOMNode()) {
      return;
    }

    if (this.maskOptions.mask && this.getInputValue() !== this.value) {
      this.setInputValue(this.value);
    }
  }

  componentDidUpdate() {
    const { previousSelection } = this;
    const { beforeMaskedValueChange, alwaysShowMask, mask, maskChar, formatChars } = this.props;
    const previousMaskOptions = this.maskOptions;
    const showEmpty = alwaysShowMask || this.isFocused();
    const hasValue = this.props.value != null;
    let newValue = hasValue
      ? getStringValue(this.props.value)
      : this.value;
    let cursorPosition: any = previousSelection
      ? previousSelection.start
      : null;

    this.maskOptions = parseMask(mask, maskChar, formatChars);

    if (!this.maskOptions.mask) {
      if (previousMaskOptions.mask) {
        this.stopSaveSelectionLoop();

        // render depends on this.maskOptions and this.value,
        // call forceUpdate to keep it in sync
        this.forceUpdate();
      }
      return;
    } else if (!previousMaskOptions.mask && this.isFocused()) {
      this.runSaveSelectionLoop();
    }

    const isMaskChanged = this.maskOptions.mask && this.maskOptions.mask !== previousMaskOptions.mask;

    if (!previousMaskOptions.mask && !hasValue) {
      newValue = this.getInputValue();
    }

    if (isMaskChanged || (this.maskOptions.mask && (newValue || showEmpty))) {
      newValue = formatValue(this.maskOptions, newValue);
    }

    if (isMaskChanged) {
      const filledLength = getFilledLength(this.maskOptions, newValue);
      if (cursorPosition === null || filledLength < cursorPosition) {
        if (isFilled(this.maskOptions, newValue)) {
          cursorPosition = filledLength;
        } else {
          cursorPosition = getRightEditablePosition(this.maskOptions, filledLength);
        }
      }
    }

    if (this.maskOptions.mask && isEmpty(this.maskOptions, newValue) && !showEmpty && (!hasValue || !this.props.value)) {
      newValue = '';
    }

    let newSelection: any = { start: cursorPosition, end: cursorPosition };

    if (isFunction(beforeMaskedValueChange)) {
      const modifiedValue = beforeMaskedValueChange(
        { value: newValue, selection: newSelection },
        { value: this.value, selection: this.previousSelection },
        null,
        this.getBeforeMaskedValueChangeConfig()
      );
      newValue = modifiedValue.value;
      newSelection = modifiedValue.selection;
    }

    this.value = newValue;
    const isValueChanged = this.getInputValue() !== this.value;

    // render depends on this.maskOptions and this.value,
    // call forceUpdate to keep it in sync
    if (isValueChanged) {
      this.setInputValue(this.value);
      this.forceUpdate();
    } else if (isMaskChanged) {
      this.forceUpdate();
    }

    let isSelectionChanged = false;
    if (newSelection.start != null && newSelection.end != null) {
      isSelectionChanged = !previousSelection
                           ||
                           previousSelection.start !== newSelection.start
                           ||
                           previousSelection.end !== newSelection.end;
    }

    if (isSelectionChanged || isValueChanged) {
      this.setSelection(newSelection.start, newSelection.end);
    }
  }

  componentWillUnmount() {
    this.mounted = false;
    if (this.selectionDeferId !== null) {
      cancelDefer(this.selectionDeferId);
    }
    this.stopSaveSelectionLoop();
  }

  saveSelectionLoop = () => {
    this.previousSelection = this.getSelection();
    this.saveSelectionLoopDeferId = defer(this.saveSelectionLoop);
  }

  runSaveSelectionLoop = () => {
    if (this.saveSelectionLoopDeferId === null) {
      this.saveSelectionLoop();
    }
  }

  stopSaveSelectionLoop = () => {
    if (this.saveSelectionLoopDeferId !== null) {
      cancelDefer(this.saveSelectionLoopDeferId);
      this.saveSelectionLoopDeferId = null;
      this.previousSelection = null;
    }
  }

  getInputDOMNode = (): any => {
    if (!this.mounted) {
      return null;
    }

    let input: any = this.node;

    // React 18 and older: children that don't pass the ref on
    if (!input && findDOMNode) {
      input = findDOMNode(this);
    }

    if (!input && this.childInstance) {
      input = findHostNode(this.childInstance);
    }

    // react-test-renderer, or a child that never exposed a DOM node
    if (!input || typeof window === 'undefined' || !input.nodeType) {
      return null;
    }

    if (input.nodeName !== 'INPUT') {
      input = input.querySelector('input');
    }

    if (!input) {
      throw new Error('react-input-mask: inputComponent doesn\'t contain input node');
    }

    return input;
  }

  getInputValue = () => {
    const input = this.getInputDOMNode();
    if (!input) {
      return null;
    }

    return input.value;
  }

  setInputValue = (value: string) => {
    const input = this.getInputDOMNode();
    if (!input) {
      return;
    }

    this.value = value;
    input.value = value;
  }

  setCursorToEnd = () => {
    const filledLength = getFilledLength(this.maskOptions, this.value);
    const pos = getRightEditablePosition(this.maskOptions, filledLength);
    if (pos !== null) {
      this.setCursorPosition(pos);
    }
  }

  setSelection = (start: any, end: any) => {
    const input = this.getInputDOMNode();
    const isFocused = this.isFocused();
    // don't change selection on unfocused input
    // because Safari sets focus on selection change (#154)
    if (!input || !isFocused) {
      return;
    }

    setInputSelection(input, start, end);

    if (this.selectionDeferId !== null) {
      cancelDefer(this.selectionDeferId);
    }

    // deferred selection update is required for pre-Lollipop Android browser,
    // but for consistent behavior we do it for all browsers
    this.selectionDeferId = defer(() => {
      this.selectionDeferId = null;
      setInputSelection(input, start, end);
    });

    this.previousSelection = {
      start,
      end,
      length: Math.abs(end - start)
    };
  }

  getSelection = () => {
    const input = this.getInputDOMNode();

    return getInputSelection(input);
  }

  getCursorPosition = () => {
    return this.getSelection().start;
  }

  setCursorPosition = (pos: any) => {
    this.setSelection(pos, pos);
  }

  isFocused = () => {
    return this.focused;
  }

  getBeforeMaskedValueChangeConfig = () => {
    const { mask, maskChar, permanents, formatChars } = this.maskOptions;
    const { alwaysShowMask } = this.props;

    return {
      mask,
      maskChar,
      permanents,
      alwaysShowMask: !!alwaysShowMask,
      formatChars
    };
  }

  isInputAutofilled = (value: string, selection: Selection, previousValue: string, previousSelection: Selection) => {
    const input = this.getInputDOMNode();

    // only check for positive match because it will be false negative
    // in case of autofill simulation in tests
    //
    // input.matches throws an exception if selector isn't supported
    try {
      if (input.matches(':-webkit-autofill')) {
        return true;
      }
    } catch (e) {}

    // if input isn't focused then change event must have been triggered
    // either by autofill or event simulation in tests
    if (!this.focused) {
      return true;
    }

    // if cursor has moved to the end while previousSelection forbids it
    // then it must be autofill
    return previousSelection.end < previousValue.length
           &&
           selection.end === value.length;
  }

  onChange = (event: any) => {
    const { beforePasteState } = this;
    let { previousSelection } = this;
    const { beforeMaskedValueChange } = this.props;
    let value = this.getInputValue();
    let previousValue = this.value;
    let selection = this.getSelection();

    // autofill replaces entire value, ignore old one
    // https://github.com/sanniassin/react-input-mask/issues/113
    if (this.isInputAutofilled(value, selection, previousValue, previousSelection)) {
      previousValue = formatValue(this.maskOptions, '');
      previousSelection = { start: 0, end: 0, length: 0 };
    }

    // set value and selection as if we haven't
    // cleared input in onPaste handler
    if (beforePasteState) {
      previousSelection = beforePasteState.selection;
      previousValue = beforePasteState.value;
      selection = {
        start: previousSelection.start + value.length,
        end: previousSelection.start + value.length,
        length: 0
      };
      value = previousValue.slice(0, previousSelection.start) + value + previousValue.slice(previousSelection.end);
      this.beforePasteState = null;
    }

    const changedState = processChange(this.maskOptions, value, selection, previousValue, previousSelection);
    const enteredString = changedState.enteredString;
    let newSelection: any = changedState.selection;
    let newValue = changedState.value;

    if (isFunction(beforeMaskedValueChange)) {
      const modifiedValue = beforeMaskedValueChange(
        { value: newValue, selection: newSelection },
        { value: previousValue, selection: previousSelection },
        enteredString,
        this.getBeforeMaskedValueChangeConfig()
      );
      newValue = modifiedValue.value;
      newSelection = modifiedValue.selection;
    }

    this.setInputValue(newValue);

    if (isFunction(this.props.onChange)) {
      this.props.onChange(event);
    }

    this.setSelection(newSelection.start, newSelection.end);
  }

  onFocus = (event: any) => {
    const { beforeMaskedValueChange } = this.props;
    const { mask, prefix } = this.maskOptions;
    this.focused = true;
    if (!this.node) {
      this.node = event.target;
    }

    // if autoFocus is set, onFocus triggers before componentDidMount
    this.mounted = true;

    if (mask) {
      if (!this.value) {
        const emptyValue = formatValue(this.maskOptions, prefix);
        let newValue = formatValue(this.maskOptions, emptyValue);
        const filledLength = getFilledLength(this.maskOptions, newValue);
        const cursorPosition = getRightEditablePosition(this.maskOptions, filledLength);
        let newSelection: any = { start: cursorPosition, end: cursorPosition };

        if (isFunction(beforeMaskedValueChange)) {
          const modifiedValue = beforeMaskedValueChange(
            { value: newValue, selection: newSelection },
            { value: this.value, selection: null },
            null,
            this.getBeforeMaskedValueChangeConfig()
          );
          newValue = modifiedValue.value;
          newSelection = modifiedValue.selection;
        }

        const isInputValueChanged = newValue !== this.getInputValue();

        if (isInputValueChanged) {
          this.setInputValue(newValue);
        }

        if (isInputValueChanged && isFunction(this.props.onChange)) {
          this.props.onChange(event);
        }

        this.setSelection(newSelection.start, newSelection.end);
      } else if (getFilledLength(this.maskOptions, this.value) < this.maskOptions.mask.length) {
        this.setCursorToEnd();
      }

      this.runSaveSelectionLoop();
    }

    if (isFunction(this.props.onFocus)) {
      this.props.onFocus(event);
    }
  }

  onBlur = (event: any) => {
    const { beforeMaskedValueChange } = this.props;
    const { mask } = this.maskOptions;

    this.stopSaveSelectionLoop();
    this.focused = false;

    if (mask && !this.props.alwaysShowMask && isEmpty(this.maskOptions, this.value)) {
      let newValue = '';

      if (isFunction(beforeMaskedValueChange)) {
        const modifiedValue = beforeMaskedValueChange(
          { value: newValue, selection: null },
          { value: this.value, selection: this.previousSelection },
          null,
          this.getBeforeMaskedValueChangeConfig()
        );
        newValue = modifiedValue.value;
      }

      const isInputValueChanged = newValue !== this.getInputValue();

      if (isInputValueChanged) {
        this.setInputValue(newValue);
      }

      if (isInputValueChanged && isFunction(this.props.onChange)) {
        this.props.onChange(event);
      }
    }

    if (isFunction(this.props.onBlur)) {
      this.props.onBlur(event);
    }
  }

  onMouseDown = (event: any) => {
    // tiny unintentional mouse movements can break cursor
    // position on focus, so we have to restore it in that case
    //
    // https://github.com/sanniassin/react-input-mask/issues/108
    if (!this.focused && document.addEventListener) {
      this.mouseDownX = event.clientX;
      this.mouseDownY = event.clientY;
      this.mouseDownTime = (new Date()).getTime();

      const mouseUpHandler = (mouseUpEvent: MouseEvent) => {
        document.removeEventListener('mouseup', mouseUpHandler);

        if (!this.focused) {
          return;
        }

        const deltaX = Math.abs(mouseUpEvent.clientX - this.mouseDownX);
        const deltaY = Math.abs(mouseUpEvent.clientY - this.mouseDownY);
        const axisDelta = Math.max(deltaX, deltaY);
        const timeDelta = (new Date()).getTime() - this.mouseDownTime;

        if ((axisDelta <= 10 && timeDelta <= 200) || (axisDelta <= 5 && timeDelta <= 300)) {
          this.setCursorToEnd();
        }
      };

      document.addEventListener('mouseup', mouseUpHandler);
    }

    if (isFunction(this.props.onMouseDown)) {
      this.props.onMouseDown(event);
    }
  }

  onPaste = (event: any) => {
    if (isFunction(this.props.onPaste)) {
      this.props.onPaste(event);
    }

    // event.clipboardData might not work in Android browser
    // cleaning input to get raw text inside onChange handler
    if (!event.defaultPrevented) {
      this.beforePasteState = {
        value: this.getInputValue(),
        selection: this.getSelection()
      };
      this.setInputValue('');
    }
  }

  handleRef = (ref: any) => {
    this.node = ref;

    const { inputRef, children } = this.props;
    if (children == null) {
      if (isFunction(inputRef)) {
        inputRef(ref);
      } else if (inputRef) {
        (inputRef as { current: any }).current = ref;
      }
    }
  }

  // Keeps the ref that the children function put on its element
  handleChildRef = (ref: any) => {
    this.node = ref && ref.nodeType ? ref : null;
    this.childInstance = ref && !ref.nodeType ? ref : null;

    const childRef = this.childRef;
    if (typeof childRef === 'function') {
      childRef(ref);
    } else if (childRef) {
      childRef.current = ref;
    }
  }

  render() {
    const { mask, alwaysShowMask, maskChar, formatChars, inputRef, beforeMaskedValueChange, children, ...rest } = this.props;
    const restProps: any = rest;
    let inputElement: any;

    // parse the mask prop itself: this.maskOptions is updated later, in componentDidUpdate
    if (restProps.maxLength && parseMask(mask, maskChar, formatChars).mask) {
      warn('react-input-mask: maxLength property shouldn\'t be passed to the masked input. It breaks masking and unnecessary because length is limited by the mask length.');
    }

    if (children) {
      if (!isFunction(children)) {
        throw new Error('react-input-mask: children must be a function');
      }

      const controlledProps = ['onChange', 'onPaste', 'onMouseDown', 'onFocus', 'onBlur', 'value', 'disabled', 'readOnly'];
      const childrenProps: any = { ...restProps };
      controlledProps.forEach((propId: string) => delete childrenProps[propId]);

      inputElement = children(childrenProps);

      const conflictProps = controlledProps
        .filter((propId: string) => inputElement.props[propId] != null && inputElement.props[propId] !== restProps[propId]);

      if (conflictProps.length) {
        throw new Error(`react-input-mask: the following props should be passed to the react-input-mask's component and should not be altered in children's function: ${conflictProps.join(', ')}`);
      }

      if (inputRef) {
        warn('react-input-mask: inputRef is ignored when children is passed, attach ref to the children instead');
      }
    } else {
      inputElement = React.createElement('input', { ref: this.handleRef, ...restProps });
    }

    const changedProps: any = {
      onFocus: this.onFocus,
      onBlur: this.onBlur
    };

    if (this.maskOptions.mask) {
      if (!restProps.disabled && !restProps.readOnly) {
        changedProps.onChange = this.onChange;
        changedProps.onPaste = this.onPaste;
        changedProps.onMouseDown = this.onMouseDown;
      }

      if (restProps.value != null) {
        changedProps.value = this.value;
      }
    }

    // React 19 has no findDOMNode, so children are found through their ref
    if (children && !findDOMNode) {
      this.childRef = (inputElement.props as any).ref;
      changedProps.ref = this.handleChildRef;
    }

    inputElement = React.cloneElement(inputElement, changedProps);

    return inputElement;
  }
}

export = InputElement;
