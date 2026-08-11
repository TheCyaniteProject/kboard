# KBoard

KBoard is a public-domain, local-first Kanban board built with Electron, React, and TypeScript. It works without an account or internet connection and saves the workspace on the local machine.

## Current features

- Create and delete multiple boards, lists, and cards
- An empty-workspace flow when no boards exist
- Per-board background customization
- Board import and export
- Drag-and-drop cards between lists
- Search, labels, descriptions, due dates, checklists, and completion state
- Automatic local persistence using an atomic JSON write
- Dark desktop interface, keyboard-focus states, and accessible alternatives for key actions
- Native Linux AppImage and portable Windows `.exe` packages
- No accounts, telemetry, hosted services, or required network connection

## Development

Requirements: Node.js 22 or newer and npm.

```sh
npm install
npm start
```

`npm start` launches the Vite development server and Electron application together. `npm run dev` is an equivalent command. The renderer can also be previewed in a browser, where it falls back to browser local storage.

## Workspace import and export

Use the native **File** menu beneath the window title bar:

- **Import Workspace…** (`Ctrl+O`) validates and imports a KBoard JSON file after confirmation.
- **Export Workspace…** (`Ctrl+Shift+S`) saves the complete workspace as readable, versioned JSON.

Imports replace the active workspace. Export important data before importing if you may need to restore it.

## Build

```sh
npm run build
npm run package:linux
npm run package:win
```

Packaged files are written to `release/`. Linux produces an AppImage. Windows produces a portable `.exe`.

## Local data

The Electron app stores `workspace.json` in Electron's platform-specific user-data directory. Writes go to a temporary file first and are atomically renamed to reduce corruption risk. Board background images are embedded in workspace data so they remain available if the original image moves.

KBoard does not use network services, accounts, or telemetry. The links in the Settings menu open in the system browser only when selected.

## License

The project is released into the public domain under the [Unlicense](LICENSE).

## Support and related work

If you like my work, please consiter [Buying me a Coffee](https://ko-fi.com/kieeeshadow)

This project was created under the [Open Software Project](https://github.com/TheCyaniteProject/osp-request-board).
