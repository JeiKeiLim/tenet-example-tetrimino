import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const DEFAULT_DEV_PORT = 5173;
const DEFAULT_PREVIEW_PORT = 4173;
const LOCAL_ALLOWED_HOSTS = ['localhost', '127.0.0.1', '::1'] as const;

export interface RuntimeEnvironment {
  HOST?: string;
  PORT?: string;
  PUBLIC_APP_URL?: string;
  ALLOWED_HOSTS?: string;
  HMR_CLIENT_PORT?: string;
  VITE_PUBLIC_APP_URL?: string;
}

export interface ViteRuntimeSettings {
  host: string;
  devPort: number;
  previewPort: number;
  publicAppUrl: string;
  hmrClientPort?: number;
  allowedHosts: string[];
}

function parsePort(name: string, rawValue: string | undefined, fallback: number): number {
  if (rawValue === undefined || rawValue.trim() === '') {
    return fallback;
  }

  const port = Number(rawValue);

  if (!Number.isInteger(port) || port < 1 || port > 65_535) {
    throw new Error(`${name} must be an integer between 1 and 65535.`);
  }

  return port;
}

function normalizeAllowedHost(host: string | undefined): string | undefined {
  const trimmed = host?.trim();

  if (!trimmed || trimmed === '0.0.0.0' || trimmed === '::') {
    return undefined;
  }

  return trimmed.replace(/^\[(.*)\]$/, '$1');
}

function normalizeAllowedHostEntry(entry: string): string | undefined {
  const trimmed = entry.trim();

  if (!trimmed) {
    return undefined;
  }

  if (/^https?:\/\//i.test(trimmed)) {
    try {
      return normalizeAllowedHost(new URL(trimmed).hostname);
    } catch (error) {
      throw new Error(`ALLOWED_HOSTS contains an invalid URL: ${(error as Error).message}`);
    }
  }

  const withoutPort = trimmed.replace(/^\[([^\]]+)\](?::\d+)?$/, '$1').replace(/:\d+$/, '');

  return normalizeAllowedHost(withoutPort);
}

function hostnameFromPublicUrl(publicAppUrl: string): string | undefined {
  if (!publicAppUrl) {
    return undefined;
  }

  try {
    return normalizeAllowedHost(new URL(publicAppUrl).hostname);
  } catch (error) {
    throw new Error(`PUBLIC_APP_URL must be a valid absolute URL: ${(error as Error).message}`);
  }
}

function allowedHostsFromEnvironment(
  rawAllowedHosts: string | undefined,
): Array<string | undefined> {
  return rawAllowedHosts?.split(',').map(normalizeAllowedHostEntry) ?? [];
}

function uniqueHosts(hosts: Array<string | undefined>): string[] {
  return [...new Set(hosts.filter((host): host is string => Boolean(host)))];
}

export function readViteRuntimeSettings(
  env: RuntimeEnvironment = process.env,
): ViteRuntimeSettings {
  const host = env.HOST?.trim() || '127.0.0.1';
  const publicAppUrl = env.PUBLIC_APP_URL?.trim() || env.VITE_PUBLIC_APP_URL?.trim() || '';
  const allowedHosts = uniqueHosts([
    ...LOCAL_ALLOWED_HOSTS,
    normalizeAllowedHost(host),
    hostnameFromPublicUrl(publicAppUrl),
    ...allowedHostsFromEnvironment(env.ALLOWED_HOSTS),
  ]);
  const hmrClientPort = parsePort('HMR_CLIENT_PORT', env.HMR_CLIENT_PORT, 0);

  return {
    host,
    devPort: parsePort('PORT', env.PORT, DEFAULT_DEV_PORT),
    previewPort: parsePort('PORT', env.PORT, DEFAULT_PREVIEW_PORT),
    publicAppUrl,
    hmrClientPort: hmrClientPort === 0 ? undefined : hmrClientPort,
    allowedHosts,
  };
}

const runtime = readViteRuntimeSettings();
const publicAppUrlForClient = process.env.VITE_PUBLIC_APP_URL ?? runtime.publicAppUrl;

export default defineConfig({
  plugins: [react()],
  define: {
    'import.meta.env.VITE_PUBLIC_APP_URL': JSON.stringify(publicAppUrlForClient),
  },
  server: {
    host: runtime.host,
    port: runtime.devPort,
    strictPort: true,
    allowedHosts: runtime.allowedHosts,
    hmr: runtime.hmrClientPort === undefined ? undefined : { clientPort: runtime.hmrClientPort },
  },
  preview: {
    host: runtime.host,
    port: runtime.previewPort,
    strictPort: true,
    allowedHosts: runtime.allowedHosts,
  },
});
