# research-vite-deployment-config

type: knowledge
source_job: 5d297051-9166-45e4-acdf-f02b56e9bbf9
job_name: eval-motrxotg
confidence: scanned-not-verified
created: 2026-05-06T08:23:14.329Z

## Findings

- **confidence_tag**: [research-verified]
- **researched**: Vite host, port, preview, HMR, env variable, and allowed-host behavior for custom-domain/external access.
- **key_findings**: ["Vite server.host can be set to 0.0.0.0 or true to listen on LAN/public addresses.","Vite server.port defaults to 5173 and preview.port defaults to 4173; strictPort can force failure instead of silently switching ports.","Vite server.allowedHosts should use explicit controlled hostnames; docs warn against allowing all hosts because of DNS rebinding risk.","Preview has parallel host, port, strictPort, allowedHosts, and headers options.","For reverse proxies or custom domains with different external ports, Vite HMR clientPort can be configured when needed."]
- **recommended_approach**: ["Implement vite.config.ts reading HOST, PORT, PUBLIC_APP_URL, and optional HMR_CLIENT_PORT from process.env.","Set strictPort true so external port mapping does not silently move to another port.","Derive allowedHosts from PUBLIC_APP_URL plus localhost defaults, avoiding allowedHosts true.","Document dev and preview commands with HOST=0.0.0.0 PORT=<port> PUBLIC_APP_URL=https://domain examples.","Expose only VITE_PUBLIC_APP_URL to client code if runtime display is needed; do not expose secrets."]
- **sources**: ["https://vite.dev/config/server-options","https://vite.dev/config/preview-options","https://vite.dev/guide/env-and-mode"]
