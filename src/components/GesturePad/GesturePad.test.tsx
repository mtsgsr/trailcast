import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS } from '../../shared/defaults';
import { GesturePad } from './GesturePad';

function dispatchPointer(
  target: Element,
  type: 'pointerdown' | 'pointermove' | 'pointerup',
  init: MouseEventInit,
): void {
  fireEvent(target, new MouseEvent(type, { bubbles: true, cancelable: true, ...init }));
}

function RecordModalWrapper() {
  const [seq, setSeq] = useState('');
  const conflictActionLabel = seq === 'L' ? 'Back' : null;

  return (
    <GesturePad
      mode="record"
      initialSequence=""
      settings={DEFAULT_SETTINGS}
      conflictActionLabel={conflictActionLabel}
      onSequenceChange={setSeq}
      onApply={vi.fn()}
      onCancel={vi.fn()}
    />
  );
}

describe('GesturePad', () => {
  it('supports keyboard direction entry, backspace, clear, and apply in record mode', async () => {
    const user = userEvent.setup();
    const onApply = vi.fn();

    render(
      <GesturePad
        mode="record"
        initialSequence=""
        settings={DEFAULT_SETTINGS}
        onApply={onApply}
        onCancel={vi.fn()}
      />,
    );

    await user.click(screen.getByRole('button', { name: /add down/i }));
    await user.click(screen.getByRole('button', { name: /add right/i }));
    await user.click(screen.getByRole('button', { name: /add up/i }));

    expect(screen.getByTestId('recorded-sequence')).toHaveTextContent('↓ → ↑');

    await user.click(screen.getByRole('button', { name: /remove last direction/i }));
    expect(screen.getByTestId('recorded-sequence')).toHaveTextContent('↓ →');

    await user.click(screen.getByRole('button', { name: /save gesture/i }));
    expect(onApply).toHaveBeenCalledWith('DR');
  });

  it('clears the recorded sequence when Clear is clicked', async () => {
    const user = userEvent.setup();

    render(
      <GesturePad
        mode="record"
        initialSequence="LR"
        settings={DEFAULT_SETTINGS}
        onApply={vi.fn()}
        onCancel={vi.fn()}
      />,
    );

    expect(screen.getByTestId('recorded-sequence')).toHaveTextContent('← →');
    await user.click(screen.getByRole('button', { name: /clear/i }));
    expect(screen.getByTestId('recorded-sequence')).toHaveTextContent(/draw or click/i);
  });

  it('does not inject phantom vertical directions when conflict banner shifts the canvas', () => {
    render(<RecordModalWrapper />);

    const canvas = screen.getByLabelText('Draw gesture pad') as HTMLCanvasElement;
    vi.spyOn(canvas, 'getBoundingClientRect').mockImplementation(() => {
      const hasConflict = Boolean(screen.queryByText(/already assigned to/i));
      const top = hasConflict ? 272 : 300;
      return {
        x: 100,
        y: top,
        top,
        left: 100,
        width: 400,
        height: 176,
        right: 500,
        bottom: top + 176,
        toJSON: () => ({}),
      } as DOMRect;
    });

    dispatchPointer(canvas, 'pointerdown', { button: 0, buttons: 1, clientX: 200, clientY: 380 });
    dispatchPointer(canvas, 'pointermove', { buttons: 1, clientX: 175, clientY: 380 });
    dispatchPointer(canvas, 'pointermove', { buttons: 1, clientX: 150, clientY: 380 });
    dispatchPointer(canvas, 'pointermove', { buttons: 1, clientX: 125, clientY: 380 });
    dispatchPointer(canvas, 'pointermove', { buttons: 1, clientX: 100, clientY: 380 });
    dispatchPointer(canvas, 'pointerup', { button: 0, buttons: 0, clientX: 100, clientY: 380 });

    expect(screen.getByTestId('recorded-sequence').textContent?.trim()).toBe('←');
  });

  it('stops recording if pointermove arrives with no mouse buttons pressed', () => {
    render(
      <GesturePad
        mode="record"
        initialSequence=""
        settings={DEFAULT_SETTINGS}
        onApply={vi.fn()}
        onCancel={vi.fn()}
      />,
    );

    const canvas = screen.getByLabelText('Draw gesture pad') as HTMLCanvasElement;
    vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue({
      x: 100,
      y: 300,
      top: 300,
      left: 100,
      width: 400,
      height: 176,
      right: 500,
      bottom: 476,
      toJSON: () => ({}),
    } as DOMRect);

    dispatchPointer(canvas, 'pointerdown', { button: 0, buttons: 1, clientX: 200, clientY: 380 });
    dispatchPointer(canvas, 'pointermove', { buttons: 1, clientX: 160, clientY: 380 });
    // Mouse button was released outside without pointerup; next move has buttons: 0
    dispatchPointer(canvas, 'pointermove', { buttons: 0, clientX: 160, clientY: 440 });

    expect(screen.getByTestId('recorded-sequence').textContent?.trim()).toBe('←');
  });

  it('clears an existing initialSequence immediately when starting a new stroke', () => {
    render(
      <GesturePad
        mode="record"
        initialSequence="DR"
        settings={DEFAULT_SETTINGS}
        onApply={vi.fn()}
        onCancel={vi.fn()}
      />,
    );

    expect(screen.getByTestId('recorded-sequence')).toHaveTextContent('↓ →');

    const canvas = screen.getByLabelText('Draw gesture pad');
    dispatchPointer(canvas, 'pointerdown', { button: 0, buttons: 1, clientX: 200, clientY: 380 });

    expect(screen.getByTestId('recorded-sequence')).toHaveTextContent(/draw or click/i);
  });

  it('records gestures dragged with the middle mouse button', () => {
    render(
      <GesturePad
        mode="record"
        initialSequence=""
        settings={DEFAULT_SETTINGS}
        onApply={vi.fn()}
        onCancel={vi.fn()}
      />,
    );

    const canvas = screen.getByLabelText('Draw gesture pad') as HTMLCanvasElement;
    vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue({
      x: 100,
      y: 300,
      top: 300,
      left: 100,
      width: 400,
      height: 176,
      right: 500,
      bottom: 476,
      toJSON: () => ({}),
    } as DOMRect);

    dispatchPointer(canvas, 'pointerdown', { button: 1, buttons: 4, clientX: 200, clientY: 380 });
    dispatchPointer(canvas, 'pointermove', { buttons: 4, clientX: 260, clientY: 380 });
    dispatchPointer(canvas, 'pointermove', { buttons: 4, clientX: 260, clientY: 320 });
    dispatchPointer(canvas, 'pointerup', { button: 1, buttons: 0, clientX: 260, clientY: 320 });

    expect(screen.getByTestId('recorded-sequence').textContent?.trim()).toBe('→ ↑');
  });

  it('shows cancel cue for valid unassigned prefix sequences in sandbox mode', () => {
    render(
      <GesturePad
        mode="sandbox"
        settings={{ ...DEFAULT_SETTINGS, bindings: { RU: 'newTab' }, linkBindings: {} }}
      />,
    );

    const canvas = screen.getByLabelText('Test mouse gesture sandbox pad') as HTMLCanvasElement;
    vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue({
      x: 100,
      y: 300,
      top: 300,
      left: 100,
      width: 400,
      height: 176,
      right: 500,
      bottom: 476,
      toJSON: () => ({}),
    } as DOMRect);

    dispatchPointer(canvas, 'pointerdown', { button: 2, buttons: 2, clientX: 200, clientY: 380 });
    dispatchPointer(canvas, 'pointermove', { buttons: 2, clientX: 260, clientY: 380 });

    const padHud = screen.getByTestId('pad-hud');
    expect(padHud).toHaveTextContent('Unassigned · release to cancel');
    expect(padHud.querySelector('svg[role="img"][aria-label="→"]')).not.toBeNull();
  });

  it('switches immediately to × on dead-end sequences in sandbox mode', () => {
    render(
      <GesturePad
        mode="sandbox"
        settings={{ ...DEFAULT_SETTINGS, bindings: {}, linkBindings: {} }}
      />,
    );

    const canvas = screen.getByLabelText('Test mouse gesture sandbox pad') as HTMLCanvasElement;
    vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue({
      x: 100,
      y: 300,
      top: 300,
      left: 100,
      width: 400,
      height: 176,
      right: 500,
      bottom: 476,
      toJSON: () => ({}),
    } as DOMRect);

    dispatchPointer(canvas, 'pointerdown', { button: 2, buttons: 2, clientX: 200, clientY: 380 });
    dispatchPointer(canvas, 'pointermove', { buttons: 2, clientX: 260, clientY: 380 });

    const padHud = screen.getByTestId('pad-hud');
    expect(padHud).toHaveTextContent('No matching gesture · release to cancel');
    expect(padHud).toHaveTextContent('×');
  });

  it('renders the preview HUD in a dedicated bar outside the drawing canvas box', () => {
    render(<GesturePad mode="sandbox" settings={DEFAULT_SETTINGS} />);

    const canvas = screen.getByLabelText('Test mouse gesture sandbox pad') as HTMLCanvasElement;
    vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue({
      x: 100,
      y: 300,
      top: 300,
      left: 100,
      width: 400,
      height: 208,
      right: 500,
      bottom: 508,
      toJSON: () => ({}),
    } as DOMRect);

    dispatchPointer(canvas, 'pointerdown', { button: 2, buttons: 2, clientX: 200, clientY: 400 });
    dispatchPointer(canvas, 'pointermove', { buttons: 2, clientX: 260, clientY: 400 });

    const padHud = screen.getByTestId('pad-hud');
    const previewBar = screen.getByTestId('pad-preview-bar');
    expect(canvas.parentElement?.contains(padHud)).toBe(false);
    expect(previewBar.contains(padHud)).toBe(true);
  });

  it('shows invalid-gesture feedback in sandbox mode after exceeding 8 directions', () => {
    render(
      <GesturePad
        mode="sandbox"
        settings={{ ...DEFAULT_SETTINGS, bindings: { RDRDRDRD: 'newTab' }, linkBindings: {} }}
      />,
    );

    const canvas = screen.getByLabelText('Test mouse gesture sandbox pad') as HTMLCanvasElement;
    vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue({
      x: 100,
      y: 300,
      top: 300,
      left: 100,
      width: 400,
      height: 208,
      right: 500,
      bottom: 508,
      toJSON: () => ({}),
    } as DOMRect);

    let x = 200;
    let y = 400;
    dispatchPointer(canvas, 'pointerdown', { button: 2, buttons: 2, clientX: x, clientY: y });
    for (let i = 0; i < 9; i++) {
      x += i % 2 === 0 ? 40 : 0;
      y += i % 2 === 1 ? 40 : 0;
      dispatchPointer(canvas, 'pointermove', { buttons: 2, clientX: x, clientY: y });
    }

    const padHud = screen.getByTestId('pad-hud');
    expect(padHud).toHaveTextContent('Invalid gesture (release to cancel)');
    expect(padHud).toHaveTextContent('×');
  });
});
