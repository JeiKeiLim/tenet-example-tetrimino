import type { PlaywrightTestConfig } from '@playwright/test';
import { afterEach, describe, expect, test, vi } from 'vitest';

import { createPlaywrightConfig, readPlaywrightRuntimeSettings } from '../../playwright.config';

const CONFIG_ENV_KEYS = ['CI', 'HOST', 'PORT', 'PLAYWRIGHT_BASE_URL', 'VITE_E2E'] as const;
const originalConfigEnv = Object.fromEntries(
  CONFIG_ENV_KEYS.map((key) => [key, process.env[key]]),
) as Partial<Record<(typeof CONFIG_ENV_KEYS)[number], string>>;

function replaceConfigEnv(overrides: Partial<Record<(typeof CONFIG_ENV_KEYS)[number], string>>) {
  for (const key of CONFIG_ENV_KEYS) {
    delete process.env[key];
  }

  Object.assign(process.env, overrides);
}

function restoreConfigEnv() {
  for (const key of CONFIG_ENV_KEYS) {
    const value = originalConfigEnv[key];

    if (value === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = value;
    }
  }
}

async function loadActualPlaywrightConfig(
  overrides: Partial<Record<(typeof CONFIG_ENV_KEYS)[number], string>>,
): Promise<PlaywrightTestConfig> {
  replaceConfigEnv(overrides);
  vi.resetModules();

  const configModule: typeof import('../../playwright.config') =
    await import('../../playwright.config');

  return configModule.default;
}

function singleWebServer(config: PlaywrightTestConfig) {
  const { webServer } = config;

  return Array.isArray(webServer) ? webServer[0] : webServer;
}

afterEach(() => {
  restoreConfigEnv();
  vi.resetModules();
});

describe('Playwright production preview runtime', () => {
  test('defaults to a strict local preview server with the e2e build flag', () => {
    const settings = readPlaywrightRuntimeSettings({});

    expect(settings.host).toBe('127.0.0.1');
    expect(settings.port).toBe('5173');
    expect(settings.baseURL).toBe('http://127.0.0.1:5173');
    expect(settings.webServerEnv).toMatchObject({
      HOST: '127.0.0.1',
      PORT: '5173',
      VITE_E2E: '1',
    });

    const config = createPlaywrightConfig({});
    const webServer = Array.isArray(config.webServer) ? config.webServer[0] : config.webServer;

    expect(webServer?.command).toBe('npm run build && npm run preview');
    expect(webServer?.url).toBe('http://127.0.0.1:5173');
    expect(webServer?.reuseExistingServer).toBe(false);
  });

  test('always starts its own production preview server even outside CI', () => {
    const config = createPlaywrightConfig({ CI: '', HOST: '127.0.0.1', PORT: '5173' });
    const webServer = singleWebServer(config);

    expect(webServer?.command).toBe('npm run build && npm run preview');
    expect(webServer?.reuseExistingServer).toBe(false);
  });

  test('honors explicit bind settings and Playwright base URL for preview tests', () => {
    const settings = readPlaywrightRuntimeSettings({
      HOST: '0.0.0.0',
      PORT: '8080',
      PLAYWRIGHT_BASE_URL: 'https://tetris.example.com:8443',
      VITE_E2E: '0',
    });

    expect(settings.host).toBe('0.0.0.0');
    expect(settings.port).toBe('8080');
    expect(settings.baseURL).toBe('https://tetris.example.com:8443');
    expect(settings.webServerEnv).toMatchObject({
      HOST: '0.0.0.0',
      PORT: '8080',
      VITE_E2E: '1',
    });
  });

  test('actual config uses the requested preview URL and forces e2e mode with CI unset', async () => {
    const config = await loadActualPlaywrightConfig({
      HOST: '0.0.0.0',
      PORT: '8080',
      PLAYWRIGHT_BASE_URL: 'https://tetris.example.com:8443',
      VITE_E2E: '0',
    });
    const webServer = singleWebServer(config);

    expect(webServer?.command).toBe('npm run build && npm run preview');
    expect(webServer?.url).toBe('https://tetris.example.com:8443');
    expect(webServer?.env).toMatchObject({
      HOST: '0.0.0.0',
      PORT: '8080',
      VITE_E2E: '1',
    });
    expect(config.use?.baseURL).toBe('https://tetris.example.com:8443');
    expect(webServer?.reuseExistingServer).toBe(false);
  });
});
