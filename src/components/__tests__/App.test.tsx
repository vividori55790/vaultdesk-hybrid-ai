import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import App from '../../App';

describe('VaultDesk Workbench UI & Compliance Integration', () => {
  it('renders guided quick-start, live AI pipeline bar, and executes 1-screen-1-focus stepper flow with 0B PII leak', async () => {
    render(<App />);

    expect(
      await screen.findByText(/Firebase App Check|App Check: Needs \.env/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/Uses Chrome Gemini Nano \(On-Device\)/i)).toBeInTheDocument();
    expect(screen.getByText(/NOT legal, medical, or financial advice/i)).toBeInTheDocument();
    expect(screen.getByText(/Raw PII Sent: 0 B · Image Sent: 0 B/i)).toBeInTheDocument();
    expect(screen.getByText(/without leaking private data/i)).toBeInTheDocument();

    // First-use Privacy Notice & AI Transparency consent gate appears before entering workspace
    expect(screen.getByText(/By using this service, you agree to our/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Start Analyzing a Document/i }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: /Privacy Notice, AI Transparency & Governance/i }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Agree & Continue/i }));

    expect(screen.getByRole('tab', { name: /1\. Document/i })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(screen.getByRole('region', { name: /Upload file dropzone/i })).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();

    // Drag-and-drop OR click a sample card to open the Document Editor
    fireEvent.click(screen.getByRole('button', { name: /Freelance Contract/i }));
    expect(screen.getByRole('textbox')).toBeInTheDocument();

    // Step 1 clearly separates Local Direct (1 -> 3, 0 B network) from Cloud via mandatory Step 2 Firewall
    expect(screen.getByRole('button', { name: /Run Local AI Now \(1 → 3\)/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Use Cloud AI → Step 2 Firewall/i })).toBeInTheDocument();

    // Enter Step 2 (Cloud Firewall) via the Cloud Firewall button
    fireEvent.click(screen.getByRole('button', { name: /Use Cloud AI → Step 2 Firewall/i }));

    expect(screen.getByText(/redaction\(s\) active/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Privacy Boundary Indicator/i)).toBeInTheDocument();

    // Apply manual redaction override via suggested chip and verify Side-by-Side Diff view
    fireEvent.click(screen.getByRole('button', { name: /Mask "Project Borealis"/i }));
    expect(screen.getAllByText(/\[CUSTOM_1\]/).length).toBeGreaterThan(0);

    // Verify tactile inline redaction bar is interactive
    const customBars = screen.getAllByRole('button', { name: /Toggle redaction for \[CUSTOM_1\]/i });
    expect(customBars.length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: /Side-by-Side/i }));
    expect(screen.getByText(/Local Raw \(Stays in Browser\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Sanitized Outbound \(0 B Raw PII\)/i)).toBeInTheDocument();

    // Run local triage and confirm auto-advance to Step 3 (AI Audit) + Live AI Pipeline Trace
    fireEvent.click(screen.getByRole('button', { name: /Run Local Redact & Triage/i }));

    await waitFor(() => {
      expect(screen.getByRole('tab', { name: /3\. AI Audit/i })).toHaveAttribute(
        'aria-selected',
        'true',
      );
      expect(
        screen.getByRole('heading', { name: /Contract \/ Legal Agreement/i }),
      ).toBeInTheDocument();
      expect(screen.getByText(/Live AI Pipeline Trace/i)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /MD Report/i })).toBeInTheDocument();
    });

    // Wipe Session returns cleanly to Quick Start with 0 retained data
    fireEvent.click(screen.getByRole('button', { name: /Wipe Session/i }));
    expect(screen.getByText(/without leaking private data/i)).toBeInTheDocument();
  }, 15000);

  it('loads synthetic Receipt PNG from quick-start and passes local magic-byte validation', async () => {
    render(<App />);
    await screen.findByText(/App Check: Needs \.env/i);

    fireEvent.click(screen.getByRole('button', { name: /Start Analyzing a Document/i }));
    fireEvent.click(screen.getByRole('button', { name: /Agree & Continue/i }));
    fireEvent.click(screen.getByRole('button', { name: /Receipt PNG/i }));

    await waitFor(
      () => {
        expect(screen.getByText('synthetic-receipt-demo.png')).toBeInTheDocument();
        expect(screen.getByText(/Held locally \(0 B sent to cloud\)/i)).toBeInTheDocument();
        expect(
          screen.getByAltText(/Local preview of synthetic-receipt-demo\.png/i),
        ).toBeInTheDocument();
      },
      { timeout: 4000 },
    );
  });

  it('opens AI setup guide, toggles in-memory studio audio mute, and opens Privacy & AI Transparency modal', async () => {
    render(<App />);
    await screen.findByText(/App Check: Needs \.env/i);

    const soundBtn = screen.getByRole('button', { name: /Sound On/i });
    expect(soundBtn).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(soundBtn);
    expect(screen.getByRole('button', { name: /Muted/i })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: /Muted/i }));
    expect(screen.getByRole('button', { name: /Sound On/i })).toHaveAttribute(
      'aria-pressed',
      'false',
    );

    fireEvent.click(screen.getByRole('button', { name: /How to enable Live AI engines/i }));
    expect(screen.getByText(/Gemma 4 for Built-in AI/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Privacy & AI Notice/i }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText(/Korea AI Basic Act Art\. 31/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Understood & Close/i }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
