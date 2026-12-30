# Known issues & engineering backlog

Open defects and planned architectural work, with the reasoning behind each. Every claim
cites a file and line and was verified against the tree, not recalled. **Delete entries
as they are fixed** — this is a live list, not a record of what we once thought.

## What's working well (do not regress)

- **Single source of truth, where it exists, works.** `metadata.js` owns tool metadata;
  `ml-models.js` owns model ids, pinned SHAs, dtypes, mirror routing. Every bug in this
  cycle traces to a place that *bypassed* one of these, never to the pattern itself.
- **The router's lifecycle is correct.** `destroyCurrentTool()` is called before content
  is swapped ([router.js:226](../src/router.js#L226)), and a `navigationToken` guards
  against a slow module import clobbering a newer route. This is better than most SPAs.
- **Cross-origin isolation is right, and the WebKit fix is real.** The dynamic-import
  workaround is correct, well-documented, and covered by a real-WebKit Playwright project.
- **Real-inference tests exist** for TTS, the three SmolLM2 text tools, and transcribe —
  and they catch the failure modes that element-existence tests miss entirely.

---

## Theme 2 — There are two ML stacks, and the second one is the unpatched one

`transcribe.js` (545 lines) carries its own blob worker on
`@xenova/transformers@2.17.1` — the deprecated v2 package — with its own message
protocol (`status:` vs `type:`), its own progress mapping, and none of the hardening
that `ml-loader.js` has accumulated: no fetch shim, no mirror, no timeout, no shared
model cache. (Its five model revisions are pinned in `ml-models.js`.)

The real cost is not the duplicated lines. It is that **the WebKit dynamic-import fix
had to be authored twice, by hand, with the same 15-line comment pasted into both
files** ([ml-loader.js:73](../src/common/ml-loader.js#L73),
[transcribe.js:339](../src/ml/transcribe.js#L339)). The next cross-cutting ML fix will
cost the same, or — more likely — will land in one file and silently not the other.

**Fix:** migrate `transcribe.js` to `runInference('automatic-speech-recognition', ...)`
against `whisper-base` from the registry. This deletes ~120 lines of worker code, drops
Transformers.js v2 entirely (halving CDN weight for anyone who uses transcribe *and* any
text tool), and inherits mirroring for free.

**On the open dropdown question:** the migration itself answers it. The five options are
five unmirrored repos — the liability this whole effort exists to remove.
Ship `whisper-base` (multilingual, already mirrored) as the single default, and only add
a second option if usage data justifies another ~90 MB in R2. Do not mirror all five;
~400 MB of egress-free storage to preserve a dropdown nobody asked for is the wrong
trade for a site with no revenue.

---

## Theme 5 — The suite proves modules load, not that tools work

`all.spec.js` tests **one tool per category** for rendering, plus a module-import check
across all of them. Twelve of 43 tools have no other spec at all:

`image/convert`, `image/rotate`, `image/sample-image`, `ml/face_detect`, `ml/image2text`,
`text/base64`, `text/editor`, `text/json-formatter`, `text/remove-extra-spaces`,
`text/url-encode`, `text/word-count`, `text/yaml`

That is exactly the pattern `CLAUDE.md` bans ("DO NOT write a test that asserts only
'an element exists'") — applied at suite level rather than test level.

Ranked by risk × absence, the gaps that matter:

1. **`ml/face_detect`** — zero tests, *and* the only file with a top-level static
   cross-origin import ([face_detect.js:1](../src/ml/face_detect.js#L1)), *and*
   an unmirrored WASM root. Highest risk in the repo.
2. **`ml/image2text`** — zero real tests.
3. **`text/yaml`** — parses user input through a dependency with a history of DoS advisories.

---

## Open content work

`src/common/tool-articles.js` covers **31 of 43 tools**. The first eight went from 132 to 350-500
crawler-visible words. The remaining 12 still render
the short body and are the next unit of work — see the rules in CLAUDE.md before adding
any, particularly the cloaking and scaled-content constraints.

Not yet started: format-pair conversion landing pages (`heic-to-jpg`, `mov-to-mp4`), which
are the largest query-volume opportunity and also the highest spam risk if templated.

---

## Theme 6 — Tool metadata is still downloaded by every page

`metadata.js` is imported by `main.js`, `router.js`, `page-renderers.js` and
`tool-registry.js`, so every visitor downloads the description, keywords, steps and use case
of every tool (about 41 KB of text for 43 tools). The help articles and all AI code used to
be in the same chunk; they now load only on pages that use them, which took the shared chunk
from 44 KB to 25 KB compressed. What is left still grows with each tool.

**Fix — split by consumer.** Routing, cards and search need only
`{id, name, icon, category, useCase, keywords}`. Meta tags and structured data are already in
the prerendered HTML of the entry page, so the rest can load lazily on client-side navigation.

---

## Theme 7 — Shared page furniture is new, and most tools do not use it yet

`src/common/tool-ui.js` holds the drop zone, progress bar, result area, status line and log
panel. The PDF tools and the newest image and video tools use it. About 30 older tools still
carry a pasted copy of the same markup. Move each one over when it is next changed; there is
no reason to do them all at once.

Two more known gaps:

- `video/compress` encodes with FFmpeg in WebAssembly, which is slow on phones. The browser's
  own encoder (WebCodecs) would be many times faster. It needs an MP4 muxer and a fallback,
  because Firefox and some Chromium builds cannot encode H.264 or AAC.
- `image/card-wallet` needs a connection to open. A service worker would fix that for it and
  for the timer, but a mistake there can pin old versions of the site, so it deserves its own
  change.

---

## Recommended sequence

Ordered so that each step protects the ones after it.

| # | Change | Why this position | Effort |
|---|---|---|---|
| 3 | Mirror the MediaPipe WASM root | Last outside runtime code with no copy of our own | S |
| 5 | Migrate `transcribe.js` to `ml-loader` + `whisper-base` | The big one; it deletes v2 Transformers.js | M |
| 6 | `js-yaml` 5.x — with a `text/yaml` test written first | 4.3.3 has no open advisory, but 4.x gets fixes late | S–M |
| 7 | Tests for `face_detect`, `image2text`, `yaml` | Highest risk × zero coverage | M |


---

## What I would deliberately NOT do

- **Do not remove the FFmpeg CDN fallback chain.** The earlier draft of this review
  suggested it. On reflection the fallback is the only thing standing between a bad
  deploy of `/public/ffmpeg/` and every video tool being dead; a version assertion at
  load time gets the safety without giving up the redundancy.
- **Do not mirror all five whisper variants.** ~400 MB of storage to preserve a dropdown,
  when `whisper-base` is already mirrored and covers the use case.
- **Do not introduce a framework, a state library, or a component abstraction.** The
  `Tool` base class plus the metadata registry is a good fit for 34 independent tools,
  and the browser-local constraint is the product. Every problem above is a missing
  *check* or a misplaced *responsibility*, not a missing abstraction.
