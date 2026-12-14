# Third-party notices

The Skwyd Hub web apps in this folder (back office, admin site, POS web app, online ordering, signup, tracking) include code from these projects. Their license texts are in `LICENSES/` and must stay with any copy of this code.

| Project | Where it is used | License | Text |
| --- | --- | --- | --- |
| [TailAdmin](https://github.com/TailAdmin/free-react-tailwind-admin-dashboard), © 2023 TailAdmin | The original project setup this app started from (Vite, React, Tailwind) | MIT | [`LICENSES/TailAdmin-MIT.txt`](LICENSES/TailAdmin-MIT.txt) |
| [Tremor Raw](https://github.com/tremorlabs/tremor), Tremor Labs, Inc. | Components in `src/components/tremor/` (and `lib/`, `utils.ts`) | Apache License 2.0 | [`LICENSES/Tremor-Raw-Apache-2.0.txt`](LICENSES/Tremor-Raw-Apache-2.0.txt) |
| [Tremor dashboard template](https://github.com/tremorlabs/template-dashboard), © 2025 Tremor Labs, Inc. | Sidebar layout in `src/components/layout/app-layout/` and the data table in `src/components/tremor/data-table/` | MIT | [`LICENSES/Tremor-Dashboard-Template-MIT.txt`](LICENSES/Tremor-Dashboard-Template-MIT.txt) |

Tremor Raw files carry a `// Tremor <Component> [vX.Y.Z]` header. Some have local changes (for example `DatePicker.tsx`, see `AGENTS.md`).

These notices cover the third-party code only. They don't set a license for Skwyd Hub's own code.
