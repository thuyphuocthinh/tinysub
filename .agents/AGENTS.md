# AGENTS.md — TinySub Chrome Extension

## Installed Skills (Mandatory Reference)

Read the relevant `SKILL.md` in `.agents/skills/` before designing, coding, or reviewing:

- **UI & Accessibility:** `ui-ux-pro-max` (follow `design-system/tinysub/MASTER.md`), `web-design-guidelines`
- **Chrome MV3 Engineering:** `chrome-extensions` (official MV3 rules, icons, side panel, offscreen, CSP, async/await)
- **Code Quality & TypeScript:** `code-hygiene`, `clean-typescript`
- **SDD Workflow (`speckit-ai`):** `spec-create`, `spec-plan`, `spec-review`

## Non-Negotiable Operation Rules

- `sdd-first` — Every milestone/feature starts with `npx speckit-ai start "<slug>"`, writes `targets/*.md`, `plan.md`, `tasks.md`, previews each Phase Delta before disk writes, writes `review.md`, and closes with `npx speckit-ai done`.
- `layer-order` — Strict unidirectional imports enforced by `pnpm arch`: `src/domain -> src/engine -> src/extension | src/ui`. Never import between `extension/` and `ui/` (use typed `chrome.runtime` messages).
- `no-bypass-lint-or-types` — Zero `any`, `@ts-ignore`, `eslint-disable`, non-null assertions (`!`), nested ternaries, or multiline ternaries. All files `<= 350` lines, functions `<= 60` lines.
- `zero-binary-bloat` — Never commit `.wasm` or `.tzf.gz` model archives to Git; fetch on demand and persist in Browser Cache API (`tinysub-assets-v1`).
- `ui-no-jargon` — Never leak technical internals (`TinyASR`, `WASM`, `AudioWorklet`, raw MB/%) into end-user loading/error states; use SVG icons (no emojis), WCAG >= 4.5:1 contrast, visible focus rings, and `prefers-reduced-motion`.
- `micro-phasing-and-verify` — Limit each phase to 2–3 files. After every phase run `pnpm arch && pnpm typecheck && pnpm lint && pnpm test && npx speckit-ai hygiene` and stop for user confirmation.
