/**
 * Restrained Acoustic Web Audio Engine for VaultDesk Studio.
 * Strictly ephemeral in-memory state — zero persistent browser storage.
 * All tones are low-pass filtered with peak gain <= 0.05 and respect mute + prefers-reduced-motion.
 */

let mutedInMemory = false;
let sharedAudioContext: AudioContext | null = null;

function isReducedMotionPreferred(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined' || mutedInMemory || isReducedMotionPreferred()) {
    return null;
  }

  const AudioCtx =
    window.AudioContext ??
    (window as unknown as { readonly webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;

  if (typeof AudioCtx !== 'function') {
    return null;
  }

  try {
    if (sharedAudioContext === null) {
      sharedAudioContext = new AudioCtx();
    }
    if (sharedAudioContext.state === 'suspended') {
      void sharedAudioContext.resume().catch((err: unknown) => {
        console.debug('[VaultDesk audio resume skipped]', err);
      });
    }
    return sharedAudioContext;
  } catch (err: unknown) {
    console.debug('[VaultDesk audio init skipped]', err);
    return null;
  }
}

function triggerAcousticTone(options: {
  readonly freqStart: number;
  readonly freqEnd: number;
  readonly durationSec: number;
  readonly peakGain: number;
  readonly cutoffHz: number;
  readonly type: OscillatorType;
  readonly delaySec?: number;
}): void {
  const ctx = getAudioContext();
  if (ctx === null) {
    return;
  }

  try {
    const safeGain = Math.min(0.05, Math.max(0.002, options.peakGain));
    const startTime = ctx.currentTime + (options.delaySec ?? 0);
    const stopTime = startTime + options.durationSec;

    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = options.type;
    osc.frequency.setValueAtTime(options.freqStart, startTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, options.freqEnd), stopTime);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(options.cutoffHz, startTime);
    filter.Q.setValueAtTime(0.7, startTime);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(safeGain, startTime + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, stopTime);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    osc.start(startTime);
    osc.stop(stopTime + 0.01);
  } catch (err: unknown) {
    console.debug('[VaultDesk audio playback skipped]', err);
  }
}

export function isStudioSoundMuted(): boolean {
  return mutedInMemory;
}

export function setStudioSoundMuted(muted: boolean): void {
  mutedInMemory = muted;
}

/**
 * Tactile mechanical ink-stamp click for redaction bar toggles & manual mask additions.
 */
export function playRedactionClick(masked = true): void {
  triggerAcousticTone({
    freqStart: masked ? 320 : 440,
    freqEnd: masked ? 150 : 260,
    durationSec: 0.045,
    peakGain: 0.036,
    cutoffHz: 1400,
    type: 'triangle',
  });
}

/**
 * Soft archival paper swipe when transitioning stepper tabs or opening a dossier.
 */
export function playPaperSwipe(): void {
  triggerAcousticTone({
    freqStart: 220,
    freqEnd: 380,
    durationSec: 0.09,
    peakGain: 0.024,
    cutoffHz: 1200,
    type: 'sine',
  });
}

/**
 * Restrained velvet chime when local triage or cloud audit completes cleanly.
 */
export function playVelvetChime(): void {
  triggerAcousticTone({
    freqStart: 587.33, // D5
    freqEnd: 587.33,
    durationSec: 0.24,
    peakGain: 0.028,
    cutoffHz: 1800,
    type: 'sine',
    delaySec: 0,
  });
  triggerAcousticTone({
    freqStart: 880, // A5
    freqEnd: 880,
    durationSec: 0.3,
    peakGain: 0.022,
    cutoffHz: 1800,
    type: 'sine',
    delaySec: 0.06,
  });
}

/**
 * Subtle seal tone when wiping session memory or locking the privacy boundary.
 */
export function playBoundaryLock(): void {
  triggerAcousticTone({
    freqStart: 392,
    freqEnd: 261.63,
    durationSec: 0.12,
    peakGain: 0.03,
    cutoffHz: 1350,
    type: 'triangle',
  });
}
