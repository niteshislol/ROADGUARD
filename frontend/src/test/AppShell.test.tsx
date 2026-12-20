import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { AppShell } from '@/app/AppShell';

describe('AppShell disclosure and navigation', () => {
  it('displays the mandatory demo environment banner and navigation routes', () => {
    render(
      <AppShell
        activeRoute="overview"
        onNavigate={vi.fn()}
        connectivityMode="online"
        pendingOutbox={2}
        onToggleConnectivity={vi.fn()}
        connectivityBusy={false}
        reducedMotion={false}
        onToggleReducedMotion={vi.fn()}
        apiOnline={true}
      >
        <div>Body Content</div>
      </AppShell>,
    );

    expect(
      screen.getByText(/DEMO ENVIRONMENT — synthetic telemetry; no live road devices connected/i),
    ).toBeInTheDocument();
    expect(screen.getByText('Live 3D Simulation')).toBeInTheDocument();
    expect(screen.getByText('Evidence Mode')).toBeInTheDocument();
    expect(screen.getByText(/Node Link: Online \(2 queued\)/i)).toBeInTheDocument();
  });
});
