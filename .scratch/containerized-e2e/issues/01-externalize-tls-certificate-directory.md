# 01: Externalize TLS certificate directory

**What to build:** Let the Node server load its TLS certificate and key from an explicitly configured directory while preserving current local-development behavior when no override is supplied. This creates the small configuration seam required by the canonical E2E container.

**Blocked by:** None (can start immediately)

**Status:** done

- [x] `APP_TLS_CERT_DIR` optionally selects the directory containing `<hostname>.pem` and `<hostname>.key`.
- [x] Without `APP_TLS_CERT_DIR`, the server keeps using the current developer-local certificate directory and local HTTPS setup remains unchanged.
- [x] An absolute container certificate directory works without copying private key material into the mounted workspace.
- [x] A missing certificate or key reports the effective certificate location clearly.
- [x] Automated coverage verifies the default and overridden configuration behavior.
- [x] `npm run lint` and `npm run test` pass with coverage thresholds intact.

## Comments
- Commits `437c218` and `43319cc`: externalized the Node TLS certificate directory via `APP_TLS_CERT_DIR`, preserved the local default, documented the configuration, and added default/override coverage.
