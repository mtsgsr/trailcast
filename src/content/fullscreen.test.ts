import { afterEach, describe, expect, it, vi } from 'vitest';
import { findFullscreenVideoAction, tryToggleElementFullscreen } from './fullscreen';

function mockRect(el: Element, rect: Partial<DOMRect>): void {
  Object.defineProperty(el, 'getBoundingClientRect', {
    configurable: true,
    value: () =>
      ({
        left: 0,
        top: 0,
        right: 640,
        bottom: 360,
        width: 640,
        height: 360,
        x: 0,
        y: 0,
        toJSON: () => ({}),
        ...rect,
      }) as DOMRect,
  });
}

function makeReadyVideo(options: { controls?: boolean; width?: number; height?: number } = {}): HTMLVideoElement {
  const { controls = false, width = 640, height = 360 } = options;
  const video = document.createElement('video');
  video.controls = controls;
  video.setAttribute('src', 'https://example.com/video.mp4');
  mockRect(video, { left: 20, top: 20, right: 20 + width, bottom: 20 + height, width, height });
  return video;
}

describe('fullscreen helpers', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = '';
    Object.defineProperty(document, 'fullscreenElement', { configurable: true, value: null });
    Object.defineProperty(document, 'fullscreenEnabled', { configurable: true, value: true });
    delete (document as unknown as Record<string, unknown>).elementsFromPoint;
    delete (document as unknown as Record<string, unknown>).exitFullscreen;
  });

  it('exits element fullscreen when document.fullscreenElement is active', () => {
    const activeVideo = document.createElement('video');
    const exitFullscreen = vi.fn().mockResolvedValue(undefined);
    const onFallback = vi.fn();

    Object.defineProperty(document, 'fullscreenElement', {
      configurable: true,
      value: activeVideo,
    });
    Object.defineProperty(document, 'exitFullscreen', {
      configurable: true,
      value: exitFullscreen,
    });

    const handled = tryToggleElementFullscreen(10, 10, document.body, onFallback);

    expect(handled).toBe(true);
    expect(exitFullscreen).toHaveBeenCalledTimes(1);
    expect(onFallback).not.toHaveBeenCalled();
  });

  it('fullscreens a native-controls <video> found behind a transparent overlay', () => {
    const video = makeReadyVideo({ controls: true });
    const overlay = document.createElement('div');
    document.body.append(video, overlay);

    Object.defineProperty(document, 'elementsFromPoint', {
      configurable: true,
      value: () => [overlay, video, document.body],
    });
    const requestFullscreen = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(video, 'requestFullscreen', {
      configurable: true,
      value: requestFullscreen,
    });

    const onFallback = vi.fn();
    const handled = tryToggleElementFullscreen(100, 100, overlay, onFallback);

    expect(handled).toBe(true);
    expect(requestFullscreen).toHaveBeenCalledTimes(1);
    expect(onFallback).not.toHaveBeenCalled();
  });

  it('clicks the inner player fullscreen button instead of fullscreening a fixed outer YouTube wrapper', () => {
    const outerWrapper = document.createElement('div');
    outerWrapper.id = 'player-container-outer';
    mockRect(outerWrapper, { left: 20, top: 20, right: 660, bottom: 380, width: 640, height: 360 });
    const outerFullscreen = vi.fn();
    Object.defineProperty(outerWrapper, 'requestFullscreen', {
      configurable: true,
      value: outerFullscreen,
    });

    const moviePlayer = document.createElement('div');
    moviePlayer.id = 'movie_player';
    mockRect(moviePlayer, { left: 20, top: 20, right: 660, bottom: 380, width: 640, height: 360 });

    const miniplayerBtn = document.createElement('button');
    miniplayerBtn.className = 'ytp-miniplayer-button';
    miniplayerBtn.setAttribute('aria-label', 'Miniplayer');

    const theaterBtn = document.createElement('button');
    theaterBtn.className = 'ytp-size-button';
    theaterBtn.setAttribute('aria-label', 'Theater mode');

    const fsBtn = document.createElement('button');
    fsBtn.className = 'ytp-fullscreen-button ytp-button';
    fsBtn.setAttribute('aria-label', 'Full screen');
    const fsClick = vi.fn();
    fsBtn.addEventListener('click', fsClick);

    const clickShield = document.createElement('div');
    const video = makeReadyVideo({ controls: false });
    const videoFullscreen = vi.fn();
    Object.defineProperty(video, 'requestFullscreen', {
      configurable: true,
      value: videoFullscreen,
    });

    moviePlayer.append(video, miniplayerBtn, theaterBtn, fsBtn, clickShield);
    outerWrapper.appendChild(moviePlayer);
    document.body.appendChild(outerWrapper);

    Object.defineProperty(document, 'elementsFromPoint', {
      configurable: true,
      value: () => [clickShield, video, moviePlayer, outerWrapper, document.body],
    });

    const onFallback = vi.fn();
    const handled = tryToggleElementFullscreen(100, 100, clickShield, onFallback);

    expect(handled).toBe(true);
    expect(fsClick).toHaveBeenCalledTimes(1);
    expect(outerFullscreen).not.toHaveBeenCalled();
    expect(videoFullscreen).not.toHaveBeenCalled();
    expect(onFallback).not.toHaveBeenCalled();
  });

  it('clicks localized fullscreen buttons in auto-hidden controls while skipping display:none buttons', () => {
    const player = document.createElement('div');
    mockRect(player, { left: 20, top: 20, right: 660, bottom: 380, width: 640, height: 360 });

    const hiddenControlsBtn = document.createElement('button');
    hiddenControlsBtn.style.display = 'none';
    hiddenControlsBtn.setAttribute('aria-label', 'Full screen');
    const hiddenClick = vi.fn();
    hiddenControlsBtn.addEventListener('click', hiddenClick);

    const autoHiddenBar = document.createElement('div');
    autoHiddenBar.style.opacity = '0';
    const localizedBtn = document.createElement('button');
    localizedBtn.setAttribute('aria-label', 'Tela cheia (f)');
    const localizedClick = vi.fn();
    localizedBtn.addEventListener('click', localizedClick);
    autoHiddenBar.appendChild(localizedBtn);

    const video = makeReadyVideo({ controls: false });
    player.append(video, hiddenControlsBtn, autoHiddenBar);
    document.body.appendChild(player);

    Object.defineProperty(document, 'elementsFromPoint', {
      configurable: true,
      value: () => [video, player, document.body],
    });

    const handled = tryToggleElementFullscreen(100, 100, video, vi.fn());

    expect(handled).toBe(true);
    expect(hiddenClick).not.toHaveBeenCalled();
    expect(localizedClick).toHaveBeenCalledTimes(1);
  });

  it('falls back to video.requestFullscreen directly when a custom player has no fullscreen button', () => {
    const outerWrapper = document.createElement('div');
    mockRect(outerWrapper, { left: 20, top: 20, right: 660, bottom: 380, width: 640, height: 360 });

    const playButton = document.createElement('button');
    playButton.setAttribute('aria-label', 'Play');
    const video = makeReadyVideo({ controls: false });
    const videoFullscreen = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(video, 'requestFullscreen', {
      configurable: true,
      value: videoFullscreen,
    });

    outerWrapper.append(video, playButton);
    document.body.appendChild(outerWrapper);

    Object.defineProperty(document, 'elementsFromPoint', {
      configurable: true,
      value: () => [video, outerWrapper, document.body],
    });

    const action = findFullscreenVideoAction(100, 100, video);
    expect(action).toEqual({ type: 'video', video });

    expect(tryToggleElementFullscreen(100, 100, video, vi.fn())).toBe(true);
    expect(videoFullscreen).toHaveBeenCalledTimes(1);
  });

  it('pierces open shadow DOM to locate an embedded player fullscreen button', () => {
    const host = document.createElement('div');
    mockRect(host, { left: 20, top: 20, right: 660, bottom: 380, width: 640, height: 360 });
    const shadow = host.attachShadow({ mode: 'open' });

    const player = document.createElement('div');
    mockRect(player, { left: 20, top: 20, right: 660, bottom: 380, width: 640, height: 360 });
    const video = makeReadyVideo({ controls: false });
    const fsBtn = document.createElement('button');
    fsBtn.setAttribute('data-testid', 'fullscreen-button');
    player.append(video, fsBtn);
    shadow.appendChild(player);
    document.body.appendChild(host);

    Object.defineProperty(document, 'elementsFromPoint', {
      configurable: true,
      value: () => [host, document.body],
    });
    Object.defineProperty(shadow, 'elementsFromPoint', {
      configurable: true,
      value: () => [video, player],
    });

    const action = findFullscreenVideoAction(100, 100, host);
    expect(action).toEqual({ type: 'button', button: fsBtn });
  });

  it('ignores tiny or hidden videos and falls back to browser fullscreen', () => {
    const tinyVideo = makeReadyVideo({ controls: true, width: 48, height: 48 });
    const hiddenVideo = makeReadyVideo({ controls: true });
    hiddenVideo.style.display = 'none';
    document.body.append(tinyVideo, hiddenVideo);

    Object.defineProperty(document, 'elementsFromPoint', {
      configurable: true,
      value: () => [tinyVideo, hiddenVideo, document.body],
    });

    const onFallback = vi.fn();
    const handled = tryToggleElementFullscreen(50, 50, tinyVideo, onFallback);

    expect(handled).toBe(false);
    expect(onFallback).toHaveBeenCalledTimes(1);
  });

  it('falls back to browser fullscreen when requestFullscreen rejects or page disables fullscreen', async () => {
    const video = makeReadyVideo({ controls: true });
    document.body.appendChild(video);
    Object.defineProperty(document, 'elementsFromPoint', {
      configurable: true,
      value: () => [video, document.body],
    });

    Object.defineProperty(document, 'fullscreenEnabled', { configurable: true, value: false });
    const blockedFallback = vi.fn();
    expect(tryToggleElementFullscreen(100, 100, video, blockedFallback)).toBe(false);
    expect(blockedFallback).toHaveBeenCalledTimes(1);

    Object.defineProperty(document, 'fullscreenEnabled', { configurable: true, value: true });
    Object.defineProperty(video, 'requestFullscreen', {
      configurable: true,
      value: vi.fn().mockRejectedValue(new Error('Permission denied')),
    });
    const rejectFallback = vi.fn();
    expect(tryToggleElementFullscreen(100, 100, video, rejectFallback)).toBe(true);
    await vi.waitFor(() => {
      expect(rejectFallback).toHaveBeenCalledTimes(1);
    });
  });
});
