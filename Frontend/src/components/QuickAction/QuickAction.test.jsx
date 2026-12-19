import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import QuickAction from './QuickAction.jsx';

describe('QuickAction', () => {
  it('calls onClick', () => {
    const onClick = vi.fn();
    render(<QuickAction icon="list" title="Queue" description="d" onClick={onClick} />);
    fireEvent.click(screen.getByRole('button', { name: /Queue/ }));
    expect(onClick).toHaveBeenCalled();
  });

  it('renders a link when given an href', () => {
    render(<MemoryRouter><QuickAction icon="list" title="Queue" description="d" href="/reception" /></MemoryRouter>);
    expect(screen.getByRole('link', { name: /Queue/ })).toHaveAttribute('href', '/reception');
  });

  it('cannot be clicked or focused when disabled', () => {
    const onClick = vi.fn();
    render(<QuickAction icon="list" title="Queue" description="d" onClick={onClick} disabled />);
    const el = screen.getByText('Queue').closest('[aria-disabled]');
    fireEvent.click(el);
    expect(onClick).not.toHaveBeenCalled();
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.queryByRole('link')).toBeNull();
    expect(el).not.toHaveAttribute('tabindex', '0');
    expect(el.textContent).not.toContain('→');
  });
});
