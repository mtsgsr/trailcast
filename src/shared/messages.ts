import { isValidActionId, type ActionId } from './actions';

export interface ExecuteActionMessage {
  type: 'EXECUTE_ACTION';
  actionId: ActionId;
  linkUrl?: string;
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
