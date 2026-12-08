import type { HornTone, TrainModelId, WeatherType } from '../game/types';

const MP3_LOOSE_TRACK =
  '/assets/aistudio/arunangshubanerjee-loose-railway-track-sound-trains-passing-loopable-332669_0c4787f6.mp3';
const MP3_SHARP_CURVE =
  '/assets/aistudio/freesound_community-train-sound-62703_8a76e32b.mp3';
const MP3_BRAKE_ARRIVAL =
  '/assets/aistudio/freesound_community-trein_aankomst_2021-26120_9a4485c4.mp3';

export class TrainAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;

  // Continuous traction inverter bank (SLT & VIRM distinct harmonic voices)
  private invOscA: OscillatorNode | null = null;
  private invOscB: OscillatorNode | null = null;
  private invOscC: OscillatorNode | null = null;
  private invFilter: BiquadFilterNode | null = null;
  private invGain: GainNode | null = null;

  // Continuous cab/transformer auxiliary hum (never silent while driving)
  private auxOsc: OscillatorNode | null = null;
  private auxGain: GainNode | null = null;

  // Continuous bogie rolling rumble + friction brake pad noise
  private rollFilter: BiquadFilterNode | null = null;
  private rollGain: GainNode | null = null;
  private brakeRubFilter: BiquadFilterNode | null = null;
  private brakeRubGain: GainNode | null = null;

  // Real MP3 Buffers & Looping Gain Buses
  private looseTrackBuffer: AudioBuffer | null = null;
  private sharpCurveBuffer: AudioBuffer | null = null;
  private brakeMp3Buffer: AudioBuffer | null = null;
  private sharpCurveGain: GainNode | null = null;
  private sharpCurveSrc: AudioBufferSourceNode | null = null;
  private brakeMp3Gain: GainNode | null = null;
  private brakeMp3Src: AudioBufferSourceNode | null = null;
  private mp3LoadStarted = false;

  // Rain ambience + shared crisp steel impulse noise buffer
  private rainGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private muted = false;
  private initialized = false;
  private lastClackDist = 0;
  private lastBellTime = 0;
  private lastBrakeActive = false;
  private wasMoving = false;
  private wheelSliceCursor = 0;

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.44, this.ctx.currentTime, 0.05);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      try {
        this.ctx = new AudioCtx();
      } catch {
        return;
      }
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (!this.initialized && this.ctx) {
      this.setupNodes();
    }
    if (!this.mp3LoadStarted && this.ctx) {
      this.mp3LoadStarted = true;
      void this.loadMp3Buffers();
    }
  }

  private async fetchAndDecodeMp3(url: string): Promise<AudioBuffer | null> {
    if (!this.ctx || typeof fetch !== 'function') return null;
    try {
      const res = await fetch(url);
      if (!res.ok) return null;
      const buf = await res.arrayBuffer();
      if (!this.ctx) return null;
      return await this.ctx.decodeAudioData(buf);
    } catch {
      return null;
    }
  }

  private async loadMp3Buffers(): Promise<void> {
    const [looseBuf, sharpBuf, brakeBuf] = await Promise.all([
      this.fetchAndDecodeMp3(MP3_LOOSE_TRACK),
      this.fetchAndDecodeMp3(MP3_SHARP_CURVE),
      this.fetchAndDecodeMp3(MP3_BRAKE_ARRIVAL),
    ]);
    if (!this.ctx || !this.masterGain) return;

    this.looseTrackBuffer = looseBuf;
    this.sharpCurveBuffer = sharpBuf;
    this.brakeMp3Buffer = brakeBuf;

    if (sharpBuf && this.sharpCurveGain && !this.sharpCurveSrc) {
      try {
        const src = this.ctx.createBufferSource();
        src.buffer = sharpBuf;
        src.loop = true;
        src.connect(this.sharpCurveGain);
        src.start();
        this.sharpCurveSrc = src;
      } catch {
        // Ignore if context disposed mid-load
      }
    }

    if (brakeBuf && this.brakeMp3Gain && !this.brakeMp3Src) {
      try {
        const src = this.ctx.createBufferSource();
        src.buffer = brakeBuf;
        src.loop = true;
        src.connect(this.brakeMp3Gain);
        src.start();
        this.brakeMp3Src = src;
      } catch {
        // Ignore if context disposed mid-load
      }
    }
  }

  private setupNodes(): void {
    if (!this.ctx) return;
    this.initialized = true;

    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : 0.44;
    this.masterGain.connect(this.ctx.destination);

    // 1. Continuous Auxiliary / Cab Blower & Transformer Hum
    this.auxGain = this.ctx.createGain();
    this.auxGain.gain.value = 0;
    this.auxGain.connect(this.masterGain);

    this.auxOsc = this.ctx.createOscillator();
    this.auxOsc.type = 'sine';
    this.auxOsc.frequency.value = 82;
    this.auxOsc.connect(this.auxGain);
    this.auxOsc.start();

    // 2. Custom Polyphonic Traction Inverter (SLT musical stepped PWM / VIRM deep throaty GTO-IGBT)
    this.invFilter = this.ctx.createBiquadFilter();
    this.invFilter.type = 'lowpass';
    this.invFilter.frequency.value = 1800;
    this.invFilter.Q.value = 1.4;

    this.invGain = this.ctx.createGain();
    this.invGain.gain.value = 0;
    this.invFilter.connect(this.invGain);
    this.invGain.connect(this.masterGain);

    this.invOscA = this.ctx.createOscillator();
    this.invOscA.type = 'triangle';
    this.invOscA.frequency.value = 160;
    this.invOscA.connect(this.invFilter);
    this.invOscA.start();

    this.invOscB = this.ctx.createOscillator();
    this.invOscB.type = 'sine';
    this.invOscB.frequency.value = 320;
    this.invOscB.connect(this.invFilter);
    this.invOscB.start();

    this.invOscC = this.ctx.createOscillator();
    this.invOscC.type = 'sawtooth';
    this.invOscC.frequency.value = 240;
    const oscCTrim = this.ctx.createGain();
    oscCTrim.gain.value = 0.22;
    this.invOscC.connect(oscCTrim);
    oscCTrim.connect(this.invFilter);
    this.invOscC.start();

    // 3. Shared Filtered Noise Source for Rolling Wheel-Rail Bed, Friction Brakes & Rain
    const bufferSize = this.ctx.sampleRate * 2;
    this.noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    // Warm pink-ish noise so rolling & steel sounds feel full and never harsh
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.950 * b2 + white * 0.048;
      data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.18) * 1.35));
    }

    // Continuous bogie rolling rumble
    const rollSrc = this.ctx.createBufferSource();
    rollSrc.buffer = this.noiseBuffer;
    rollSrc.loop = true;

    this.rollFilter = this.ctx.createBiquadFilter();
    this.rollFilter.type = 'lowpass';
    this.rollFilter.frequency.value = 260;
    this.rollFilter.Q.value = 0.8;

    this.rollGain = this.ctx.createGain();
    this.rollGain.gain.value = 0;
    rollSrc.connect(this.rollFilter);
    this.rollFilter.connect(this.rollGain);
    this.rollGain.connect(this.masterGain);
    rollSrc.start();

    // Friction brake pad rub (fallback when brakeMp3Buffer hasn't decoded yet)
    const brakeSrc = this.ctx.createBufferSource();
    brakeSrc.buffer = this.noiseBuffer;
    brakeSrc.loop = true;

    this.brakeRubFilter = this.ctx.createBiquadFilter();
    this.brakeRubFilter.type = 'bandpass';
    this.brakeRubFilter.frequency.value = 1150;
    this.brakeRubFilter.Q.value = 1.6;

    this.brakeRubGain = this.ctx.createGain();
    this.brakeRubGain.gain.value = 0;
    brakeSrc.connect(this.brakeRubFilter);
    this.brakeRubFilter.connect(this.brakeRubGain);
    this.brakeRubGain.connect(this.masterGain);
    brakeSrc.start();

    // Real MP3 gain buses (Sharp track/curve sound + Braking arrival sound)
    this.sharpCurveGain = this.ctx.createGain();
    this.sharpCurveGain.gain.value = 0;
    this.sharpCurveGain.connect(this.masterGain);

    this.brakeMp3Gain = this.ctx.createGain();
    this.brakeMp3Gain.gain.value = 0;
    this.brakeMp3Gain.connect(this.masterGain);

    // Rain ambience
    const rainSource = this.ctx.createBufferSource();
    rainSource.buffer = this.noiseBuffer;
    rainSource.loop = true;

    const rainFilter = this.ctx.createBiquadFilter();
    rainFilter.type = 'bandpass';
    rainFilter.frequency.value = 1550;
    rainFilter.Q.value = 0.65;

    this.rainGain = this.ctx.createGain();
    this.rainGain.gain.value = 0;

    rainSource.connect(rainFilter);
    rainFilter.connect(this.rainGain);
    this.rainGain.connect(this.masterGain);
    rainSource.start();
  }

  public update(params: {
    playing: boolean;
    trainModel: TrainModelId;
    speedMs: number;
    throttle: number;
    distanceM: number;
    weather: WeatherType;
    nearestBellDistM: number | null;
    sharpTrackIntensity?: number;
  }): void {
    if (
      !this.ctx ||
      !this.initialized ||
      !this.invGain ||
      !this.invOscA ||
      !this.invOscB ||
      !this.invOscC ||
      !this.invFilter ||
      !this.auxOsc ||
      !this.auxGain ||
      !this.rollFilter ||
      !this.rollGain ||
      !this.brakeRubFilter ||
      !this.brakeRubGain ||
      !this.rainGain
    ) {
      return;
    }

    const now = this.ctx.currentTime;

    if (!params.playing || this.muted) {
      this.auxGain.gain.setTargetAtTime(0, now, 0.08);
      this.invGain.gain.setTargetAtTime(0, now, 0.08);
      this.rollGain.gain.setTargetAtTime(0, now, 0.08);
      this.brakeRubGain.gain.setTargetAtTime(0, now, 0.08);
      this.rainGain.gain.setTargetAtTime(0, now, 0.1);
      if (this.sharpCurveGain) this.sharpCurveGain.gain.setTargetAtTime(0, now, 0.08);
      if (this.brakeMp3Gain) this.brakeMp3Gain.gain.setTargetAtTime(0, now, 0.08);
      return;
    }

    const speedKmh = params.speedMs * 3.6;
    const isAccelerating = params.throttle > 0.04;
    const isBraking = params.throttle < -0.04 && params.speedMs > 0.35;
    const activeEffort = Math.abs(params.throttle);
    const speedRatio = Math.min(1, speedKmh / 140);

    // Always maintain continuous cab/transformer hum so sound never vanishes awkwardly
    const isVirm = params.trainModel === 'virm';
    this.auxOsc.frequency.setTargetAtTime(isVirm ? 66 : 86, now, 0.12);
    this.auxGain.gain.setTargetAtTime(isVirm ? 0.045 : 0.036, now, 0.12);

    if (!isVirm) {
      // === CUSTOM NS SLT SPRINTER TRACTION & REGENERATIVE BRAKE VOICE ===
      let sltBaseFreq = 165;
      if (speedKmh < 34) {
        const t = speedKmh / 34;
        const stepApprox =
          t < 0.22
            ? 156 + t * 140
            : t < 0.48
              ? 196 + (t - 0.22) * 185
              : t < 0.74
                ? 248 + (t - 0.48) * 215
                : 306 + (t - 0.74) * 255;
        sltBaseFreq = stepApprox;
      } else {
        sltBaseFreq = 372 + (speedKmh - 34) * 3.85;
      }

      this.invOscA.frequency.setTargetAtTime(sltBaseFreq, now, 0.045);
      this.invOscB.frequency.setTargetAtTime(sltBaseFreq * 2.0, now, 0.045);
      this.invOscC.frequency.setTargetAtTime(sltBaseFreq * 1.498, now, 0.045);

      const moveGate = Math.min(1, params.speedMs / 0.8);
      let invLevel = 0.028 * moveGate;
      if (isAccelerating) {
        invLevel = (0.065 + activeEffort * 0.115) * Math.min(1, 0.25 + params.speedMs / 2.2);
      } else if (isBraking) {
        invLevel = (0.065 + activeEffort * 0.095) * moveGate;
      }
      this.invGain.gain.setTargetAtTime(invLevel, now, 0.055);
      this.invFilter.frequency.setTargetAtTime(
        isBraking ? 1550 + speedKmh * 14 : 1150 + speedKmh * 18 + activeEffort * 750,
        now,
        0.07,
      );
    } else {
      const virmBaseFreq =
        speedKmh < 26 ? 98 + speedKmh * 4.9 : 225 + (speedKmh - 26) * 2.55;

      this.invOscA.frequency.setTargetAtTime(virmBaseFreq, now, 0.055);
      this.invOscB.frequency.setTargetAtTime(virmBaseFreq * 1.498, now, 0.055);
      this.invOscC.frequency.setTargetAtTime(virmBaseFreq * 2.01, now, 0.055);

      const moveGate = Math.min(1, params.speedMs / 0.9);
      let invLevel = 0.034 * moveGate;
      if (isAccelerating) {
        invLevel = (0.08 + activeEffort * 0.125) * Math.min(1, 0.3 + params.speedMs / 2.4);
      } else if (isBraking) {
        invLevel = (0.07 + activeEffort * 0.1) * moveGate;
      }
      this.invGain.gain.setTargetAtTime(invLevel, now, 0.06);
      this.invFilter.frequency.setTargetAtTime(
        isBraking ? 1100 + speedKmh * 11 : 900 + speedKmh * 13 + activeEffort * 550,
        now,
        0.08,
      );
    }

    // 3. Continuous Bogie Rolling Rumble
    const rollLevel =
      params.speedMs > 0.2
        ? Math.min(isVirm ? 0.24 : 0.19, 0.03 + speedRatio * 0.2)
        : 0;
    this.rollFilter.frequency.setTargetAtTime(
      (isVirm ? 175 : 225) + speedRatio * 340,
      now,
      0.08,
    );
    this.rollGain.gain.setTargetAtTime(rollLevel, now, 0.08);

    // 4. Real Braking MP3 Sound (`trein_aankomst`) when actively braking
    const hasBrakeMp3 = Boolean(this.brakeMp3Buffer && this.brakeMp3Src);
    const brakeGate = isBraking
      ? Math.min(1, (0.35 + activeEffort * 0.65) * Math.min(1, params.speedMs / 1.8))
      : 0;
    if (this.brakeMp3Gain && hasBrakeMp3) {
      this.brakeMp3Gain.gain.setTargetAtTime(brakeGate * 0.72, now, 0.08);
      if (this.brakeMp3Src) {
        this.brakeMp3Src.playbackRate.setTargetAtTime(0.88 + speedRatio * 0.24, now, 0.12);
      }
    }
    const brakeRubLevel = !hasBrakeMp3 && isBraking ? Math.min(0.24, (0.07 + activeEffort * 0.17) * Math.min(1, params.speedMs / 1.2)) : 0;
    this.brakeRubFilter.frequency.setTargetAtTime(750 + speedRatio * 950, now, 0.07);
    this.brakeRubGain.gain.setTargetAtTime(brakeRubLevel, now, 0.06);

    // 5. Real Sharp Track / Houten Castellum Switch / Sharp Curve MP3 Sound (`train-sound`)
    const sharpIntensity = Math.max(0, Math.min(1, params.sharpTrackIntensity ?? 0));
    if (this.sharpCurveGain && this.sharpCurveBuffer && this.sharpCurveSrc) {
      const curveGate =
        params.speedMs > 1.2 && sharpIntensity > 0.05
          ? sharpIntensity * Math.min(1, 0.35 + speedRatio * 0.75) * 0.68
          : 0;
      this.sharpCurveGain.gain.setTargetAtTime(curveGate, now, 0.09);
      this.sharpCurveSrc.playbackRate.setTargetAtTime(0.84 + speedRatio * 0.32, now, 0.12);
    }

    // Rain ambience
    const rainLevel = params.weather === 'storm' ? 0.18 : params.weather === 'rain' ? 0.09 : 0;
    this.rainGain.gain.setTargetAtTime(rainLevel, now, 0.3);

    // Rail joint ka-chunk every 18 meters
    if (params.speedMs > 1.5 && Math.abs(params.distanceM - this.lastClackDist) >= 18) {
      this.lastClackDist = params.distanceM;
      this.playRailClack(Math.min(1, params.speedMs / 30));
    }

    // Pneumatic brake hiss on engaging brakes or final halt air exhaust
    const brakeNow = params.throttle < -0.22 && params.speedMs > 0.8;
    if (brakeNow && !this.lastBrakeActive) {
      this.playBrakeHiss(0.055);
    }
    this.lastBrakeActive = brakeNow;

    const movingNow = params.speedMs > 0.45;
    if (this.wasMoving && !movingNow && params.throttle < -0.05) {
      this.playBrakeHiss(0.08);
    }
    this.wasMoving = movingNow;

    // AHOB crossing bell (ting-ting-ting) when within 280m
    if (
      params.nearestBellDistM !== null &&
      params.nearestBellDistM < 280 &&
      now - this.lastBellTime > 0.34
    ) {
      this.lastBellTime = now;
      const proximity = Math.max(0.05, 1 - params.nearestBellDistM / 280);
      this.playCrossingBell(proximity);
    }
  }

  /**
   * Plays authentic per-bogie / per-axle wheel clack over a switch frog using the
   * uploaded `loose-railway-track` MP3 sample (falling back to steel resonance before decode completes).
   */
  public playSwitchWheelPass(speedMs: number): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const intensity = Math.min(1.0, Math.max(0.45, speedMs / 20));
    const axleGap = Math.max(0.06, Math.min(0.22, 2.35 / Math.max(5, speedMs)));

    if (this.looseTrackBuffer) {
      const buf = this.looseTrackBuffer;
      const sliceDur = Math.min(0.32, Math.max(0.18, buf.duration * 0.25));
      const maxOffset = Math.max(0, buf.duration - sliceDur - 0.05);

      [0, axleGap].forEach((delay, hitIdx) => {
        if (!this.ctx || !this.masterGain) return;
        const t = now + delay;
        const src = this.ctx.createBufferSource();
        src.buffer = buf;
        src.playbackRate.value = Math.min(1.25, Math.max(0.85, 0.9 + (speedMs / 35) * 0.22));

        const gain = this.ctx.createGain();
        const peak = (hitIdx === 0 ? 0.85 : 0.72) * intensity;
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(peak, t + 0.015);
        gain.gain.setValueAtTime(peak, t + sliceDur * 0.55);
        gain.gain.exponentialRampToValueAtTime(0.001, t + sliceDur);

        const offset = maxOffset > 0.05 ? ((this.wheelSliceCursor * 0.37) % maxOffset) : 0;
        this.wheelSliceCursor += 1;

        src.connect(gain);
        gain.connect(this.masterGain);
        src.start(t, offset, sliceDur);
      });
      return;
    }

    // Immediate procedural steel wheel-on-frog fallback while MP3 is still decoding
    this.playProceduralSwitchSteel(speedMs, intensity, axleGap);
  }

  public playSwitchClank(speedMs: number): void {
    this.playSwitchWheelPass(speedMs);
  }

  private playProceduralSwitchSteel(speedMs: number, intensity: number, axleGap: number): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    [0, axleGap].forEach((offset, hitIdx) => {
      if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
      const t = now + offset;
      const hitScale = hitIdx === 0 ? 1.0 : 0.82;

      const noiseHit = this.ctx.createBufferSource();
      noiseHit.buffer = this.noiseBuffer;

      const steelBand = this.ctx.createBiquadFilter();
      steelBand.type = 'bandpass';
      steelBand.frequency.setValueAtTime(1650 + hitIdx * 240, t);
      steelBand.Q.value = 1.8;

      const noiseGain = this.ctx.createGain();
      noiseGain.gain.setValueAtTime(0.42 * intensity * hitScale, t);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, t + 0.055);

      noiseHit.connect(steelBand);
      steelBand.connect(noiseGain);
      noiseGain.connect(this.masterGain);
      noiseHit.start(t, Math.random() * 0.4, 0.07);

      const thumpOsc = this.ctx.createOscillator();
      const thumpGain = this.ctx.createGain();
      thumpOsc.type = 'triangle';
      thumpOsc.frequency.setValueAtTime(86 + Math.min(20, speedMs * 0.4), t);
      thumpOsc.frequency.exponentialRampToValueAtTime(32, t + 0.075);
      thumpGain.gain.setValueAtTime(0.36 * intensity * hitScale, t);
      thumpGain.gain.exponentialRampToValueAtTime(0.001, t + 0.085);
      thumpOsc.connect(thumpGain);
      thumpGain.connect(this.masterGain);
      thumpOsc.start(t);
      thumpOsc.stop(t + 0.09);
    });
  }

  public playHorn(tone: HornTone = 'high'): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    // Authentic Dutch NS two-tone typhoon horn:
    // High horn: crisp A4 + C#5 (~440 / 554 Hz), Low horn: deep D4 + F#4 (~293.6 / 370 Hz)
    const freqs = tone === 'high' ? [440.0, 554.37] : [293.66, 369.99];
    const filterCutoff = tone === 'high' ? 1850 : 1220;

    freqs.forEach((f, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f * (idx === 0 ? 1 : 0.998), now);

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(filterCutoff, now);

      const peak = idx === 0 ? 0.17 : 0.12;
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(peak, now + 0.045);
      gain.gain.setValueAtTime(peak, now + 0.5);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.72);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.75);
    });
  }

  public playDoorChime(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = [587.33, 466.16];
    notes.forEach((f, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + idx * 0.18);
      gain.gain.setValueAtTime(0.001, now + idx * 0.18);
      gain.gain.linearRampToValueAtTime(0.2, now + idx * 0.18 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.18 + 0.45);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now + idx * 0.18);
      osc.stop(now + idx * 0.18 + 0.48);
    });
  }

  public playAtbWarningGong(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1046.5, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.22, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.38);
  }

  private playRailClack(intensity: number): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(92 + Math.random() * 14, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + 0.055);
    gain.gain.setValueAtTime(0.075 * intensity, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  private playBrakeHiss(level = 0.05): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(2400, now);
    filter.frequency.exponentialRampToValueAtTime(1100, now + 0.28);
    filter.Q.value = 1.2;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(level, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now, Math.random() * 0.5, 0.32);
  }

  private playCrossingBell(proximity: number): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1180, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.13 * proximity, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  public dispose(): void {
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.initialized = false;
  }
}
