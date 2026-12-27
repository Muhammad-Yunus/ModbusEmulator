// Synthesizes realistic electromechanical PLC relay ("klek") sounds via Web Audio API.
// Tuned for FX5U-32MR/ES and Haiwell AC10-S0R miniature PCB relay outputs (Y coils).

let audioCtx: AudioContext | null = null;
let noiseBuffer: AudioBuffer | null = null;
let lastClickMs = 0;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;

  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  return audioCtx;
}

function getNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (noiseBuffer && noiseBuffer.sampleRate === ctx.sampleRate) {
    return noiseBuffer;
  }
  const length = Math.floor(ctx.sampleRate * 0.04); // 40ms reusable buffer
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  noiseBuffer = buffer;
  return buffer;
}

/**
 * Unlocks / resumes AudioContext on the first user gesture so that later
 * incoming Modbus TCP master writes (FC05/FC15) can also trigger relay audio.
 */
export function unlockRelayAudio(): void {
  const ctx = getAudioContext();
  if (ctx && ctx.state === 'suspended') {
    void ctx.resume().catch(() => {});
  }
}

function scheduleRelayClick(
  ctx: AudioContext,
  energized: boolean,
  delayOffsetSec: number
): void {
  const t = ctx.currentTime + delayOffsetSec;
  const masterGain = ctx.createGain();
  masterGain.gain.setValueAtTime(energized ? 0.58 : 0.42, t);
  masterGain.connect(ctx.destination);

  // 1) Crisp armature / contact slap (bandpass filtered noise burst)
  const noise = ctx.createBufferSource();
  noise.buffer = getNoiseBuffer(ctx);
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(energized ? 3100 : 2100, t);
  bp.Q.setValueAtTime(energized ? 1.8 : 1.5, t);
  const noiseGain = ctx.createGain();
  noiseGain.gain.setValueAtTime(0.0001, t);
  noiseGain.gain.linearRampToValueAtTime(1.0, t + 0.0012);
  noiseGain.gain.exponentialRampToValueAtTime(0.001, t + (energized ? 0.014 : 0.011));
  noise.connect(bp);
  bp.connect(noiseGain);
  noiseGain.connect(masterGain);
  noise.start(t);
  noise.stop(t + 0.022);

  // 2) Tiny metallic leaf-spring "tik" secondary contact bounce (crisp on pull-in)
  if (energized) {
    const bounce = ctx.createBufferSource();
    bounce.buffer = getNoiseBuffer(ctx);
    const bounceHp = ctx.createBiquadFilter();
    bounceHp.type = 'bandpass';
    bounceHp.frequency.setValueAtTime(4600, t + 0.006);
    bounceHp.Q.setValueAtTime(2.6, t + 0.006);
    const bounceGain = ctx.createGain();
    bounceGain.gain.setValueAtTime(0.0001, t + 0.006);
    bounceGain.gain.linearRampToValueAtTime(0.45, t + 0.0072);
    bounceGain.gain.exponentialRampToValueAtTime(0.001, t + 0.016);
    bounce.connect(bounceHp);
    bounceHp.connect(bounceGain);
    bounceGain.connect(masterGain);
    bounce.start(t + 0.006);
    bounce.stop(t + 0.022);
  }

  // 3) Mid-range plastic housing resonance ("klek" body)
  const body = ctx.createOscillator();
  body.type = 'triangle';
  body.frequency.setValueAtTime(energized ? 760 : 510, t);
  body.frequency.exponentialRampToValueAtTime(energized ? 190 : 140, t + 0.018);
  const bodyGain = ctx.createGain();
  bodyGain.gain.setValueAtTime(0.0001, t);
  bodyGain.gain.linearRampToValueAtTime(energized ? 0.55 : 0.42, t + 0.001);
  bodyGain.gain.exponentialRampToValueAtTime(0.001, t + (energized ? 0.024 : 0.019));
  body.connect(bodyGain);
  bodyGain.connect(masterGain);
  body.start(t);
  body.stop(t + 0.028);

  // 4) Subtle DIN-rail / PLC enclosure low thump
  const thump = ctx.createOscillator();
  thump.type = 'sine';
  thump.frequency.setValueAtTime(energized ? 175 : 130, t);
  thump.frequency.exponentialRampToValueAtTime(energized ? 72 : 58, t + 0.026);
  const thumpGain = ctx.createGain();
  thumpGain.gain.setValueAtTime(0.0001, t);
  thumpGain.gain.linearRampToValueAtTime(energized ? 0.36 : 0.25, t + 0.0015);
  thumpGain.gain.exponentialRampToValueAtTime(0.001, t + 0.03);
  thump.connect(thumpGain);
  thumpGain.connect(masterGain);
  thump.start(t);
  thump.stop(t + 0.034);
}

/**
 * Plays a short, crisp mechanical relay click ("klek").
 * @param energized true when relay pulls in (0 -> 1), false when spring releases (1 -> 0)
 * @param delayOffsetSec optional stagger offset for simultaneous multi-coil FC15 writes
 */
export function playRelayClick(energized: boolean, delayOffsetSec = 0): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const nowMs = performance.now();
  // Prevent runaway clipping during rapid bursts
  if (nowMs - lastClickMs < 14 && delayOffsetSec === 0) return;
  lastClickMs = nowMs;

  if (ctx.state === 'suspended') {
    void ctx
      .resume()
      .then(() => {
        if (ctx.state === 'running') {
          scheduleRelayClick(ctx, energized, delayOffsetSec);
        }
      })
      .catch(() => {});
    return;
  }

  if (ctx.state === 'running') {
    scheduleRelayClick(ctx, energized, delayOffsetSec);
  }
}
