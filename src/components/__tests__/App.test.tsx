import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import App from '../../App';

describe('VaultDesk Workbench UI & Compliance Integration', () => {
  it('renders advance AI disclosure, non-advice disclaimer, and executes full local flow with 0B PII leak', async () => {
    render(<App />);

    expect(
      await screen.findByText(/Firebase App Check|App Check: Needs \.env/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/Uses Chrome Gemini Nano \(On-Device\)/i)).toBeInTheDocument();
    expect(screen.getByText(/NOT legal, medical, or financial advice/i)).toBeInTheDocument();
    expect(screen.getByText(/Raw PII Sent: 0 B · Image Sent: 0 B/i)).toBeInTheDocument();

    // Load Freelance Contract sample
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

    // Run local triage (falls back cleanly to LOCAL_DETERMINISTIC_ONLY in jsdom)
    fireEvent.click(screen.getByRole('button', { name: /Run Local Redact & Triage/i }));

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /Contract \/ Legal Agreement/i }),
      ).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /MD Report/i })).toBeInTheDocument();
    });

    // Wipe Session clears memory cleanly
    fireEvent.click(screen.getByRole('button', { name: /Wipe Session/i }));
    expect(screen.getByText(/No triage or cloud audit run yet/i)).toBeInTheDocument();
  });

  it('loads synthetic Receipt PNG and passes local magic-byte validation', async () => {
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

  it('opens and closes the Privacy & AI Transparency modal', async () => {
    render(<App />);
    await screen.findByText(/App Check: Needs \.env/i);

    fireEvent.click(screen.getByRole('button', { name: /Privacy & AI Notice/i }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText(/Korea AI Basic Act Art\. 31/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Understood & Close/i }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
