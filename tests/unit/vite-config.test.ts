import { describe, expect, test } from 'vitest';

import { readViteRuntimeSettings } from '../../vite.config';

describe('Vite runtime settings', () => {
  test('uses local host defaults and strict configured ports', () => {
    const settings = readViteRuntimeSettings({});

    expect(settings.host).toBe('127.0.0.1');
    expect(settings.devPort).toBe(5173);
    expect(settings.previewPort).toBe(4173);
    expect(settings.allowedHosts).toEqual(['localhost', '127.0.0.1', '::1']);
  });

  test('derives explicit allowed hosts and HMR client port from environment', () => {
    const settings = readViteRuntimeSettings({
      HOST: '0.0.0.0',
      PORT: '8080',
      PUBLIC_APP_URL: 'https://tetris.example.com:8443',
      HMR_CLIENT_PORT: '443',
    });

    expect(settings.host).toBe('0.0.0.0');
    expect(settings.devPort).toBe(8080);
    expect(settings.previewPort).toBe(8080);
    expect(settings.hmrClientPort).toBe(443);
    expect(settings.allowedHosts).toContain('localhost');
    expect(settings.allowedHosts).toContain('127.0.0.1');
    expect(settings.allowedHosts).toContain('tetris.example.com');
    expect(settings.allowedHosts).not.toContain('0.0.0.0');
  });
});
