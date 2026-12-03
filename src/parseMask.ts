import { MaskOptions } from './types';
import { defaultFormatChars, defaultMaskChar } from './constants';

export default function parseMask(
  mask: unknown,
  maskChar?: string | null,
  formatChars?: Record<string, string> | null
): MaskOptions {
  let parsedMaskString = '';
  let prefix = '';
  let lastEditablePosition: number | null = null;
  const permanents: number[] = [];

  if (maskChar === undefined) {
    maskChar = defaultMaskChar;
  }

  if (formatChars == null) {
    formatChars = defaultFormatChars;
  }

  if (!mask || typeof mask !== 'string') {
    return {
      maskChar,
      formatChars,
      mask: null as never,
      prefix: null as never,
      lastEditablePosition: null as never,
      permanents: []
    };
  }

  let isPermanent = false;
  mask
    .split('')
    .forEach((character) => {
      if (!isPermanent && character === '\\') {
        isPermanent = true;
      } else {
        if (isPermanent || !formatChars[character]) {
          permanents.push(parsedMaskString.length);
          if (parsedMaskString.length === permanents.length - 1) {
            prefix += character;
          }
        } else {
          lastEditablePosition = parsedMaskString.length + 1;
        }
        parsedMaskString += character;
        isPermanent = false;
      }
    });

  return {
    maskChar,
    formatChars,
    prefix,
    mask: parsedMaskString,
    lastEditablePosition: lastEditablePosition as unknown as number,
    permanents
  };
}
