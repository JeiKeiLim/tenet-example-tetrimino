import { describe, expect, test } from 'vitest';

import { createPlaywrightConfig, readPlaywrightRuntimeSettings } from '../../playwright.config';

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
    const webServer = Array.isArray(config.webServer) ? config.webServer[0] : config.webServer;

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
});
