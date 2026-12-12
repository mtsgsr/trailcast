import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { BlocklistManager } from './BlocklistManager';

describe('BlocklistManager', () => {
  it('shows a helpful empty state when no domains are excluded', () => {
    render(<BlocklistManager domains={[]} onChange={vi.fn()} />);

    expect(screen.getByRole('status')).toHaveTextContent(/no excluded sites/i);
  });

  it('normalizes and adds a valid domain', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();

    render(<BlocklistManager domains={['maps.google.com']} onChange={onChange} />);

    const input = screen.getByLabelText(/exclude domain/i);
    await user.type(input, 'https://www.Figma.com/design/123');
    await user.click(screen.getByRole('button', { name: /add site/i }));

    expect(onChange).toHaveBeenCalledWith(['maps.google.com', 'figma.com']);
  });

  it('rejects invalid or duplicate domain input with an error message', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();

    render(<BlocklistManager domains={['figma.com']} onChange={onChange} />);

    const input = screen.getByLabelText(/exclude domain/i);
    await user.type(input, 'not a domain!');
    await user.click(screen.getByRole('button', { name: /add site/i }));

    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent(/enter a valid domain/i);

    await user.clear(input);
    await user.type(input, 'figma.com');
    await user.click(screen.getByRole('button', { name: /add site/i }));

    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent(/already excluded/i);
  });

  it('removes a domain when its remove button is clicked', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();

    render(
      <BlocklistManager domains={['figma.com', 'maps.google.com']} onChange={onChange} />,
    );

    await user.click(screen.getByRole('button', { name: /remove figma\.com/i }));
    expect(onChange).toHaveBeenCalledWith(['maps.google.com']);
  });
});
