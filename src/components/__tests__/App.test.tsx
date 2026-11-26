import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import App from '../../App';

describe('VaultDesk Workbench UI & Compliance Integration', () => {
  it('renders guided quick-start, live AI pipeline bar, and executes full local flow with 0B PII leak', async () => {
    render(<App />);

    expect(
      await screen.findByText(/Firebase App Check|App Check: Needs \.env/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/Uses Chrome Gemini Nano \(On-Device\)/i)).toBeInTheDocument();
    expect(screen.getByText(/NOT legal, medical, or financial advice/i)).toBeInTheDocument();
    expect(screen.getByText(/Raw PII Sent: 0 B · Image Sent: 0 B/i)).toBeInTheDocument();
    expect(
      screen.getByText(/Analyze sensitive documents with AI — without leaking private data/i),
    ).toBeInTheDocument();

    // Load Freelance Contract sample from guided Quick Start
    fireEvent.click(screen.getByRole('button', { name: /Freelance Contract/i }));

    await waitFor(() => {
      expect(screen.getByText(/redaction\(s\) active/i)).toBeInTheDocument();
    });

    // Apply manual redaction override via suggested chip and verify Side-by-Side Diff view
    fireEvent.click(screen.getByRole('button', { name: /Mask "Project Borealis"/i }));
    expect(screen.getAllByText(/\[CUSTOM_1\]/).length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: /Side-by-Side/i }));
    expect(screen.getByText(/Local Raw \(Stays in Browser\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Sanitized Outbound \(0 B Raw PII\)/i)).toBeInTheDocument();

    // Run local triage and confirm Live AI Pipeline Trace renders clearly
    fireEvent.click(screen.getByRole('button', { name: /Run Local Redact & Triage/i }));

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /Contract \/ Legal Agreement/i }),
      ).toBeInTheDocument();
      expect(screen.getByText(/Live AI Pipeline Trace/i)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /MD Report/i })).toBeInTheDocument();
    });

    // Wipe Session returns cleanly to Quick Start with 0 retained data
    fireEvent.click(screen.getByRole('button', { name: /Wipe Session/i }));
    expect(
      screen.getByText(/Analyze sensitive documents with AI — without leaking private data/i),
    ).toBeInTheDocument();
  });

  it('loads synthetic Receipt PNG from quick-start and passes local magic-byte validation', async () => {
    render(<App />);
    await screen.findByText(/App Check: Needs \.env/i);

    fireEvent.click(screen.getByRole('button', { name: /Receipt PNG/i }));

    await waitFor(() => {
      expect(screen.getByText('synthetic-receipt-demo.png')).toBeInTheDocument();
      expect(screen.getByText(/Held locally \(0 B sent to cloud\)/i)).toBeInTheDocument();
      expect(
        screen.getByAltText(/Local preview of synthetic-receipt-demo\.png/i),
      ).toBeInTheDocument();
    });
  });

  it('opens AI setup guide and Privacy & AI Transparency modal', async () => {
    render(<App />);
    await screen.findByText(/App Check: Needs \.env/i);

    fireEvent.click(screen.getByRole('button', { name: /How to enable Live AI engines/i }));
    expect(screen.getByText(/Gemma 4 for Built-in AI/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Privacy & AI Notice/i }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText(/Korea AI Basic Act Art\. 31/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Understood & Close/i }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
