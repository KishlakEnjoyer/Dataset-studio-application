# Dataset Studio

[![CI](https://github.com/KishlakEnjoyer/Dataset-studio-application/actions/workflows/ci.yml/badge.svg)](https://github.com/KishlakEnjoyer/Dataset-studio-application/actions/workflows/ci.yml)
[![MIT License](https://img.shields.io/badge/license-MIT-blue)](LICENSE)
[![Desktop build matrix](https://img.shields.io/badge/desktop%20targets-macOS%20%7C%20Windows%20%7C%20Linux-555)](docs/packaging.md)

Dataset Studio is an open-source desktop workspace for exploring tabular data locally. Open a CSV, inspect its columns and distributions, review quality findings, and export the rows you need.

![Dataset Studio showing the overview of the bundled retail orders dataset](docs/overview.png)

## Features in 0.1.0

- CSV and TSV import with delimiter detection, encoding, header, decimal, and missing-value settings.
- Dataset metadata, missing values, distinct counts, duplicates, numeric statistics and an interactive column inspector.
- A virtualized explorer with server-side search, sorting, filters, column visibility and pinning, clipboard actions and selected-row CSV export.
- Histograms, category frequencies, data quality rules, a command palette, light and dark themes, and a persistent English or Russian interface. Switch the language in Settings → Appearance → Language.
- A bundled retail orders example and local recent-file history.

## Installation and development

Build a package for your platform using [the packaging guide](docs/packaging.md). For development, install Node.js 22.12+ (24 LTS in CI), [uv](https://docs.astral.sh/uv/getting-started/installation/), stable Rust and the [Tauri system prerequisites](https://v2.tauri.app/start/prerequisites/). macOS needs Xcode command-line tools, Windows needs the MSVC C++ build tools and WebView2, and Debian/Ubuntu needs the WebKitGTK 4.1 development packages.

On macOS or Linux

```sh
./scripts/setup.sh
npm run dev
```

On Windows PowerShell

```powershell
.\scripts\setup.ps1
npm run dev
```

The desktop starts and shuts down its Python service automatically. Setup creates backend/.venv and installs the locked dependencies. See [Contributing](CONTRIBUTING.md) for verification commands and the [developer guide in Russian](docs/developer-guide.ru.md) for editing, building, and profiling the application.

- Browser with the real local API — `npm run dev:web`.
- Frontend only, for layout development — `npm run dev:frontend`.
- Backend only — `cd backend`, then `uv run python -m dataset_studio.server`. The terminal prints the generated token and port for API development.

## Architecture and limits

React renders the workspace. Tauri manages the desktop integration and authenticated loopback connection. FastAPI caches analyses for one active Pandas dataset. Imports open the source file read-only.

v0.1.0 reads up to 32 MiB, 500,000 rows, 200 columns, or 2 million cells per dataset, whichever limit is reached first. Wide text is shortened in on-screen previews. Copy Cell and CSV export retrieve the full stored value. Existing files are protected when saving exports.

See [Architecture](ARCHITECTURE.md), [Roadmap](ROADMAP.md), [Changelog](CHANGELOG.md), and the [welcome screenshot](docs/welcome.png).

## License

MIT. See [LICENSE](LICENSE).
