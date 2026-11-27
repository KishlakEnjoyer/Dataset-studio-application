# Contributing

Run the setup instructions in README.md. The [developer guide in Russian](docs/developer-guide.ru.md) maps features to source files and walks through a new UI action and API endpoint. Use a synthetic fixture or the bundled example in reproducible bug reports.

| Check | Command from the repository root |
| --- | --- |
| Python tests | `uv run --project backend pytest backend/tests` |
| Python lint | `uv run --project backend ruff check backend scripts` |
| Python format | `uv run --project backend ruff format --check backend scripts` |
| TypeScript and ESLint | `npm run check:types` and `npm run lint` |
| Frontend unit tests | `npm test` |
| Browser integration | `npx playwright install chromium` then `npm run test:e2e` |
| Web production build | `npm run build` |
| Rust formatting | `cargo fmt --manifest-path src-tauri/Cargo.toml --check` |
| Rust compilation | `cargo check --manifest-path src-tauri/Cargo.toml --locked` |
| Desktop packaging | `npm run build:desktop` |
| Regenerate API types | `npm run schema` |

Browser integration runs the real authenticated API behind Vite. For the packaged backend, see [the packaging guide](docs/packaging.md).

From backend/, run `uv run python -m dataset_studio.benchmark --rows 50000` to time CSV import, profiling, paged search and histograms.

Read [the architecture](ARCHITECTURE.md) and [the roadmap](ROADMAP.md) before changing a workspace workflow.
