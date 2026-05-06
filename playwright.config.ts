import { defineConfig, devices, type PlaywrightTestConfig } from '@playwright/test';

const DEFAULT_E2E_HOST = '127.0.0.1';
const DEFAULT_E2E_PORT = '5173';
const PREVIEW_COMMAND = 'npm run build && npm run preview';

export interface PlaywrightRuntimeSettings {
  host: string;
  port: string;
  baseURL: string;
  webServerEnv: Record<string, string>;
}

function definedEnvironment(env: NodeJS.ProcessEnv): Record<string, string> {
  return Object.fromEntries(
    Object.entries(env).filter((entry): entry is [string, string] => entry[1] !== undefined),
  );
}

export function readPlaywrightRuntimeSettings(
  env: NodeJS.ProcessEnv = process.env,
): PlaywrightRuntimeSettings {
  const host = env.HOST?.trim() || DEFAULT_E2E_HOST;
  const port = env.PORT?.trim() || DEFAULT_E2E_PORT;
  const baseURL = env.PLAYWRIGHT_BASE_URL?.trim() || `http://${host}:${port}`;

  return {
    host,
    port,
    baseURL,
    webServerEnv: {
      ...definedEnvironment(env),
      HOST: host,
      PORT: port,
      VITE_E2E: '1',
    },
  };
}

export function createPlaywrightConfig(env: NodeJS.ProcessEnv = process.env): PlaywrightTestConfig {
  const runtime = readPlaywrightRuntimeSettings(env);

  return defineConfig({
    testDir: './tests/acceptance',
    timeout: 30_000,
    expect: {
      timeout: 5_000,
    },
    fullyParallel: false,
    reporter: [['list'], ['html', { open: 'never' }]],
    use: {
      baseURL: runtime.baseURL,
      trace: 'on-first-retry',
      screenshot: 'only-on-failure',
      video: 'retain-on-failure',
    },
    webServer: {
      command: PREVIEW_COMMAND,
      env: runtime.webServerEnv,
      url: runtime.baseURL,
      reuseExistingServer: !env.CI,
      timeout: 120_000,
    },
    projects: [
      {
        name: 'chromium',
        use: { ...devices['Desktop Chrome'], viewport: { width: 1366, height: 768 } },
      },
    ],
  });
}

export default createPlaywrightConfig();
