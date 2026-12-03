export interface MaskOptions {
  maskChar: string | null;
  formatChars: Record<string, string>;
  mask: string;
  prefix: string;
  lastEditablePosition: number;
  permanents: number[];
}

export interface Selection {
  start: number;
  end: number;
  length: number;
}
