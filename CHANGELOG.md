# Changelog

All notable changes to edgeTTS are recorded here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow
[Semantic Versioning](https://semver.org/). `scripts/release-check.sh` requires a section for
the version being released.

## [Unreleased]

## [1.0.9] - 2027-01-01

### Security

- Upgrade the upstream WebSocket client `ws` to 8.23.4 to address denial-of-service
  issues in frame handling and decompression. The client keeps its 1 MiB payload limit
  and continues to disable compression.
- Update `glob` to 15.0.20 and `minimatch` to 11.0.31 to fix path exclusion, cache and
  CPU usage issues. The static server still uses a fixed root and wildcard routing.
- Update `parse5` to 8.1.1 in the web test suite and `js-yaml` to 4.3.3 in ESLint.
  Neither package ships in the production image.
- Pin pnpm 12.31.0 for source builds and CI to fix a path traversal issue in the global
  virtual store (GHSA-jg5c-8mvg-5wph). Container users can keep their existing settings.

## [1.0.8] - 2026-12-17

### Security

- Upgrade `semver` to 7.8.6 in the production image and to 7.8.6 and 6.3.2 in the
  development toolchain. Earlier releases can spend excessive CPU time parsing a crafted
  version range (GHSA-rfgr-cjwv-66j6). The image contains it only through Fastify, which
  checks plugin version ranges declared in code, so no request data reaches it.
- Upgrade `vite` to 6.4.6 in the development toolchain. Earlier releases let a development
  server exposed to the network execute arbitrary code (GHSA-p4f5-76q4-ffq7). The production
  image serves prebuilt assets and contains no Vite.

## [1.0.7] - 2026-12-11

### Security

- Upgrade `minimatch` to 11.0.10 in the production image and the development toolchain.
  Releases 11.0.6 to 11.0.9 let an options object with a `__proto__` key poison the shared
  matcher cache, changing how later calls match the same pattern, for example by ignoring case
  (GHSA-3924-r96c-gp9w). The image contains it only through `@fastify/static`, which edgeTTS
  configures for wildcard serving, so its `glob` and `minimatch` are loaded but never called.

## [1.0.6] - 2026-12-11

### Added

- Open a command palette with Ctrl+K (⌘K on macOS) or the search button in the header. It
  lists the actions available at that moment and finds every voice by name, language or
  gender, in any interface language. Actions include synthesize, cancel, play, download,
  preview, favorite, import, clear, undo, quality, reset and interface language. Arrow keys
  move through the list, Enter runs the highlighted entry, and Escape closes the palette and
  returns focus to where it was. Escape in the palette never cancels a synthesis, and an Enter
  still held from opening it runs nothing.
- Press / to jump to the voice search from anywhere outside a text field. In the voice list,
  type a voice's name to jump to it. A locale code such as "ja" jumps to that language's
  voices.
- When a voice search matches nothing, the list offers ways out: names close to a mistyped
  one, the matches a region or favorites filter is hiding, and clearing every filter at once.
  Choosing one moves focus to the voices it brought back.
- Notice when the selected voice does not speak the language of the text. The language is
  judged only from scripts that belong to one language, such as Chinese, Japanese kana,
  Korean and Thai, and never from Latin or Cyrillic. A note under the text offers a voice that
  does speak it, a favorite first, and the change can be undone. The note appears only once
  the text has settled on a language. Dismissing it hides it for that language and voice.
  Multilingual voices never trigger it, and Japanese voices are not flagged for short
  kanji-only text.
- Retry what failed where it failed. A voice catalog that did not load and a synthesis that
  failed each offer Retry, and a cancelled synthesis offers to start again.
- Show the connection state. The header shows Offline when the browser loses its connection,
  and the catalog reloads by itself once the connection is back. The API status is checked
  again when the page comes back into view after a minute or more.
- Mark each slider's default value on its track. On phones, a drag that crosses or lands on
  it gives a short vibration where the browser supports it.

### Changed

- Clear text acts at once, without a confirmation dialog. The Clear button turns into Undo in
  the same place, and Ctrl+Z (⌘Z) in the editor brings the text back until it is edited
  again. Restore defaults works the same way for speed, pitch, volume and quality. The text
  is still never stored.
- Announce a cancelled synthesis as a neutral status instead of an error alert. Alerts
  announce only their message, not the button beside it.
- Holding Ctrl+Enter synthesizes once instead of again on every key repeat. An Enter held
  while focus moves to Cancel no longer cancels the synthesis it just started. Ctrl+Enter with
  no text to read puts focus in the text instead of doing nothing.
- Give touch targets about 44px on touch screens. Small buttons, checkboxes, list rows, menu
  options and sliders mostly reach past their drawn edge, so the layout does not move.
- Show loading placeholders, the preview spinner and the first Connecting status only when the
  wait passes a quarter of a second, so a quick answer never flashes them first.
- Animate changes in place: new notes slide in from where they belong, earlier takes make
  room for a new one visibly, and the waveform draws in from its start. Reduced motion skips
  all of it.
- On phones, the header shows only a dot while the API status is Connecting or Healthy, and
  the command palette button is an icon. Problems such as Offline or Unavailable are still
  named. Below 400px the edgeTTS wordmark gives way to that name, so the header stays on one
  row in every interface language.
- Make the corner radii of nested surfaces concentric.
- Keep paragraphs from ending on a single word where the browser supports it.
- Have the text editor follow the writing direction of right-to-left text.

### Maintenance

- Add a `commit-msg` hook in `.githooks` that checks the co-author trailer of each commit.
  Enable it with `git config core.hooksPath .githooks`.

## [1.0.5] - 2026-12-04

### Security

- Upgrade `ws` to 8.23.0 in the Edge provider. Earlier 8.x releases let a peer that sends
  Ping frames while it stops reading make the process buffer automatic Pong replies until it
  runs out of memory (GHSA-37g9-w4hg-h9qr). edgeTTS only connects to Microsoft's endpoint as
  a client, but the fix limits pending Pongs on that connection as well.
- Upgrade `cross-spawn` to 7.1.2 in the development toolchain, fixing command and argument
  injection when batch files are spawned on Windows (GHSA-w3gc-668g-rf8f,
  GHSA-m6qr-m48x-3xhh). The production image does not contain it.
- Raise the TypeScript ESLint `minimatch` override to 11.0.8, which removes the quadratic
  pattern compile time of 11.0.0 to 11.0.6 (GHSA-cf2h-pxjq-68xw). Development only.
- Update the pinned CodeQL actions to 4.39.5.

## [1.0.4] - 2026-11-26

### Added

- Link the workbench header to the GitHub repository. The link opens in a new tab without
  giving the opened page access to the workbench, so the draft and the current take stay
  intact, and its accessible name is translated into all four interface languages. On phones
  the header tightens its spacing so the API status, language switch and link stay on one row
  down to a 320px-wide screen.
- Import a TXT file by dropping it on the text. While a file is dragged over the text, the
  sheet says it will import it. The dropped file goes through the same checks as Import TXT.
  Dropped text is left to the editor, and a file dropped while a synthesis runs is ignored
  instead of opening in the tab.
- Open the workbench in the browser's language on a first visit. 繁體中文 is used for Chinese
  in traditional script or from Taiwan, Hong Kong or Macau, and 简体中文 for other Chinese.
  English and Japanese are matched by language, and anything else still opens in 简体中文. A
  language chosen in the workbench is kept as before.
- Name the selected voice next to the synthesize button on phones, where the voice picker
  sits below the text. Tapping it scrolls to the picker and focuses the voice list.
- Compare voices and takes by ear:
  - **Voice preview.** The current voice's portrait is now a button, marked by a speaker
    badge, that plays a short line in the voice's own language, never the user's text. The
    line is matched to the locale, so written Chinese follows the region and Cantonese voices
    speak Cantonese. Languages without a written line read their own name and a date from the
    browser's locale data. The preview uses the current speed, pitch and volume at standard
    quality. The last 16 previews are kept in memory, so hearing one again sends no request.
    Pressing the button again, or choosing another voice, stops it.
  - **Earlier takes.** The last five takes stay below the player, the current one included,
    until they pass 64 MiB of audio. The newest take is always kept. Each earlier take shows
    its voice, settings, length and time, and can be played or downloaded on its own. Takes
    live in memory only. Their audio is released when they leave the list or the page.
  - **One sound at a time.** Previews and earlier takes play outside the page's player.
    Starting one pauses the current take, and playing the current take stops it. A preview
    that is still loading when the take starts is dropped.

### Changed

- Serve the web workbench compressed. The production build writes brotli and gzip copies of
  its text assets, and the server sends the one a browser accepts, so the main script drops
  from about 393 KB to 103 KB on the wire. `GET /api/voices` is compressed the same way and
  carries a weak `ETag`, answering `304 Not Modified` while the catalog is unchanged; the
  catalog is compressed once per voice-cache refresh, not per request. Speech streaming is
  unchanged.
- Keep the voice list out of unrelated renders. The list and each voice row are memoized and
  voice selection is a stable callback, so typing in the editor or synthesis progress no longer
  re-renders all voice rows, and moving the selection re-renders only the two rows it touches.
  With a 318-voice catalog at 4x CPU slowdown, the median keystroke drops from 14.6 ms to
  9.0 ms, the same as with a one-row list.
- Draw voice portraits only when they scroll into view, a few at a time in idle time slices,
  instead of all at once when the avatar chunk loads. Monograms still stand in until a
  portrait is drawn. The longest task while the catalog loads at 4x CPU slowdown drops from
  about 637 ms to about 200 ms, and scrolling the list draws portraits without long tasks.
- Keep Zod out of the browser bundle, shrinking the main script from about 393 KB to 303 KB
  before compression. The workbench validates the health and voices responses with small
  hand-written parsers that a test keeps in step with the shared Zod schemas, and imports
  limits from the new dependency-free `@edgetts/shared/limits` entry. A lint rule allows
  only type imports from the `@edgetts/shared` root in browser code.
- Make the synthesis flow work from the keyboard and with screen readers:
  - **Shortcut.** Ctrl/⌘+Enter now synthesizes from anywhere on the page, not only from the
    text, so a voice or setting can be changed and heard straight away. The voice search,
    the API key field, links and dialogs keep the keys for themselves.
  - **Focus.** Focus moves to Cancel when a synthesis starts, then to the take's Play button
    when the take is ready, or back to Synthesize after a cancellation or failure. Focus on
    any other control that is still usable stays where it is.
  - **Seeking.** In the player's timeline, the arrow keys seek by 5 seconds, Page Up and
    Page Down by 30 seconds, and Home and End jump to either end. The timeline reads out as
    time played of the total, for example "0:05 of 1:05".
  - **Announcements.** The status line no longer announces the received byte count every
    half second. It announces only the stage, and a finished take is announced as ready to
    play.
- Keep the workbench usable while a synthesis runs. The text becomes read-only instead of
  disabled, so it can still be selected, copied and scrolled. The voice list, favorites,
  filters and delivery settings stay enabled for the next take, and the current take keeps
  the voice and settings it was made with. Import and Clear stay disabled, because they would
  change the text being spoken.
- Say why the voice list is empty. While the catalog loads, placeholder rows stand in and the
  list is marked busy, instead of reporting that no voices match. A locked catalog asks for
  the API Key, and an empty catalog says no voices are available.
- Find voices by language name and order locales for the interface language:
  - **Search.** The voice search matches a locale's name in all four interface languages,
    so "日语", "Japanese" and "日本語" all find Japanese voices in any interface. It also
    knows common names that the locale names leave out, such as "粤语" or "Cantonese" for
    zh-HK and "东北话" for the Liaoning voice. Full-width letters match their normal forms.
  - **Order.** The locale filter and the voice list put the interface's own locale first,
    then the rest of its language, then all other locales sorted by their names in the
    interface language (pinyin for 简体中文, gojūon for 日本語), instead of by code from
    af-ZA. Favorites follow the same order.
  - **Type-ahead.** In the locale filter and the other drop-down menus, typing jumps to the
    first option whose code or name starts with the typed letters, opening the menu if
    needed. Pressing the same letter again moves to the next match.
  - **Names.** The Liaoning and Shaanxi Mandarin voices and the two Inuktitut locales now
    have names in every interface language, where browsers showed only their codes.
- Guard the text against accidental loss:
  - **Import.** An import that replaces existing text says so and offers Undo, which puts
    the previous text back until the text is next edited. This matches Clear, which asks
    first. The previous text is kept in memory only.
  - **Leaving.** While there is text, closing, reloading or leaving the page asks for
    confirmation. The text is still never written to browser storage.
- Show the API Key card where it is needed first. On phones it now comes before the text
  instead of below every setting. On wider screens it sits at the top of the settings
  column.
- Let password managers save and fill the API Key. The field is now marked as a password,
  where autocomplete used to be off. The workbench itself still keeps the key in memory only.
- Show synthesis progress in time instead of bytes:
  - **Status.** While audio arrives, the status line shows how much of it has arrived as
    time, with about what share of the take that is, for example "0:10 received (about
    25%)". Both qualities are constant-bitrate MP3 (48 and 96 kbps), so the bytes convert
    exactly. The share comes from an estimate of the take's length, made from the text and
    the speed, that stays within 10% for Chinese, Japanese, Korean, English and French
    samples. It never reaches 100% before the take is complete. The line updates about
    every second of audio instead of every 5.5 seconds.
  - **Seeking.** The player's timeline works while the take is still arriving. It spans the
    estimated length, marks the part received, and seeks anywhere within that part by
    pointer or keyboard, where it used to stay disabled until the end. Its length reads as
    an estimate until the take is complete, and screen readers hear the time played and
    the time received.
- Stream takes on iPhone. iOS has no MediaSource, so takes used to play only once they had
  all arrived. Where MediaSource is missing or cannot play MP3, takes now stream through
  Safari's ManagedMediaSource (Safari 17.1 and later), and the player disables remote
  playback, which that API requires. If the stream has not opened within 3 seconds, the take
  is fetched whole and played as before. Browsers with MediaSource are unchanged. This has
  not yet been confirmed on a physical iPhone.

### Fixed

- Stop the synthesize row from overflowing narrow phones. In English at 320 to 360 px, the
  count and the actions were wider than the screen. On phones the actions now get a
  full-width row below the count in every language, and the row stays put when Cancel joins
  it.

## [1.0.3] - 2026-11-17

### Security

- Upgrade static hosting dependencies to patched glob and minimatch versions,
  addressing GHSA-3g3m-2fjr-6pw4 and GHSA-g3hv-75wg-m249. Apply a scoped
  minimatch override for the existing TypeScript ESLint dependency without
  relaxing package release-age checks.

### Changed

- Use the digest-pinned official Bun 1.4.4 distroless image, simplifying runtime
  maintenance while preserving non-root execution, healthchecks, command overrides
  and license notices. Existing configuration and HTTP contracts remain compatible.
- Preallocate text-segmentation offsets and avoid lookup tables for astral text
  that fits in one segment. Preserve Unicode, CRLF and natural-boundary behavior.
  Local microbenchmarks show lower segmentation cost; they do not establish an
  improvement in upstream synthesis latency or end-to-end HTTP throughput.

## [1.0.2] - 2026-11-17

### Changed

- Move production containers to digest-pinned Distroless Debian 13 with glibc Bun
  1.4.4. Preserve UID/GID 1000, API contracts, healthchecks and read-only deployments.
  The container no longer includes a shell or an OS package manager; use logs, Bun
  commands or a separate debugging container instead of `docker exec sh`.
- Index cached voice IDs once per successful refresh and reuse the index across
  both synthesis paths. Preserve case-insensitive matching, expiration, empty
  catalogs, refresh failures and isolation of caller-owned results.
- Remove unused TypeScript sources and dependency CI metadata from runtime images,
  preserving JavaScript, package metadata, licenses, certificates and ICU. The
  Distroless runtime budget is 160 MiB; the measured amd64 filesystem is about
  144.07 MiB. This migration prioritizes a shell-free environment over Alpine size.

### Fixed

- Run published-image environment audits and build-cache canary checks through Bun
  so multi-architecture verification works without `env` or `grep` in the container.
  Credential checks retain name/value coverage without printing environment values.
- Prevent upstream errors from injecting log lines into smoke and benchmark output.
- Build before static analysis and run integration tests after concurrent static
  checks, preserving test isolation and the complete validation gate.

### Maintenance

- Update pinned GitHub Actions and the transitive glob dependency.
- Record reproducible runtime and CI experiments, their raw results and measurement
  limits. Local service microbenchmarks do not represent upstream TTS latency.

## [1.0.1] - 2026-10-25

### Fixed

- Reject an upstream stream that ends without audio with `502 UPSTREAM_ERROR` before
  sending success headers on both speech endpoints. Skip zero-length chunks without
  dropping the first audio bytes (#2).
- Support HTTP/HTTPS CONNECT proxies consistently for voice discovery and synthesis,
  with `HTTPS_PROXY` / `HTTP_PROXY`, lowercase equivalents, Basic authentication and
  `NO_PROXY` bypass. Keep TLS verification enabled, redact proxy credentials, and
  cancel pending CONNECT handshakes without silently falling back to direct (#3).
- Retain and revalidate the native Sec-MS-GEC v2 handshake fix shipped in v1.0.0 (#1).
  The old `msedge-tts` overlay and preload proxy shim are no longer needed.
- Pin the production runtime to Bun 1.4.4 for corrected `ws` proxy-agent and connection
  shutdown behavior. The proxy contract also requires all test connections to close.

### Verification

- Add empty-stream HTTP regressions and deterministic TLS proxy contracts for Node
  and the production Bun image, covering routing, authentication, bypass, proxy
  failures and cancellation. Run these contracts in CI before image publication.

### Security

- Add CodeQL analysis for JavaScript/TypeScript and GitHub Actions, with high/critical
  findings blocking publication, and scheduled dependency inventory and auditing.
- Audit development dependencies as well as runtime dependencies; update vulnerable
  build/test tools and constrain concurrently's shell-quote dependency to a patched version.
- Add a private vulnerability reporting policy and Dependabot Actions/Docker updates.
- Use per-verifier random HMAC keys for constant-time API key comparison without
  retaining reusable unkeyed fingerprints. Existing API keys remain compatible.

### Maintenance

- Add a manual CI check ablation experiment with seeded defects, per-command timings,
  detection matrices and explicit limits on interpreting omitted-check savings.

## [1.0.0] - 2026-10-24

### Security

- Upgrade runtime validation to patched Zod 4 and use its native OpenAPI converter, preserving
  request constraints and redacted validation logs. Refresh Fastify, fast-uri and ip-address
  to compatible patched versions; production dependency auditing reports no known advisories.

### Changed

- Replace `msedge-tts` and its lifecycle patch with a native Edge protocol client using
  `fetch` and `ws`, preserving streaming, cancellation, timeouts and session reuse.
- Restore Microsoft synthesis after the v1 handshake was rejected with HTTP 403 by generating
  Sec-MS-GEC v2 tokens with the matching version prefix. Cover captured tokens, frame parsing,
  connection lifecycle and voice catalog validation with offline regressions.
- Use `master` as the primary branch for CI, release ancestry checks and local release preflight.
  Development images now follow `ghcr.io/dejavumoe/edgetts:master`; the former `:main` tag stops
  receiving updates. Existing stable release tags and images are unchanged.

### Compatibility

- Existing HTTP APIs, authentication, configuration, audio formats and text limits remain
  compatible. No configuration migration is required for the native provider.
- Validation logs use Zod 4 issue codes; invalid enum and literal values now share
  `invalid_value`. Request values remain redacted, and public HTTP error codes are unchanged.

## [0.9.6] - 2026-10-11

### Fixed

- Keep synthesis running when Escape dismisses the interface language menu. An unhandled
  Escape still cancels the active request.
- Block synthesis while a TXT import is pending, including keyboard shortcuts, so the request
  and editor cannot refer to different text. Preserve edits and clears that supersede a read.
- Clear an unavailable active voice when a refreshed catalog is empty, and allow the favorites
  filter to be turned off after its last matching voice disappears.
- Remove the UTF-8 import BOM exactly once, preserving a leading U+FEFF in the actual content
  and enforcing the 20,000-code-point limit against the preserved text.
- Preserve idle timeout failures between audio reads instead of reporting a successful end.
  Cancel abandoned WebSocket initialization and ignore delayed close events from replaced sockets.
- Map upstream failures on the first audio read to HTTP 502 for both speech APIs, before
  streaming headers are committed.
- Apply immutable caching only to assets inside the web root; a parent directory named
  `assets` no longer causes the HTML entry point to be cached for a year.
- Use the configured `PORT` in the container healthcheck, retaining 8080 as the default.
- Recheck the highest published stable version before writing a GitHub release, so a delayed
  older release cannot move GitHub's latest marker backward.
- Give Nginx proxy test runs unique container names and clean up only resources they created.
- Discard and close segmented audio that arrives after iterator return, and preserve cancellation
  errors in non-segmented streams while releasing concurrency permits exactly once.
- Share an in-flight voice catalog refresh without sharing callers' failure policies: ordinary
  reads may use the cached catalog, while forced refreshes still report upstream failures.
- Keep reading the complete audio response when the browser's MediaSource quota is exhausted.
  Preserve buffered preview playback, then switch to the full downloadable recording while
  retaining playback position and paused state.

### Compatibility

- Existing API shapes, authentication, configuration and text limits are unchanged. The fixes
  include regression coverage for all 16 confirmed audit findings and the MediaSource quota case.

## [0.9.5] - 2026-10-05

### Changed

- Switch the production container and healthcheck to Bun `1.4.2`, pinned by image digest.
  Keep Node.js and pnpm for source builds and bare-metal deployments. Preserve API contracts,
  environment variables, port 8080 and the existing non-root UID/GID 1000.
- Reduce the amd64 container root filesystem from about 160 MiB to 97 MiB with the Bun musl
  runtime and pruned dependency tests, examples and documentation. Preserve ICU, TLS, runtime
  and package licenses, the WebUI and both speech APIs; enforce a 105 MiB image budget in CI.
- Build the platform-independent JavaScript once on the builder's native CPU, reuse the build
  cache in CI, and compress published layers with gzip level 9. Both target architectures run
  an offline final-image contract check, including real HTTP streaming, disconnect cancellation
  and queue release, before publication completes. CI also verifies graceful SIGTERM shutdown.
- Avoid allocating Unicode offset tables when short text already fits in a single segment.

### Security

- Authenticate protected routes before reading or parsing request bodies. Missing or invalid
  credentials take precedence over malformed or oversized bodies; authenticated request
  validation and the public health/WebUI routes are unchanged.
- Make container application code and assets root-owned so the non-root service cannot replace
  them, and exclude nested environment and npm configuration files from the build context.
- Update Fastify to `5.12.5`, fast-uri to `3.1.8` / `4.2.1`, and ip-address to `10.7.3` within
  existing dependency ranges, resolving the six known production dependency audit findings.

## [0.9.4] - 2026-10-05

### Added

- STranslate integration instructions in the English, Chinese and Japanese guides, with links to
  the [edgeTTS plugin](https://github.com/DejavuMoe/STranslate.Plugin.Tts.edgeTTS) and its installation
  package. The guides cover API token authentication, automatic voice discovery, and native and
  OpenAI-compatible speech APIs.

### Changed

- Stable tag builds now create the GitHub release after the container image passes verification.
  Release notes include the changelog, upgrade instructions, and immutable multi-architecture
  image references.

### Security

- Update transitive `brace-expansion` dependencies from `5.0.9` to `5.0.12` and from `1.1.18` to
  `1.1.21`, addressing recursion denial-of-service advisories and restoring the production
  dependency audit without advisory exclusions.

## [0.9.2] - 2026-09-29

### Added

- Every voice has a portrait, drawn locally with DiceBear's Dylan style. The locale picks skin
  tones and hair colours common where the voice's language is spoken, and the gender picks the
  haircut; the voice ID seeds the choice, so each voice keeps its face. Portraits load in their own
  chunk after the first paint, with the monogram in their place until then.
- The web app has a favicon, Apple touch icon, web app manifest, description and Open Graph
  metadata, and the page title follows the interface language.

### Changed

- The logo is redrawn as lines of text, one of them breaking into a waveform.
- The container image is built on Alpine: the runtime stage is plain `alpine:3.24` with the Node
  binary and `libstdc++` only, without npm, npx, Yarn or Corepack, and source maps, type
  declarations and Markdown files are pruned from its dependencies. The unpacked image shrinks
  from about 280 MB to 168 MB, and the compressed download from 85 MB to 55 MB. The `node` user
  keeps UID/GID 1000.

### Fixed

- The finished take's waveform now draws when the web app is served by edgeTTS. The Content
  Security Policy blocked the browser from reading the take back from its local Blob URL, so the
  plain timeline was always shown; `connect-src` now allows `blob:` alongside the page's origin.

## [0.9.1] - 2026-09-26

### Fixed

- Non-segmented synthesis now closes late upstream audio and reports cancellation when the caller
  aborts as the provider returns, instead of yielding an empty successful stream.
- Voice discovery timeouts now cancel the underlying HTTP request, preventing abandoned requests
  from overlapping later retries.
- Takes above 12 MiB now skip the browser's extra Blob read before waveform decoding. The plain
  timeline and playback controls remain unchanged.

## [0.9.0] - 2026-09-26

### Added

- The finished take is drawn as its own waveform, decoded locally in the browser, with the played
  part in the accent colour and a time readout under the pointer. Seeking still uses the native
  slider, so keyboard, touch and screen readers work as before. Takes the browser cannot decode,
  or above 12 MiB, keep the plain timeline.
- While a take is synthesizing, a row of rising bars shows the voice forming until audio arrives.
- Every voice has a monogram in its own stable colour in the list and the current-voice card.
- A brand mark in the header.

### Changed

- The web workbench follows the order the work happens. The synthesize action ends the text, next
  to the character count, and the result appears directly below it as a track: play button, voice,
  settings and size, a full-width timeline and download. The full voice name and ID are in its
  tooltip. The voice and delivery inspector runs the full height. On phones the page reads top to
  bottom (text, synthesize, result, settings) with nothing pinned over the content.

### Fixed

- Web workbench visual polish:
  - Quality option labels are vertically centred.
  - Speed, pitch and volume show their label and value above a full-width track, with a compact
    reset icon.
  - The editor focus line and coloured side stripes are gone, and hover and focus states now match
    across all controls.
  - On phones the voice list no longer paints over the pinned synthesize bar.
  - The transport bar keeps one height across states.
  - The voice list centres the restored voice and no longer repeats the region code on every row.
- Clearing the text is confirmed with a danger-styled button.

## [0.8.0] - 2026-09-25

### Changed

- Redesigned web workbench: a full-height text sheet, an inspector with an always-visible
  keyboard-navigable voice list (short names, locale groups, favorites pinned) and compact
  delivery controls, and a transport bar pinned to the bottom that keeps the synthesize action,
  progress, player and download in view. New warm neutral palette with a single accent, proper
  dark mode, and WCAG AA contrast for all text tokens, enforced by tests.
- The deployment guide now walks through Docker Compose with the pre-built image in all three
  languages; building from source with Compose is described as the development workflow.
- Repository layout: guides moved to `docs/en/`, `docs/zh-CN/` and `docs/ja/`; maintainer notes to
  `docs/development/`; repository tests to `tests/`; production Compose and systemd templates to
  `deploy/`, where `pnpm test` keeps the embedded copies in the guides identical.
- The README Quick Start Compose file now matches the deployment guide and template (configurable
  host binding, `REQUIRE_API_KEY` fail-closed default).

## [0.7.0] - 2026-09-25

### Added

- `400 UNKNOWN_VOICE` for voices missing from a fresh cached voice catalog. The check never
  fetches the catalog; a cold or expired cache lets the request through unchanged.
- `SPEECH_RATE_LIMIT_SCOPE=ip` for a separate speech budget per client address.
- `TRUST_PROXY` for reverse proxies whose forwarded client address is trusted.
- Capacity and timeout tuning: `SYNTHESIS_MAX_CONCURRENT`, `SYNTHESIS_MAX_QUEUED`,
  `VOICE_CACHE_TTL_MS`, `EDGE_VOICES_TIMEOUT_MS`, `EDGE_SETUP_TIMEOUT_MS` and
  `EDGE_AUDIO_IDLE_TIMEOUT_MS`.
- Optional Prometheus metrics at `/api/metrics` behind the API key (`METRICS_ENABLED=true`).
- A generated OpenAPI description, [docs/openapi.json](docs/openapi.json).
- A live long-text benchmark (`pnpm --filter @edgetts/tts-service bench`) and its results in
  [docs/development/research/performance.zh-CN.md](docs/development/research/performance.zh-CN.md).
- [Architecture and design decisions](docs/development/architecture.md).

### Changed

- Long-text requests reuse one upstream connection for all segments. In the benchmark,
  median delivery time for an 8-segment text fell by about half.
- Startup validates every environment variable at once and lists all problems. `PORT` and
  `HOST` are now validated, and an unrecognized `SERVE_STATIC` value aborts startup instead of
  being ignored.
- Request bodies are limited to 256 KiB (previously Fastify's 1 MiB default). Every valid
  request still fits.
- Invalid-request warnings log only issue codes and field paths, never rejected values.

### Internal

- Architecture boundaries are enforced by lint and verified by `pnpm test:architecture`.
- Type-aware linting and React hooks rules cover source and tests; web tests are type-checked.
- `pnpm test` checks multilingual documentation for consistency and `docs/openapi.json` for
  freshness.
- CI fails on high or critical advisories in production dependencies (`pnpm audit:deps`).
- The web workbench is split into focused hooks and panels around a tested synthesis reducer.

## [0.6.0] - 2026-09-22

### Added

- Reproducible architecture ablation experiments and their results.

### Fixed

- Late Edge TTS frames after a cancelled synthesis no longer crash the process.

## [0.5.0] - 2026-09-16

### Changed

- Hardened request lifecycles (cancellation and resource release) and simplified the
  deployment documentation.

## [0.4.0] - 2026-09-16

### Added

- Segmented long-text synthesis APIs and a four-language web interface.

## [0.3.0] - 2026-09-15

### Fixed

- Security and correctness findings from a repository-wide audit of the synthesis and release
  paths.

## [0.2.0] - 2026-09-15

### Changed

- Redesigned workbench controls; hardened synthesis security, resilience and abandoned-setup
  cleanup; improved multilingual installation guides.

## [0.1.0] - 2026-09-14

### Added

- First release: an OpenAI-compatible speech API, Edge voice discovery, prosody controls, the
  browser workbench and a container image.

[Unreleased]: https://github.com/DejavuMoe/edgeTTS/compare/v1.0.9...HEAD
[1.0.9]: https://github.com/DejavuMoe/edgeTTS/compare/v1.0.8...v1.0.9
[1.0.8]: https://github.com/DejavuMoe/edgeTTS/compare/v1.0.7...v1.0.8
[1.0.7]: https://github.com/DejavuMoe/edgeTTS/compare/v1.0.6...v1.0.7
[1.0.6]: https://github.com/DejavuMoe/edgeTTS/compare/v1.0.5...v1.0.6
[1.0.5]: https://github.com/DejavuMoe/edgeTTS/compare/v1.0.4...v1.0.5
[1.0.4]: https://github.com/DejavuMoe/edgeTTS/compare/v1.0.3...v1.0.4
[1.0.3]: https://github.com/DejavuMoe/edgeTTS/compare/v1.0.2...v1.0.3
[1.0.2]: https://github.com/DejavuMoe/edgeTTS/compare/v1.0.1...v1.0.2
[1.0.1]: https://github.com/DejavuMoe/edgeTTS/compare/v1.0.0...v1.0.1
[1.0.0]: https://github.com/DejavuMoe/edgeTTS/compare/v0.9.6...v1.0.0
[0.9.6]: https://github.com/DejavuMoe/edgeTTS/compare/v0.9.5...v0.9.6
[0.9.5]: https://github.com/DejavuMoe/edgeTTS/compare/v0.9.4...v0.9.5
[0.9.4]: https://github.com/DejavuMoe/edgeTTS/compare/v0.9.2...v0.9.4
[0.9.2]: https://github.com/DejavuMoe/edgeTTS/compare/v0.9.1...v0.9.2
[0.9.1]: https://github.com/DejavuMoe/edgeTTS/compare/v0.9.0...v0.9.1
[0.9.0]: https://github.com/DejavuMoe/edgeTTS/compare/v0.8.0...v0.9.0
[0.8.0]: https://github.com/DejavuMoe/edgeTTS/compare/v0.7.0...v0.8.0
[0.7.0]: https://github.com/DejavuMoe/edgeTTS/compare/v0.6.0...v0.7.0
[0.6.0]: https://github.com/DejavuMoe/edgeTTS/compare/v0.5.0...v0.6.0
[0.5.0]: https://github.com/DejavuMoe/edgeTTS/compare/v0.4.0...v0.5.0
[0.4.0]: https://github.com/DejavuMoe/edgeTTS/compare/v0.3.0...v0.4.0
[0.3.0]: https://github.com/DejavuMoe/edgeTTS/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/DejavuMoe/edgeTTS/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/DejavuMoe/edgeTTS/releases/tag/v0.1.0
