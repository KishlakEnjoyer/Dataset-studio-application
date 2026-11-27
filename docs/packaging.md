# Desktop packaging

The target must match the runner’s native Rust and Python architecture. Follow [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/) and run the project setup before building. Node and Python build tools are needed on the build machine. PyInstaller bundles the Python runtime and analytical packages into a sidecar that Tauri places alongside the desktop executable.

| Target | Command |
| --- | --- |
| macOS arm64 or Intel | `npm run build:desktop -- --bundles app,dmg` |
| Windows x64 | `npm run build:desktop -- --bundles msi,nsis` |
| Linux x64 | `npm run build:desktop -- --bundles appimage,deb` |

Outputs are written under src-tauri/target/release/bundle/. The release artifact workflow runs on version tags or manual dispatch and stores CI artifacts. Maintainers publish releases separately.

Each target needs verification before distribution. Run the command below, replacing the path with the generated binary in src-tauri/binaries for the current target.

```sh
uv run --project backend python scripts/smoke-sidecar.py "path-to-sidecar"
```

Then open the packaged app, load the built-in sample, import a real CSV using the native dialog, and close the app. Check that the backend child and its port disappear.

The project has no developer signing certificates or notarization configured. macOS Gatekeeper and Windows SmartScreen may restrict distributed development builds. Public installers require the maintainer’s signing and distribution setup.

## Application icon and display name

The toolbar, macOS bundle, and Windows executable and installer use the desktop icon set in `src-tauri/icons/`. To replace the set, run `npx tauri icon path/to/logo.png --output src-tauri/icons` with a square PNG. The files used by the desktop and frontend are referenced in `src-tauri/tauri.conf.json` and `frontend/src/components/ui.tsx`. [Tauri icon guide](https://v2.tauri.app/develop/icons/)

The macOS bundle contains English and Russian display names in `Contents/Resources/{en,ru}.lproj/InfoPlist.strings`. macOS uses its preferred language and the app bundle's display metadata. The app's language setting updates the window title immediately. [Apple bundle display names](https://developer.apple.com/library/archive/documentation/CoreFoundation/Conceptual/CFBundles/AboutBundles/AboutBundles.html)
