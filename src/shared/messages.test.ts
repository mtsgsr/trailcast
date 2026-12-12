import { describe, expect, it } from 'vitest';
import {
  isGetTabUrlMessage,
  isPingAck,
  isPingMessage,
  isShowHudNoticeMessage,
  isTrailcastMessage,
} from './messages';

describe('isTrailcastMessage', () => {
  it('accepts valid EXECUTE_ACTION messages without linkUrl', () => {
    expect(isTrailcastMessage({ type: 'EXECUTE_ACTION', actionId: 'closeTab' })).toBe(true);
    expect(isTrailcastMessage({ type: 'EXECUTE_ACTION', actionId: 'zoomIn' })).toBe(true);
    expect(isTrailcastMessage({ type: 'EXECUTE_ACTION', actionId: 'zoomOut' })).toBe(true);
    expect(isTrailcastMessage({ type: 'EXECUTE_ACTION', actionId: 'zoomReset' })).toBe(true);
    expect(isTrailcastMessage({ type: 'EXECUTE_ACTION', actionId: 'closeWindow' })).toBe(true);
    expect(isTrailcastMessage({ type: 'EXECUTE_ACTION', actionId: 'toggleFullscreen' })).toBe(true);
  });

  it('accepts valid EXECUTE_ACTION messages with http or https linkUrl', () => {
    expect(
      isTrailcastMessage({
        type: 'EXECUTE_ACTION',
        actionId: 'openLinkInBackground',
        linkUrl: 'https://example.com/article',
      }),
    ).toBe(true);
    expect(
      isTrailcastMessage({
        type: 'EXECUTE_ACTION',
        actionId: 'openLinkInForeground',
        linkUrl: 'http://localhost:3000/test',
      }),
    ).toBe(true);
  });

  it('rejects null, primitives, unknown types, and invalid actionIds', () => {
    expect(isTrailcastMessage(null)).toBe(false);
    expect(isTrailcastMessage('closeTab')).toBe(false);
    expect(isTrailcastMessage({ type: 'OTHER', actionId: 'closeTab' })).toBe(false);
    expect(isTrailcastMessage({ type: 'EXECUTE_ACTION', actionId: 'hackBrowser' })).toBe(false);
  });

  it('accepts optional source values and rejects invalid source values', () => {
    expect(
      isTrailcastMessage({
        type: 'EXECUTE_ACTION',
        actionId: 'nextTab',
        source: 'wheel',
      }),
    ).toBe(true);
    expect(
      isTrailcastMessage({
        type: 'EXECUTE_ACTION',
        actionId: 'historyBack',
        source: 'rocker',
      }),
    ).toBe(true);
    expect(
      isTrailcastMessage({
        type: 'EXECUTE_ACTION',
        actionId: 'nextTab',
        source: 'touch',
      }),
    ).toBe(false);
    expect(
      isTrailcastMessage({
        type: 'EXECUTE_ACTION',
        actionId: 'nextTab',
        source: 42,
      }),
    ).toBe(false);
  });

  it('rejects non-string or unsafe linkUrl protocols like javascript:', () => {
    expect(
      isTrailcastMessage({
        type: 'EXECUTE_ACTION',
        actionId: 'openLinkInBackground',
        linkUrl: 123,
      }),
    ).toBe(false);
    expect(
      isTrailcastMessage({
        type: 'EXECUTE_ACTION',
        actionId: 'openLinkInBackground',
        linkUrl: 'javascript:alert(1)',
      }),
    ).toBe(false);
  });
});

describe('isGetTabUrlMessage', () => {
  it('accepts GET_TAB_URL messages and rejects invalid payloads', () => {
    expect(isGetTabUrlMessage({ type: 'GET_TAB_URL' })).toBe(true);
    expect(isGetTabUrlMessage({ type: 'EXECUTE_ACTION', actionId: 'closeTab' })).toBe(false);
    expect(isGetTabUrlMessage(null)).toBe(false);
  });
});

describe('PING handshake type guards', () => {
  it('accepts valid PING messages and rejects invalid payloads', () => {
    expect(isPingMessage({ type: 'PING' })).toBe(true);
    expect(isPingMessage({ type: 'GET_TAB_URL' })).toBe(false);
    expect(isPingMessage(null)).toBe(false);
    expect(isPingMessage('PING')).toBe(false);
  });

  it('accepts valid PING acknowledgements and rejects invalid shapes', () => {
    expect(isPingAck({ ok: true })).toBe(true);
    expect(isPingAck({ ok: false })).toBe(false);
    expect(isPingAck({ ok: 'true' })).toBe(false);
    expect(isPingAck(null)).toBe(false);
    expect(isPingAck(true)).toBe(false);
  });

  it('accepts valid SHOW_HUD_NOTICE messages and rejects malformed payloads', () => {
    expect(
      isShowHudNoticeMessage({
        type: 'SHOW_HUD_NOTICE',
        badge: 'Paused',
        label: 'Paused on excalidraw.com',
      }),
    ).toBe(true);
    expect(isShowHudNoticeMessage({ type: 'SHOW_HUD_NOTICE', badge: 123, label: 'ok' })).toBe(
      false,
    );
    expect(isShowHudNoticeMessage({ type: 'PING' })).toBe(false);
    expect(isShowHudNoticeMessage(null)).toBe(false);
  });
});
