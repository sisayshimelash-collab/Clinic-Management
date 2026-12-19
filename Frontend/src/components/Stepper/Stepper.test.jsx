import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import Stepper from './Stepper.jsx';

describe('Stepper', () => {
  it('shows four steps and marks the current one', () => {
    render(<Stepper status="called" />);
    expect(screen.getAllByRole('listitem')).toHaveLength(4);
    expect(screen.getByText('Called').closest('li')).toHaveAttribute('aria-current', 'step');
  });

  it('shows only the first two muted steps and a pill when skipped', () => {
    render(<Stepper status="skipped" />);
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    expect(screen.getByText('Skipped')).toBeInTheDocument();
    expect(document.querySelector('[aria-current="step"]')).toBeNull();
  });

  it('shows a pill when cancelled', () => {
    render(<Stepper status="cancelled" />);
    expect(screen.getByText('Cancelled')).toBeInTheDocument();
  });
});
