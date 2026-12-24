# Agent Guide — src/homebridge-ui/public/

Browser-side Homebridge UI client. This folder is **browser-only** and has its own build:
- Compiled by `tsc -p ./src/homebridge-ui/public/` (its own `tsconfig.json`).
- Bundled with **browserify + esmify** (`npm run build-ui`) into `dist/homebridge-ui/public/bundle.js`.
- Non-TS assets (HTML, CSS, `images/`) are copied to `dist/` by `npm run build-static`.

Rules:
- **No Node.js APIs.** This runs in the browser; don't import `node:*` modules. You may import shared browser-safe modules from `../../` (types, `utils.js`, `log-error.js`).
- **Icons are loaded by name at runtime.** Appliance cards fetch `./images/icon-<lowercased-type>.svg` (see `cards.ts`; the name is `appliance.type.toLocaleLowerCase()`). To add an appliance type, drop the matching SVG into `images/`.
- The UI talks to the server (`src/homebridge-ui/server.ts`) over the `@homebridge/plugin-ui-utils` IPC bridge (`client-ipc.ts`); it does **not** talk to the Home Connect API directly.
- After changes, run `npm run build` (or at least `build-ui`) and `npm run lint`; type-aware lint applies to these files too.
