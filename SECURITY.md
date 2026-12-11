# Security policy

## Reporting a vulnerability
Please report security issues privately through GitHub: **Security tab, "Report a vulnerability"** on this repository.
Do not open a public issue for a vulnerability. You can expect an acknowledgement within a few days.

## Scope and safety notes
- This project is provided "as is", without warranty (see `LICENSE` and `data/LICENSE.md`).
- The published package has no runtime dependencies, makes no network calls and has no install-time scripts (`preinstall`/`install`/`postinstall`/`prepare`).
- The maintainer-only data scripts (`npm run data:fetch`, `npm run check:lta`) are never run on install. `data:fetch` calls the public Wikidata query service; nothing else goes over the network.
- No secrets are needed or committed.
- Only the latest published version is supported.
