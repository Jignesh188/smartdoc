import type { CSSProperties, ReactNode, RefObject } from 'react';

export interface KeyRevealProps {
  value?: string;
  label?: string;
  mode?: 'hold' | 'toggle';
  hideAfter?: number;
  prefix?: number;
  suffix?: number;
  copyable?: boolean;
  showIcon?: boolean;
  onCopy?: () => void;
  onCopyError?: (error: unknown) => void;
  disabled?: boolean;
  width?: number;
  radius?: number;
  background?: string;
  color?: string;
  accent?: string;
  stagger?: number;
  className?: string;
}

export interface PromptBarSource {
  key: string;
  name: string;
  description?: string;
  icon?: unknown;
  attach?: boolean;
}

export interface PromptBarCommand {
  key: string;
  name: string;
  description?: string;
  prompt?: string;
}

export interface PromptBarModel {
  key: string;
  name: string;
  tag?: string;
}

export interface PromptBarProps {
  placeholder?: string;
  sources?: PromptBarSource[];
  commands?: PromptBarCommand[];
  models?: PromptBarModel[];
  defaultModel?: string;
  efforts?: string[];
  defaultEffort?: string;
  effort?: string;
  onEffortChange?: (effort: string) => void;
  value?: string;
  onValueChange?: (value: string) => void;
  busy?: boolean;
  disabled?: boolean;
  onSend?: (text: string, meta: { attachments: string[]; model?: PromptBarModel; effort: string }) => void;
  onStop?: () => void;
  onAttach?: () => string | string[] | void | Promise<string | string[] | void>;
  inputRef?: RefObject<HTMLTextAreaElement | null>;
  background?: string;
  color?: string;
  menuBackground?: string;
  sparkColor?: string;
  sparkBoost?: number;
  width?: number;
  radius?: number;
  maxRows?: number;
  morphDuration?: number;
  squash?: number;
  tilt?: number;
  pressScale?: number;
  extraLeft?: ReactNode;
  className?: string;
}

export interface ThoughtLineProps {
  label?: string;
  doneLabel?: string;
  renderLabel?: (text: string, working: boolean) => ReactNode;
  glyph?: 'sparkle' | 'dot' | 'none' | ReactNode;
  steps?: string[];
  collapsible?: boolean;
  collapseOnSettle?: boolean;
  color?: string;
  glyphColor?: string;
  fontSize?: number;
  breathPeriod?: number;
  breathDepth?: number;
  shimmer?: boolean;
  shimmerDuration?: number;
  settleDuration?: number;
  settleBlur?: number;
  working?: boolean;
  settleAfter?: number;
  elapsed?: number;
  showTimer?: boolean;
  onSettle?: (seconds: number) => void;
  className?: string;
  style?: CSSProperties;
}

export interface FolderFloatItem {
  label: string;
  value: string;
}

export interface FolderFloatProps {
  items?: Array<string | FolderFloatItem>;
  label?: string;
  sublabel?: string;
  trigger?: 'hover' | 'click';
  defaultOpen?: boolean;
  closeOnSelect?: boolean;
  physics?: boolean;
  drift?: number;
  onSelect?: (value: string, index: number) => void;
  onOpenChange?: (open: boolean) => void;
  folderColor?: string;
  frontColor?: string;
  paperColor?: string;
  itemColor?: string;
  itemTextColor?: string;
  labelColor?: string;
  width?: number;
  height?: number;
  radius?: number;
  spread?: number;
  lift?: number;
  tilt?: number;
  flapAngle?: number;
  restAngle?: number;
  openDuration?: number;
  stagger?: number;
  bounce?: number;
  className?: string;
}

export interface SwipeToastProps {
  title?: ReactNode;
  description?: ReactNode;
  icon?: ReactNode;
  actionLabel?: ReactNode;
  onAction?: () => void;
  open?: boolean;
  onClose?: (reason: string) => void;
  background?: string;
  color?: string;
  fuseColor?: string;
  width?: number;
  radius?: number;
  slideMs?: number;
  settleBounce?: number;
  swipeDistance?: number;
  duration?: number;
  fuse?: 'bottom' | 'top' | 'none';
  pauseOnHover?: boolean;
  closeButton?: boolean;
  inline?: boolean;
  dismissible?: boolean;
  className?: string;
}

export interface CallChipProps {
  icon?: 'terminal' | 'file' | 'search' | 'edit' | ReactNode;
  name?: string;
  argument?: string;
  status?: 'idle' | 'running' | 'done' | 'error';
  expectedMs?: number;
  size?: number;
  radius?: number;
  color?: string;
  surfaceColor?: string;
  progressColor?: string;
  progressOpacity?: number;
  doneColor?: string;
  errorColor?: string;
  washOpacity?: number;
  shake?: number;
  showTimer?: boolean;
  onRetry?: () => void;
  className?: string;
  style?: CSSProperties;
}

export interface StatusMarkProps {
  status?: 'pending' | 'running' | 'done' | 'failed' | 'cancelled';
  progress?: number;
  label?: ReactNode;
  color?: string;
  doneColor?: string;
  errorColor?: string;
  size?: number;
  strokeWidth?: number;
  dashes?: number;
  fontSize?: number;
  spinDuration?: number;
  arcLength?: number;
  drawDuration?: number;
  fillOpacity?: number;
  strike?: boolean;
  strikeDelay?: number;
  className?: string;
  style?: CSSProperties;
}

declare module '@/components/rb/KeyReveal' {
  export default function KeyReveal(props: KeyRevealProps): ReactNode;
}
declare module '@/components/rb/PromptBar' {
  export default function PromptBar(props: PromptBarProps): ReactNode;
}
declare module '@/components/rb/ThoughtLine' {
  export default function ThoughtLine(props: ThoughtLineProps): ReactNode;
}
declare module '@/components/rb/FolderFloat' {
  export default function FolderFloat(props: FolderFloatProps): ReactNode;
}
declare module '@/components/rb/SwipeToast' {
  export default function SwipeToast(props: SwipeToastProps): ReactNode;
}
declare module '@/components/rb/CallChip' {
  export default function CallChip(props: CallChipProps): ReactNode;
}
declare module '@/components/rb/StatusMark' {
  export default function StatusMark(props: StatusMarkProps): ReactNode;
}

export interface JellyRadioItem {
  value: string;
  label: ReactNode;
  icon?: ReactNode;
  disabled?: boolean;
}

export interface JellyRadioProps {
  items?: Array<string | JellyRadioItem>;
  value?: string;
  defaultValue?: string;
  onChange?: (value: string, index: number) => void;
  chipColor?: string;
  activeColor?: string;
  textColor?: string;
  activeTextColor?: string;
  size?: 'sm' | 'md' | 'lg';
  gap?: number;
  radius?: number;
  swell?: number;
  barge?: number;
  shrink?: number;
  jelly?: number;
  bounce?: number;
  stagger?: number;
  stiffness?: number;
  disabled?: boolean;
  ariaLabel?: string;
  className?: string;
}

export interface HoldButtonProps {
  children?: ReactNode;
  doneLabel?: ReactNode;
  icon?: ReactNode;
  doneIcon?: ReactNode;
  backgroundColor?: string;
  fillColor?: string;
  textColor?: string;
  fillTextColor?: string;
  size?: 'sm' | 'md' | 'lg';
  radius?: number;
  fillDirection?: 'right' | 'up';
  holdTime?: number;
  releaseTime?: number;
  pressScale?: number;
  wave?: boolean;
  waveAmplitude?: number;
  glow?: boolean;
  resetAfter?: number;
  disabled?: boolean;
  onHold?: () => void;
  onTap?: () => void;
  className?: string;
}

declare module '@/components/rb/JellyRadio' {
  export default function JellyRadio(props: JellyRadioProps): ReactNode;
}
declare module '@/components/rb/HoldButton' {
  export default function HoldButton(props: HoldButtonProps): ReactNode;
}

export interface SwarmCursorProps {
  children?: ReactNode;
  count?: number;
  size?: number;
  shape?: 'dot' | 'streak' | 'square';
  color?: string;
  accentColor?: string;
  spread?: number;
  speed?: number;
  swirl?: number;
  tail?: number;
  trail?: number;
  wander?: number;
  depth?: number;
  targets?: string;
  idle?: 'roam' | 'gather' | 'hide';
  clickEffect?: 'burst' | 'pulse' | 'none';
  hideCursor?: boolean;
  intro?: boolean;
  enabled?: boolean;
  lightMode?: boolean;
  dpr?: number;
  className?: string;
  style?: CSSProperties;
}

declare module '@/components/rb/SwarmCursor' {
  export default function SwarmCursor(props: SwarmCursorProps): ReactNode;
}

export interface LatticeLoaderProps {
  label?: string;
  doneLabel?: string;
  errorLabel?: string;
  status?: 'working' | 'done' | 'error';
  pattern?: string | { cells: Array<number | null>; loop?: number; scale?: number; lit?: number };
  grid?: 3 | 4;
  shape?: 'square' | 'round';
  color?: string;
  doneColor?: string;
  errorColor?: string;
  cellSize?: number;
  gap?: number;
  fontSize?: number;
  step?: number;
  idleOpacity?: number;
  glow?: boolean;
  glowColor?: string;
  showTimer?: boolean;
  elapsed?: number;
  className?: string;
  style?: CSSProperties;
}

declare module '@/components/rb/LatticeLoader' {
  export default function LatticeLoader(props: LatticeLoaderProps): ReactNode;
}
