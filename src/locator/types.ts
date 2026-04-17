export type TargetRole =
  | 'button'
  | 'textbox'
  | 'searchbox'
  | 'link'
  | 'checkbox'
  | 'radio'
  | 'combobox'
  | 'option'
  | 'select'
  | 'input'
  | 'textarea'
  | 'form'
  | 'dialog'
  | 'section'
  | 'unknown';

export interface TargetDescriptor {
  text?: string;
  role?: TargetRole;
  label?: string;
  placeholder?: string;
  contextText?: string;
  selector?: string;
  type?: string;
}

export interface InteractiveElement {
  tagName: string;
  role?: string;
  text?: string;
  name?: string;
  label?: string;
  placeholder?: string;
  type?: string;
  selector: string;
  visible: boolean;
  disabled: boolean;
  obscured: boolean;
  stable: boolean;
  context?: {
    sectionText?: string;
  };
}

export interface LocatorMatch {
  element: InteractiveElement;
  score: number;
  reasons: string[];
}
