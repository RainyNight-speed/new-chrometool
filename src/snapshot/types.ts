import type { InteractiveElement } from '../locator/types';

export interface AccessibilityNodeSummary {
  selector: string;
  role?: string;
  name?: string;
  disabled?: boolean;
  focused?: boolean;
}

export interface PageSnapshot {
  capturedAt: string;
  url: string;
  title: string;
  viewport: {
    width: number;
    height: number;
    devicePixelRatio: number;
  };
  activeElement?: {
    tagName: string;
    text?: string;
  };
  accessibility: {
    nodes: AccessibilityNodeSummary[];
  };
  interactiveElements: InteractiveElement[];
  frames: Array<{ id?: string; url?: string; name?: string; depth?: number }>;
  shadowRoots: Array<{ hostSelector: string }>;
  scrollables: Array<{ selector: string }>;
  overlays: Array<{ selector: string; text?: string }>;
  loadingIndicators: Array<{ selector: string; text?: string }>;
}
