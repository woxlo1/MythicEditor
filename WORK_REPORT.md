# MythicEditor work and verification report — 2026-10-11

## Continued implementation — 2026-12-28

- Save responses no longer replace a newer draft typed while an earlier request is in flight. Applied to entry and whole-file editors; the newer draft stays dirty and uses the returned server hash for its next save. Added focused tests for both outcomes. Web tests: 29 passed; production build passed.
- Added Core coverage for two editors reading one version, one saving, and the stale save being rejected without replacing the winner. Added a stale whole-file restore case after another editor saved. Core test suite passed, including both cases. Same-user two-tab Core browser check showed a conflict view containing the server value and left the local draft intact.
- The Core preview now issues separate `LocalTester` and `SecondTester` tickets. Opening both in the same in-app browser context shares one cookie name; the second ticket replaces the first session cookie, so the first tab is rejected by CSRF. This browser profile cannot hold both users at once. Different-user UI conflict therefore remains unverified; separate browser profiles are required. The Core two-editor test covers the backend conflict independently.
- Added an initial live Skill test path: the UI requires saved content and a confirmation, the new `mythiceditor.test` permission gates the API, and the Paper bridge checks the authenticated online player's `mythicmobs.command.test.cast` before dispatching `/mm test cast <skill>` on the main thread. It uses that player as caster at their current position. The MythicMobs command/permission are documented at https://wiki.mythiccraft.io/mythicmobs/Commands-and-Permissions. The response reports dispatch/refusal; actual cast errors still appear in in-game feedback and server logs.
- Live casting could not be verified: the Core preview has no MythicMobs/Paper runtime and correctly reports MythicMobs unavailable. Mob spawning, explicit target/location selection, structured runtime error capture, and a real cast remain incomplete. Use a disposable Paper world, grant `mythiceditor.test` and MythicMobs' test-cast permission, and run a saved harmless Skill to verify.
- Build note: root Java compilation succeeded. Forced root `test --rerun-tasks` then failed while Gradle cleaned stale `processResources` outputs under OneDrive; running `:core:test --rerun-tasks` independently passed. Web `npm test` (29) and `npm run build` passed after the latest UI edits.
- Remaining Phase 1–3 work continues: wider diagnostics/translations, richer node/timeline/YAML mapping, bbmodel meshes and additional animation interpolation, particle/hitbox preview, and Paper/ModelEngine comparison. Existing griffin browser seek verification is documented above; the current manual-seek check was not repeated in this pass.

## Continued work — 2026-12-28

- Shared-history revision listing now filters to backups that contain the currently opened file (bounded to 100 and 2 MiB per snapshot, with path/symlink checks). This prevents irrelevant timestamps from appearing and failing on selection. Added Core coverage for per-file filtering and traversal rejection.
- Kept the editor's selected timestamp stable while a snapshot request is pending and ignored stale responses when the user switches revisions or closes the dialog. Monaco now ignores matching model flushes so opening/saving the same server value does not mark the document dirty.
- Verification: Core suite passed using `gradlew.bat :core:test --offline -PcoreOutput=<unique temp dir>`; Web suite 27/27 passed; production Web build passed. Initial Gradle invocation without the isolated `coreOutput` property could not locate test classes; rerunning with the established test output property passed.
- The previously open browser tab had an expired session; a fresh one-use Core test link was started for the follow-up UI verification below. This is a test adapter session, not Paper.
- Follow-up browser verification completed on a fresh local Core/Noop session: created multiple temporary `Skills/demo.yml` revisions, confirmed only that file's backup timestamps appeared, selected a revision and saw the `a=3` → `a=2` diff, staged restore, saved, and reloaded to confirm `a=2` remained. This does not cover concurrent multi-user changes or actual Paper permissions/runtime.
- With autosave enabled in the same disposable browser project, changed the value to `a=9`, confirmed autosave reached Saved, restored the earlier `a=2` backup, and confirmed it autosaved to Saved. The UI showed `a=2`; this verifies autosave/restore ordering in the Core test session only.
- Next: implement and test the independent runtime test-request UI/backend boundary, then continue timeline/YAML and Phase 1 diagnostics/localization. Paper/MythicMobs/ModelEngine runtime jars are unavailable, so live cast and model compatibility remain unverified.

## Current handoff follow-up — 2026-12-27

### Latest safety follow-up

- Local Core browser: private griffin.bbmodel (4.10, 993 elements, 31 animations, 56293 numeric keys) revealed an obscuring hidden box. Honored visibility, verified textured body and pose changes by manually seeking idle from 0 to 0.6s. Mixed step/linear sampler tested forwards and backwards. Web 27 passed, production build passed. No Blockbench or ModelEngine side-by-side measurement yet.

- Model → Beacon.bbmodel demo: local Core browser showed textured cubes and Swing playback advancing, then pause. Web 25 passed including inherited rotation, translation, scale and face texture assignment. Production build passed. Supports inline outliner groups and numeric linear tracks. Mesh geometry, expressions, separate group tables and other interpolation need more work. Verify using a licensed ModelEngine server and corresponding exported asset by comparing bind pose and Swing at 0/0.5/1 seconds.

- File editor: admin + edit users can compare and stage whole-file snapshots from the last 100 project backups (2 MiB limit). Normal autosave/hash checks apply. Entry history stays browser local. Missing file versions return 404. Next: filter timestamps per file and verify concurrent restores in browser.
- Core tests passed with gradlew.bat :core:test --offline -PcoreOutput=C:/temp/mythic-check (use a unique local directory outside OneDrive). Snapshot content and traversal covered. Web build passed.

- Run `npm --prefix web run build` then `gradlew.bat :core:flowPreview`. Open the one-use local link, Skills → Demo → Flow. Test sources only, temporary project, loopback, Noop adapter. Stop with Ctrl+C.
- Browser on Core: edited damage a=2 to 7, saved and reopened after reload. Unknown attribute, targeter and trailing comment survived. Nested card and its actions disabled. Timeline changed delay 10 to 30, later rows showed 30t / 1.5s, saved and reopened as delay 30. Web 24 passed and production build passed.
- Paper, MythicMobs and ModelEngine runtime jars absent from workspace. Install with the built editor on isolated Paper, issue an editor link in game, repeat Demo on a disposable skill, reload, compare casts and animation timing with client and inspect logs. Shared restore, in-game testing and bone playback still pending.

- Flow line reconstruction preserves uniform LF/CRLF style and whether a final newline exists. Added round-trip tests for both conventions; mixed newline files still normalize to CRLF if any CRLF exists. Web tests: 24 passed; web production build: passed.
- Next priorities: an isolated Core-backed browser test harness, safe handling of mixed line endings, complete GUI/YAML round-trip tests, and real shared history. Paper/MythicMobs/ModelEngine end-to-end verification remains outstanding.

- Flow now disables edits, reorder, duplicate and delete on list items adjacent to ambiguous comments or containing nested/multiline content; insertion after such an item is also refused. A focused safety-classification test was added. This is conservative and does not establish full lossless editing or browser save/reload verification.
- `npm test`: 23 passed; `npm run build`: passed. The Core test adapter and HTTP server have no ready-to-run standalone entry point; an isolated browser test harness and Paper/ModelEngine runtime checks remain outstanding.

- Flow no longer treats deeper nested list items as independent nodes within a skill section. Nested/multiline list item moves, duplication and deletion remain unsafe and need dedicated handling before claiming lossless GUI editing.
- Environment review: `EditorHttpServer` and `NoopMythicAdapter` exist, but no standalone development-server entry point was located; authentication normally requires a ticket issued from the Paper plugin. No Paper/MythicMobs server was started and no browser save/reload verification was performed in this pass. Next: build an isolated test harness using the existing Core and temporary fixture files, then verify Flow through the browser.

- Flow now recognizes YAML indentationless sequences (`  Skills:` followed by `  - ...`), and prevents moving a node across distinct skill sections. Mob reference diagnostics recognize the same sequence style. Web tests: 22 passed; production build passed. Flow UI behavior itself remains unverified in a browser.
- Browser investigation: no connected MythicEditor tab or running authenticated Paper session was available. Full UI save/reload verification needs a running Paper server, MythicEditor/MythicMobs, and an in-game issued editor link; automated helper tests do not verify the UI or server persistence.

- Fixed Flow parameter edits that could modify targeter arguments instead of mechanic arguments. Complex quoted/nested syntax is now rejected with a Code view notice. Regression tests cover preserving unknown attributes, targeters, and comments.
- Web tests: 22 passed; production web build passed. Browser interaction and Paper/ModelEngine integration remain unverified.
- Remaining: Phase 1 translations, reliable diagnostics and YAML GUI synchronization; Phase 2 node/timeline editing, shared history and game tests; Phase 3 actual 3D geometry, textures, animation and ModelEngine integration. Next: verify Flow handling of YAML indentation and sections before extending edits.

### Repository synchronization — 2026-12-28

- Fetched `origin` before publishing; remote `main` had no commits beyond the local base.
- Pushed the accumulated work with a normal non-force push directly to `origin/main`.
- Verified `origin/main` at `94669809a24bc2848b8fd6e69e06fa3c397c069d` using `git ls-remote`.
- No Pull Request was required because direct push to `main` was accepted by the repository.
- Current verification after the push: `npm test` PASS (16), `npm run build` PASS, Core production/test source compilation PASS. Core test execution remains blocked by the OneDrive reparse-point result file described below.

- Reviewed the handoff instructions and Phase 1 reference image. The image is treated as a UI/layout reference, not as authoritative MythicMobs syntax.
- Added a shared web locale layer in `web/src/lib/i18n.ts` with Japanese/English switching, browser-language fallback, and localStorage persistence.
- Added the locale selector to the top bar and translated the main navigation, editor section, autosave label, permission notice, loading state, logout, and session-expiry screen.
- Added client-side syntax diagnostics for tab indentation, unclosed quotes, and unbalanced `{}` / `[]` blocks. Unknown addon keys remain informational rather than being rejected.
- Added an in-editor diagnostics panel with severity counts, locations, and click-to-jump navigation in addition to Monaco markers.
- Added the first Phase 2 slice: a Skill `Flow` view that maps existing `Skills:` list lines to editable cards, supports safe reordering and adding catalog mechanics, and preserves unsupported lines as Raw nodes.
- Added an estimated Timeline tab sourced from the same nodes. It plots explicit `delay` values in ticks and clearly labels the result as a preview rather than authoritative server timing.
- Added selected-node parameter controls in Flow view. Known catalog parameters update the original skill line in place; unknown parameters and addon syntax are retained.
- Added Flow node duplication and deletion, scoped to the selected YAML list line.
- Promoted locale state to an app-wide provider and translated Dashboard status, operation controls, and recent-change labels.
- Added browser-local edit history for entries: snapshots before save, persistent list, changed-line preview, and restore-to-dirty-state. This is explicitly not shared server history.
- Started Phase 3 with a local `.bbmodel` preview foundation: JSON loading, model metadata, outliner/animation inspection, and a lightweight cube SVG preview with explicit unsupported-feature notices.
- Added preview-only circle/box/sphere range overlays and particle markers with explicit non-authoritative behavior warnings.
- Added animation selection, playback toggle, and scrubber state to the model preview; bone deformation remains explicitly unsupported.
- Added display of embedded `data:image/*` textures from `.bbmodel` files; external URLs and uploads remain intentionally unsupported.
- Extracted bbmodel parsing, animation-name, bounds, and safe embedded-texture logic into a testable module. Added three focused regression tests; Web suite is now 19/19.
- Added Mob diagnostics for unresolved `skill:` / `metaskill:` references and informational notices for custom or unindexed Mob `Type` values. Added regression coverage; Web suite is now 20/20.
- Moved structural and Mob-reference diagnostics into a Monaco-independent module, avoiding duplicate YAML syntax markers while preserving catalog-parameter checks in the editor provider.
- Added permission-gated Dashboard actions for project rescans and MythicMobs reloads, including busy-state protection and visible success/failure results.
- Existing uncommitted Phase 1 changes were preserved; no merge or reset was performed.

### Verification

| Check | Result |
|---|---|
| `npm test` | PASS — 16 tests |
| `npm run build` | PASS — TypeScript check and Vite production build |
| GitHub open PR query | BLOCKED — `api.github.com` connection failure |
| Paper/MythicMobs runtime verification | NOT RUN — no server/plugin runtime supplied |
| `./gradlew :core:test --no-daemon` | BLOCKED — Gradle 8.8 rejects the OneDrive reparse-point `core/build/test-results/test/binary/output.bin.idx`; Java test classes compile successfully |

The remaining Phase 1 work includes broader translation coverage, GUI/code synchronization tests, and live Paper verification. Phase 2 currently has only the basic Skill Flow slice; timeline, runtime test execution, history, and Phase 3 are not complete.

## Changes made in this pass

- Monaco completion now returns no suggestions when the cursor is inside a YAML/skill-line comment.
- Added quote-aware inline-comment stripping for client diagnostics, so trailing comments are not interpreted as mechanics/conditions/targeters and `#` inside quoted strings or unspaced hex color values is preserved.
- Added regression coverage for comment detection/stripping in `web/tests/completion.test.ts`.
- Corrected catalog audit reporting so fetch-state counts are separate from parse-state counts; a failed fetch is no longer double-counted as a parse state.
- Audit output explicitly marks the live official index counts as unobserved when a live fetch did not happen. The configured reference counts are not presented as a live wiki measurement.
- The Gradle wrapper script `gradlew` has executable permission set.

## Verification results

| Check | Result | Evidence / limitation |
|---|---|---|
| Catalog scraper Python tests | PASS | `python3 -m unittest discover -s tools/catalog/tests -v` — 16 tests passed |
| Python syntax | PASS | `python3 -m py_compile tools/catalog/*.py` |
| Monaco context TypeScript compilation | PASS | Global `tsc` compiled `web/src/monaco/context.ts` with `--strict` |
| TypeScript/TSX syntax transpile | PASS | 19 files transpiled with global TypeScript; syntax diagnostics: 0 |
| Comment regression checks | PASS | 5 direct Node assertions against the compiled context module |
| Catalog audit | INCOMPLETE (expected non-zero) | `python3 tools/catalog/audit_catalog.py`; name-count comparisons match configured reference values, but 865 entries remain unresolved and no live official index count was observed |
| Web test suite | SUPERSEDED | The 2026-12-27 follow-up ran `npm test` successfully; the older blocked result is retained as historical context |
| Full TypeScript typecheck / production web build | SUPERSEDED | The 2026-12-27 follow-up ran `npm run build` successfully; the older blocked result is retained as historical context |
| Gradle tests / plugin build | BLOCKED | Gradle wrapper could not download Gradle 8.8: `UnknownHostException: services.gradle.org` |
| Lint | NOT CONFIGURED | No lint script is defined in `web/package.json` |
| ZIP integrity | To be checked at packaging time | See delivery verification in the conversation |

## Current catalog snapshot (local bundled data only)

| Category | Bundled name entries | Entries with entry-specific parameter metadata | Fully verified against all official pages | Unresolved |
|---|---:|---:|---:|---:|
| Mechanics | 303 | 51 | 0 | 299 |
| Conditions | 197 | 25 | 0 | 195 |
| Targeters | 93 | 18 | 0 | 93 |
| Placeholders | 278 | Not inventoried per argument signature | 0 | 278 |
| **Total unresolved** |  |  |  | **865** |

The counts above describe the checked-in local catalog and audit state. The 303/197/93 values are configured reference counts and were not independently measured from a live official index in this run. An entry with parameter metadata is not automatically fully verified. Placeholder argument signatures, contexts, version bounds and external-provider attribution are not exhaustively audited yet.

## Remaining work

1. Restore network/dependency access, run the full web tests/typecheck/production build and Gradle test/build.
2. Fetch and compare the live official indexes for Mechanics, Conditions, Targeters and Placeholders; retain per-request status and timestamp.
3. Review every unresolved item listed in `tools/catalog/data/params/catalog-audit-report.json` and complete per-page parameter/context/version verification.
4. Inventory placeholder argument signatures and clearly separate MythicMobs-provided placeholders from external plugin providers.
5. Add end-to-end Monaco provider tests for actual suggestion ranges, replacement behavior, diagnostics and version-specific metadata.

**Overall status: partial improvement delivered; the requested complete official-doc audit and full project build are not complete.**

## Follow-up: bbmodel interpolation and edit race safeguards

- Extended the rig sampler to evaluate Blockbench `catmullrom` and `bezier` segments while retaining Three.js linear/slerp sampling for linear segments and supporting step keys in mixed tracks.
- Bezier sampling uses per-axis time/value handles, with linear default handles when they are omitted. Added regression tests for Catmull-Rom curvature, explicit Bezier handles, default Bezier handles and existing backwards step/linear scrubbing.
- In the earlier pass, the available editor tab had an expired session. The fresh Core preview session and griffin browser verification are recorded below.
- The supplied local `griffin.bbmodel` was parsed directly by the rig module: 993 cube elements, 78 bones, 31 clips and 56,293 keyframes were accepted; the file contains linear and step interpolation. Correction after browser inspection: its 256×256 texture named `griffinboss.png` is embedded as a data URI. No external texture file is required.
- Paper/ModelEngine parity remains unverified. The `RigStage` range and particle overlays remain illustrative markers, not MythicMobs-derived geometry or particle simulation. Expressions and non-numeric key values remain unsupported and are surfaced as warnings.
- Latest Web verification: `npm test` PASS (32 tests); `npm run build` PASS (TypeScript check and Vite production build).
- Core verification: `:core:test --offline --rerun-tasks` PASS; this includes external-save conflict, two-editor stale-save and stale-history-restore conflict cases. This remains adapter/unit coverage, not a two-user Paper session.
- Localized Phase 3 warning text in Japanese for missing textures, unsupported geometry/outliner/animators, invalid keyframes and unsupported interpolation/animations. The original unsupported interpolation name remains visible in both locales.
- After the warning localization, `npm test` PASS (33 tests) and `npm run build` PASS.
- Existing save-race protection preserves newer local text when an earlier save returns; Core tests cover stale writes and restoring an older snapshot after another editor has saved. A true two-user browser run remains blocked in one browser profile because the editor session cookie is shared; use two isolated browser profiles plus two valid tickets to verify that path end to end.

### Remaining actionable work

1. Complete a real two-user browser race and restore test with isolated browser profiles and valid editor tickets; test auto-save against the same race.
2. Browser-test Flow, timeline and bbmodel manual seeking with a valid session; compare supported animations with Blockbench/ModelEngine and record observed differences.
3. Expand the game test UI beyond the current saved-skill cast as the authenticated player at their current location; Mob selection, custom target/location, runtime result capture and Paper/MythicMobs execution need implementation or an available runtime.
4. Continue Phase 1 catalog/translation and diagnostics audit; the bundled catalog audit still lists unresolved source entries and has no exhaustive live official-doc verification.
5. Improve attack-volume and particle previews using actual effect parameters and clearer unsupported-feature states.

## Follow-up browser verification: griffin, Flow, and concurrent sessions

- Started the repository's existing `:core:flowPreview` server (Core plus `NoopMythicAdapter`, not Paper) and opened two freshly issued tickets in separate host-only browser sessions (`127.0.0.1` and `localhost`). Both UI headers showed distinct test users, LocalTester and SecondTester.
- Loaded the supplied griffin model through the Model screen. The UI showed 993 cube elements, its embedded `griffinboss.png` texture, the nested outliner and 31 animation choices. In browser playback, `idle` (6 seconds) and `attack_1` (1.8 seconds) both advanced; pause and manual seek to 2.5 seconds worked. The 3D preview rendered the textured model. No external texture was needed.
- Opened the same Demo skill in both sessions. Tester A changed the mechanic argument from `a=2` to `a=3`; tester B changed it to `a=4`. After A saved, B's save showed `File changed externally` and displayed A's server version. Cancelling kept B's full `a=4` draft in the Flow input.
- Enabled auto-save for tester B, changed the draft to `a=5`, and waited for the debounce. Auto-save surfaced the same external-change conflict and retained the `a=5` local draft; it did not silently overwrite A's version.
- In tester A, changed the Flow timeline delay from 10 to 20 ticks, saved, returned to the skill list, reopened the skill, and confirmed Flow showed `delay 20` while Timeline showed 20 ticks (1 second). This verifies a Core test-server save/reopen, not MythicMobs runtime timing.
- Switched the same screen Japanese → English → Japanese; navigation, autosave, timeline labels and skill-test text changed with the locale.
- The user-visible geometry was rendered, but no Blockbench screenshot comparison or ModelEngine/Paper runtime comparison was made. The preview's particle/range guides remain illustrative.
- The isolated Core server and test data were temporary and have been stopped; no application code or test fixture was changed during this browser verification pass.

### Browser follow-up remaining

1. Exercise browser history restore and the server backup restore against another session's intervening edit; this pass verified save conflicts and auto-save conflicts but did not drive the history/restore UI in two sessions.
2. Repeat model comparison against Blockbench and ModelEngine/Paper when a safe comparison setup and plugin runtime are available.
3. Extend the game-test UI to Mob choice, target player and execution location. Current UI only casts a saved skill as the authenticated player at their current location; the Core test server has no MythicMobs and cannot validate game execution.

## Follow-up: shared history restore race (2026-12-29)

- Started a fresh local `:core:flowPreview` server with the `NoopMythicAdapter`; opened two fresh tickets in separate host-cookie browser sessions and confirmed the headers showed LocalTester and SecondTester. This is a Core browser test, not a Paper test.
- Saved a Flow change (`delay 10` → `delay 12`) in the first session. The second session opened the same file and saw the shared server-history action. The history picker listed the server backup and rendered a line diff (`delay 12` versus `delay 10`).
- Restored the earlier backup into the first editor, then saved a newer `delay 15` edit from the second session. Saving the first session's stale restore showed `File changed externally`, displayed the latest server text, and retained the restored `delay 10` in the local editor. No silent overwrite occurred.
- The local harness grants restore permission to both test users, so unauthorized history access was not browser-tested here. Core permission and stale-restore tests remain the automated coverage; a dedicated browser identity without restore permission is still needed for the UI visibility/403 path.
- The isolated preview server was stopped after the check. No fixture or application file was changed by the browser run.

### Remaining actionable work after shared-history check

1. Expand the game-test UI/runtime boundary where supported; current action is a saved-skill cast as the authenticated player at their current location. Mob choice, custom target/location and actual runtime result capture need MythicMobs/Paper support.
2. Continue Phase 1 catalog, localization and diagnostic coverage; perform a systematic missing-translation and catalog audit.
3. Continue Phase 2 node/timeline/YAML mapping and add browser checks for edge cases not covered by the current save/reopen test.
4. Improve Phase 3 attack-volume and particle previews using actual supported effect parameters; compare bbmodel output with Blockbench/ModelEngine when those runtimes are available.
5. Paper/MythicMobs/ModelEngine parity remains unverified because this local preview contains no server or plugin runtime. For live verification, provide a test Paper server with compatible MythicMobs and ModelEngine jars plus a game client/player session; compare model bind pose/animations and cast selected skills against the editor preview.

## Follow-up: catalog parameters and range guides (2026-12-29)

- Expanded bundled `heal`, `delay` and `summon` parameter descriptions from the official MythicCraft Wiki pages: [heal](https://wiki.mythiccraft.io/mythicmobs/Skills/Mechanics/heal), [delay](https://wiki.mythiccraft.io/mythicmobs/Skills/Mechanics/delay), and [summon](https://wiki.mythiccraft.io/mythicmobs/skills/mechanics/summon). Added heal tags/overheal options, corrected Delay's named argument to `ticks` while retaining positional delay support, and added documented summon options including onSummon, vertical spread, velocity, faction and ownership/parent settings.
- Added a Core catalog regression test for those entries. `:core:test --offline --rerun-tasks` PASS (79 tests). The first run exposed a mistake in the new test helper (it treated normalized parameter objects as strings); the helper was corrected and the complete suite passed.
- Added selectable None/Sphere/Circle/Box manual range guides and a radius control to the 3D stage. The display explicitly says the guide is not derived from Skill YAML and does not claim ModelEngine parity. Reduced box opacity and changed the circle from a wireframe mesh (which showed distracting radial spokes) to a translucent disk after browser inspection.
- Browser checked the local Core preview's Beacon model, texture and outliner, then changed range shape and radius in the UI. Circle and box rendered; sphere selection was accepted. This is a local Core preview check only; attack geometry and particle simulation are not connected to real MythicMobs skill effects.
- `npm test` PASS (33 tests); `npm run build` PASS (TypeScript and Vite production build). The Core browser preview was stopped after checking.

### Remaining actionable work after this pass

1. Continue systematic Phase 1 catalog and translation coverage. A non-exhaustive catalog audit still reports many pages with untracked parameter metadata; addon/version-specific syntax must remain informational and unknown values must not be rejected.
2. Expand the live game-test workflow only where MythicMobs APIs/commands permit; current runtime bridge tests saved-skill cast as the authenticated player at their current location. Mob selection, arbitrary target/location and runtime outcome capture remain incomplete without compatible Paper/MythicMobs.
3. Finish Phase 2 node/timeline/YAML synchronization and add interaction coverage for edits that include unsupported nested structures.
4. Expand model geometry and animation support beyond textured cubes and numeric point tracks. Blockbench and ModelEngine/Paper side-by-side compatibility is still unverified; expressions/non-numeric values and additional bbmodel constructs need comparison against real assets/runtime.
5. Range/particle guides remain manually configured illustrations; they do not visualize parsed attack or particle mechanic parameters. A real Paper + MythicMobs + ModelEngine environment and game client are still required for those live comparisons.
