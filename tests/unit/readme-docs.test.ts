import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, test } from 'vitest';

const readme = readFileSync(join(process.cwd(), 'README.md'), 'utf8');

describe('README runtime configuration docs', () => {
  test('documents every public runtime environment variable by name', () => {
    for (const variable of ['HOST', 'PORT', 'PUBLIC_APP_URL', 'ALLOWED_HOSTS', 'HMR_CLIENT_PORT']) {
      expect(readme, `${variable} should be documented in README.md`).toMatch(
        new RegExp(`\\b${variable}\\b`),
      );
    }
  });

  test('covers local development, preview, custom-domain, and reverse-proxy usage', () => {
    expect(readme).toMatch(/dev server binds to `127\.0\.0\.1:5173`/i);
    expect(readme).toContain(
      'HOST=0.0.0.0 PORT=8080 PUBLIC_APP_URL=https://tetris.example.com npm run dev',
    );
    expect(readme).toContain(
      'HOST=0.0.0.0 PORT=5173 PUBLIC_APP_URL=https://play.example.com npm run dev',
    );
    expect(readme).toContain('HOST=0.0.0.0 PORT=5173 ALLOWED_HOSTS=play.example.com npm run dev');
    expect(readme).toContain(
      'HOST=127.0.0.1 PORT=5174 HMR_CLIENT_PORT=443 PUBLIC_APP_URL=https://tetris.local npm run dev',
    );

    expect(readme).toMatch(/preview` serves that bundle and defaults to `127\.0\.0\.1:4173`/i);
    expect(readme).toContain(
      'HOST=0.0.0.0 PORT=8443 PUBLIC_APP_URL=https://tetris.example.com:8443 npm run preview',
    );
    expect(readme).toMatch(/PUBLIC_APP_URL` is used to derive explicit `allowedHosts`/i);
    expect(readme).toMatch(/ALLOWED_HOSTS` adds extra comma-separated hostnames/i);
    expect(readme).toMatch(/Reverse-proxy or custom external HMR port example:/i);
  });
});
