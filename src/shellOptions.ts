export type DemoSeed = '' | 'line-clear-demo' | 'blocked-spawn-demo';

export interface ShellOptions {
  readonly seed: DemoSeed;
  readonly storageBlocked: boolean;
  readonly audioBlocked: boolean;
}

export interface ShellEnvironment {
  readonly MODE?: string;
  readonly VITE_E2E?: string;
}

export function readShellOptionsFromSearch(search: string, env: ShellEnvironment): ShellOptions {
  const params = new URLSearchParams(search);
  const hooksEnabled = areE2eHooksEnabled(env);
  const seed = hooksEnabled ? normalizeDemoSeed(params.get('seed')) : '';

  return {
    seed,
    storageBlocked: hooksEnabled && params.get('storage') === 'blocked',
    audioBlocked: hooksEnabled && params.get('audio') === 'blocked',
  };
}

function areE2eHooksEnabled(env: ShellEnvironment): boolean {
  return env.MODE === 'test' || env.VITE_E2E === '1';
}

function normalizeDemoSeed(rawSeed: string | null): DemoSeed {
  return rawSeed === 'line-clear-demo' || rawSeed === 'blocked-spawn-demo' ? rawSeed : '';
}
