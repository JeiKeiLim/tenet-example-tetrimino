import { describe, expect, test, vi } from 'vitest';

import { createGeneratedAudioAdapter } from './audio';

describe('generated audio adapter', () => {
  test('marks audio unavailable when Web Audio is unavailable and play remains non-throwing', async () => {
    const adapter = createGeneratedAudioAdapter({ forceUnavailable: true });

    await expect(adapter.play('move')).resolves.toBeUndefined();
    adapter.setMuted(true);

    expect(adapter.getStatus()).toBe('unavailable');
  });

  test('disables audio when resuming a suspended context fails without throwing to callers', async () => {
    const resume = vi.fn<() => Promise<void>>().mockRejectedValue(new Error('blocked'));
    const context = {
      state: 'suspended' as AudioContextState,
      currentTime: 0,
      resume,
    } as unknown as AudioContext;
    const adapter = createGeneratedAudioAdapter({ audioContextFactory: () => context });

    await expect(adapter.play('move')).resolves.toBeUndefined();

    expect(resume).toHaveBeenCalledTimes(1);
    expect(adapter.getStatus()).toBe('disabled');
  });

  test('reports mute status and suppresses generated tones while muted', async () => {
    const audio = createRunningAudioContext();
    const adapter = createGeneratedAudioAdapter({ audioContextFactory: () => audio.context });

    adapter.setMuted(true);
    await adapter.play('rotate');

    expect(adapter.getStatus()).toBe('muted');
    expect(audio.createOscillator).not.toHaveBeenCalled();

    adapter.setMuted(false);
    await adapter.play('rotate');

    expect(adapter.getStatus()).toBe('ready');
    expect(audio.createOscillator).toHaveBeenCalledTimes(1);
    expect(audio.oscillatorStart).toHaveBeenCalledTimes(1);
  });

  test('generates oscillator tones for gameplay events when audio is available', async () => {
    const audio = createRunningAudioContext();
    const adapter = createGeneratedAudioAdapter({ audioContextFactory: () => audio.context });

    await adapter.play('lineClear');

    expect(audio.createGain).toHaveBeenCalledTimes(1);
    expect(audio.createOscillator).toHaveBeenCalledTimes(1);
    expect(audio.frequencySet).toHaveBeenCalledWith(523, 2);
    expect(audio.oscillatorStop).toHaveBeenCalledWith(2.13);
    expect(audio.oscillatorDisconnect).toHaveBeenCalledTimes(1);
    expect(audio.gainDisconnect).toHaveBeenCalledTimes(1);
    expect(adapter.getStatus()).toBe('ready');
  });

  test('skips events without tone mappings and disables closed contexts gracefully', async () => {
    const audio = createRunningAudioContext();
    const adapter = createGeneratedAudioAdapter({ audioContextFactory: () => audio.context });

    await adapter.play('lock');

    expect(audio.createOscillator).not.toHaveBeenCalled();

    const closedContext = {
      state: 'closed' as AudioContextState,
      currentTime: 0,
      resume: vi.fn<() => Promise<void>>(() => Promise.resolve()),
    } as unknown as AudioContext;
    const closedAdapter = createGeneratedAudioAdapter({
      audioContextFactory: () => closedContext,
    });

    await expect(closedAdapter.play('move')).resolves.toBeUndefined();
    expect(closedAdapter.getStatus()).toBe('disabled');
  });

  test('disables audio when tone generation throws without rejecting playback', async () => {
    const context = {
      state: 'running' as AudioContextState,
      currentTime: 0,
      createOscillator: vi.fn<() => OscillatorNode>(() => {
        throw new Error('oscillator blocked');
      }),
    } as unknown as AudioContext;
    const adapter = createGeneratedAudioAdapter({ audioContextFactory: () => context });

    await expect(adapter.play('move')).resolves.toBeUndefined();

    expect(adapter.getStatus()).toBe('disabled');
  });
});

function createRunningAudioContext() {
  const frequencySet = vi.fn<(value: number, startTime: number) => AudioParam>();
  const cancelScheduledValues = vi.fn<(cancelTime: number) => AudioParam>();
  const gainSet = vi.fn<(value: number, startTime: number) => AudioParam>();
  const exponentialRamp = vi.fn<(value: number, endTime: number) => AudioParam>();
  const oscillatorConnect = vi.fn<(destinationNode: AudioNode) => AudioNode>();
  const oscillatorDisconnect = vi.fn<() => void>();
  const oscillatorStart = vi.fn<(when?: number) => void>();
  const oscillatorStop = vi.fn<(when?: number) => void>();
  const addEventListener = vi.fn<
    (
      type: string,
      listener: EventListenerOrEventListenerObject,
      options?: boolean | AddEventListenerOptions,
    ) => void
  >((type, listener) => {
    const event = new Event(type);

    if (typeof listener === 'function') {
      listener(event);
      return;
    }

    listener.handleEvent(event);
  });
  const gainConnect = vi.fn<(destinationNode: AudioNode) => AudioNode>();
  const gainDisconnect = vi.fn<() => void>();

  const frequency = {
    setValueAtTime: frequencySet,
  } as unknown as AudioParam;
  const gainParam = {
    cancelScheduledValues,
    setValueAtTime: gainSet,
    exponentialRampToValueAtTime: exponentialRamp,
  } as unknown as AudioParam;
  const oscillator = {
    type: 'sine' as OscillatorType,
    frequency,
    connect: oscillatorConnect,
    disconnect: oscillatorDisconnect,
    start: oscillatorStart,
    stop: oscillatorStop,
    addEventListener,
  } as unknown as OscillatorNode;
  const gain = {
    gain: gainParam,
    connect: gainConnect,
    disconnect: gainDisconnect,
  } as unknown as GainNode;
  const createOscillator = vi.fn<() => OscillatorNode>(() => oscillator);
  const createGain = vi.fn<() => GainNode>(() => gain);
  const context = {
    state: 'running' as AudioContextState,
    currentTime: 2,
    destination: {} as AudioDestinationNode,
    createOscillator,
    createGain,
    resume: vi.fn<() => Promise<void>>(() => Promise.resolve()),
  } as unknown as AudioContext;

  return {
    context,
    createGain,
    createOscillator,
    frequencySet,
    gainDisconnect,
    oscillatorDisconnect,
    oscillatorStart,
    oscillatorStop,
  };
}
