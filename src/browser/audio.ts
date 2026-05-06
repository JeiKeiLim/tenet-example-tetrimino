import type { EngineEventName } from '../game';

export type GeneratedAudioStatus = 'ready' | 'muted' | 'disabled' | 'unavailable';

export interface GeneratedAudioAdapter {
  setMuted(muted: boolean): void;
  play(eventName: EngineEventName): Promise<void>;
  getStatus(): GeneratedAudioStatus;
}

export interface GeneratedAudioOptions {
  readonly audioContextFactory?: (() => AudioContext) | null;
  readonly forceUnavailable?: boolean;
}

type AudioAvailability = 'available' | 'disabled' | 'unavailable';

interface ToneSpec {
  readonly frequency: number;
  readonly durationMs: number;
  readonly gain: number;
  readonly type: OscillatorType;
}

const TONE_SPECS: Partial<Record<EngineEventName, ToneSpec>> = {
  move: { frequency: 220, durationMs: 35, gain: 0.035, type: 'square' },
  rotate: { frequency: 330, durationMs: 45, gain: 0.04, type: 'triangle' },
  hold: { frequency: 262, durationMs: 80, gain: 0.05, type: 'triangle' },
  softDrop: { frequency: 160, durationMs: 30, gain: 0.025, type: 'sine' },
  hardDrop: { frequency: 110, durationMs: 90, gain: 0.06, type: 'sawtooth' },
  lineClear: { frequency: 523, durationMs: 130, gain: 0.07, type: 'triangle' },
  tetris: { frequency: 784, durationMs: 180, gain: 0.08, type: 'square' },
  levelUp: { frequency: 988, durationMs: 160, gain: 0.07, type: 'triangle' },
  pause: { frequency: 196, durationMs: 90, gain: 0.045, type: 'sine' },
  resume: { frequency: 392, durationMs: 90, gain: 0.045, type: 'sine' },
  gameOver: { frequency: 82, durationMs: 220, gain: 0.07, type: 'sawtooth' },
};

export function createGeneratedAudioAdapter(
  options: GeneratedAudioOptions = {},
): GeneratedAudioAdapter {
  let context: AudioContext | null = null;
  let muted = false;
  let availability: AudioAvailability = resolveInitialAvailability(options);

  const getOrCreateContext = () => {
    if (availability !== 'available') {
      return null;
    }

    if (context !== null) {
      return context;
    }

    try {
      const factory =
        options.audioContextFactory === undefined
          ? getBrowserAudioContextFactory()
          : options.audioContextFactory;

      if (factory === null) {
        availability = 'unavailable';
        return null;
      }

      context = factory();
      return context;
    } catch {
      availability = 'unavailable';
      return null;
    }
  };

  const adapter: GeneratedAudioAdapter = {
    setMuted: (nextMuted) => {
      muted = nextMuted;
    },
    play: async (eventName) => {
      try {
        if (muted || availability !== 'available') {
          return;
        }

        const spec = TONE_SPECS[eventName];

        if (spec === undefined) {
          return;
        }

        const currentContext = getOrCreateContext();

        if (currentContext === null) {
          return;
        }

        if (currentContext.state === 'suspended') {
          try {
            await currentContext.resume();
          } catch {
            availability = 'disabled';
            return;
          }
        }

        if (currentContext.state === 'closed') {
          availability = 'disabled';
          return;
        }

        playTone(currentContext, spec);
      } catch {
        availability = 'disabled';
      }
    },
    getStatus: () => {
      if (availability === 'unavailable') {
        return 'unavailable';
      }

      if (availability === 'disabled') {
        return 'disabled';
      }

      return muted ? 'muted' : 'ready';
    },
  };

  return adapter;
}

function playTone(context: AudioContext, spec: ToneSpec): void {
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  const now = context.currentTime;
  const endTime = now + spec.durationMs / 1000;

  oscillator.type = spec.type;
  oscillator.frequency.setValueAtTime(spec.frequency, now);
  gain.gain.cancelScheduledValues(now);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(spec.gain, now + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, endTime);

  oscillator.connect(gain);
  gain.connect(context.destination);
  oscillator.start(now);
  oscillator.stop(endTime);

  oscillator.addEventListener(
    'ended',
    () => {
      oscillator.disconnect();
      gain.disconnect();
    },
    { once: true },
  );
}

function getBrowserAudioContextFactory(): (() => AudioContext) | null {
  try {
    if (typeof window === 'undefined') {
      return null;
    }

    const audioWindow = window as Window &
      typeof globalThis & {
        webkitAudioContext?: typeof AudioContext;
      };
    const AudioContextConstructor = audioWindow.AudioContext ?? audioWindow.webkitAudioContext;

    return typeof AudioContextConstructor === 'function'
      ? () => new AudioContextConstructor()
      : null;
  } catch {
    return null;
  }
}

function resolveInitialAvailability(options: GeneratedAudioOptions): AudioAvailability {
  if (options.forceUnavailable || options.audioContextFactory === null) {
    return 'unavailable';
  }

  if (options.audioContextFactory !== undefined) {
    return 'available';
  }

  return getBrowserAudioContextFactory() === null ? 'unavailable' : 'available';
}
