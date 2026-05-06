import { afterEach, describe, expect, test, vi } from 'vitest';
import type { UserConfig } from 'vite';

import { readViteRuntimeSettings } from '../../vite.config';

const CONFIG_ENV_KEYS = [
  'HOST',
  'PORT',
  'PUBLIC_APP_URL',
  'ALLOWED_HOSTS',
  'HMR_CLIENT_PORT',
  'VITE_PUBLIC_APP_URL',
] as const;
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

async function loadActualViteConfig(
  overrides: Partial<Record<(typeof CONFIG_ENV_KEYS)[number], string>>,
): Promise<UserConfig> {
  replaceConfigEnv(overrides);
  vi.resetModules();

  const configModule: typeof import('../../vite.config') = await import('../../vite.config');

  return configModule.default;
}

afterEach(() => {
  restoreConfigEnv();
  vi.resetModules();
});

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
      ALLOWED_HOSTS: 'play.example.com,https://arcade.example.net:9443',
      HMR_CLIENT_PORT: '443',
    });

    expect(settings.host).toBe('0.0.0.0');
    expect(settings.devPort).toBe(8080);
    expect(settings.previewPort).toBe(8080);
    expect(settings.hmrClientPort).toBe(443);
    expect(settings.allowedHosts).toContain('localhost');
    expect(settings.allowedHosts).toContain('127.0.0.1');
    expect(settings.allowedHosts).toContain('tetris.example.com');
    expect(settings.allowedHosts).toContain('play.example.com');
    expect(settings.allowedHosts).toContain('arcade.example.net');
    expect(settings.allowedHosts).not.toContain('0.0.0.0');
  });

  test('uses VITE_PUBLIC_APP_URL as a public URL fallback for allowed hosts', () => {
    const settings = readViteRuntimeSettings({
      HOST: '0.0.0.0',
      VITE_PUBLIC_APP_URL: 'https://play.example.com',
    });

    expect(settings.publicAppUrl).toBe('https://play.example.com');
    expect(settings.allowedHosts).toContain('play.example.com');
  });

  test('actual config requires the requested dev and preview ports', async () => {
    const config = await loadActualViteConfig({});

    expect(config.server?.strictPort).toBe(true);
    expect(config.preview?.strictPort).toBe(true);
  });

  test('actual config uses explicit public URL hosts without allowing wildcard hosts', async () => {
    const config = await loadActualViteConfig({
      HOST: '0.0.0.0',
      PORT: '8080',
      PUBLIC_APP_URL: 'https://tetris.example.com:8443',
      ALLOWED_HOSTS: 'play.example.com',
      HMR_CLIENT_PORT: '443',
    });
    const serverAllowedHosts = config.server?.allowedHosts;
    const previewAllowedHosts = config.preview?.allowedHosts;

    expect(config.server?.host).toBe('0.0.0.0');
    expect(config.server?.port).toBe(8080);
    expect(config.server?.hmr).toMatchObject({ clientPort: 443 });
    expect(config.preview?.host).toBe('0.0.0.0');
    expect(config.preview?.port).toBe(8080);
    expect(serverAllowedHosts).not.toBe(true);
    expect(previewAllowedHosts).not.toBe(true);
    expect(serverAllowedHosts).toEqual(expect.arrayContaining(['tetris.example.com']));
    expect(serverAllowedHosts).toEqual(expect.arrayContaining(['play.example.com']));
    expect(previewAllowedHosts).toEqual(expect.arrayContaining(['tetris.example.com']));
    expect(previewAllowedHosts).toEqual(expect.arrayContaining(['play.example.com']));
    expect(serverAllowedHosts).not.toEqual(expect.arrayContaining(['0.0.0.0']));
    expect(previewAllowedHosts).not.toEqual(expect.arrayContaining(['0.0.0.0']));
  });
});
