import { isValidActionId, type ActionId } from './actions';

export type ActionSource = 'stroke' | 'rocker' | 'wheel';

const VALID_ACTION_SOURCES = new Set<ActionSource>(['stroke', 'rocker', 'wheel']);

export interface ExecuteActionMessage {
  type: 'EXECUTE_ACTION';
  actionId: ActionId;
  linkUrl?: string;
  source?: ActionSource;
}

export interface GetTabUrlMessage {
  type: 'GET_TAB_URL';
}

export interface PingMessage {
  type: 'PING';
}

export interface PingAck {
  ok: true;
}

export interface ShowHudNoticeMessage {
  type: 'SHOW_HUD_NOTICE';
  badge: string;
  label: string;
}

export type TrailcastMessage = ExecuteActionMessage;

function isSafeWebUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Runtime type guard for messages arriving over `runtime.onMessage`.
 * Extension message buses deliver `unknown` payloads from arbitrary contexts,
 * so we narrow every field before dispatching tab/window actions.
 */
export function isTrailcastMessage(value: unknown): value is TrailcastMessage {
  if (typeof value !== 'object' || value === null) {
    return false;
  }

  const record = value as Record<string, unknown>;
  if (record.type !== 'EXECUTE_ACTION') {
    return false;
  }

  if (!isValidActionId(record.actionId)) {
    return false;
  }

  if (record.linkUrl !== undefined) {
    if (typeof record.linkUrl !== 'string' || !isSafeWebUrl(record.linkUrl)) {
      return false;
    }
  }

  if (record.source !== undefined) {
    if (
      typeof record.source !== 'string' ||
      !VALID_ACTION_SOURCES.has(record.source as ActionSource)
    ) {
      return false;
    }
  }

  return true;
}

export function isGetTabUrlMessage(value: unknown): value is GetTabUrlMessage {
  return (
    typeof value === 'object' &&
    value !== null &&
    (value as Record<string, unknown>).type === 'GET_TAB_URL'
  );
}

export function isPingMessage(value: unknown): value is PingMessage {
  return (
    typeof value === 'object' &&
    value !== null &&
    (value as Record<string, unknown>).type === 'PING'
  );
}

export function isPingAck(value: unknown): value is PingAck {
  return (
    typeof value === 'object' &&
    value !== null &&
    (value as Record<string, unknown>).ok === true
  );
}

export function isShowHudNoticeMessage(value: unknown): value is ShowHudNoticeMessage {
  if (typeof value !== 'object' || value === null) {
    return false;
  }

  const record = value as Record<string, unknown>;
  return (
    record.type === 'SHOW_HUD_NOTICE' &&
    typeof record.badge === 'string' &&
    typeof record.label === 'string'
  );
}
