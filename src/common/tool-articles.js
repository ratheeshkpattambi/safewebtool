/**
 * Long-form article content for tool pages: accurate, per-tool prose plus FAQ.
 *
 * Deliberately NOT in metadata.js. That file is already ~52KB and lands in the eager
 * `common` chunk on every page load; this content is only ever needed on a single tool
 * page. Keeping it separate means the split described in documentation/known-issues.md
 * can move both files' page-specific halves behind a lazy import together.
 *
 * Rules for anything added here:
 * - It must be TRUE of this tool's actual implementation. Every claim below was written
 *   against the source (real quality defaults, real format lists, real encoder
 *   behaviour). Wrong specifics are worse than no content.
 * - It must be genuinely useful to a reader. Templated prose with the tool name swapped
 *   in is "scaled content abuse" under Google's spam policy and risks a manual action.
 * - Do NOT add FAQPage or HowTo structured data for it. Google restricted FAQ rich
 *   results to government/health sites in 2023 and deprecated them entirely on
 *   2026-05-07; HowTo rich results died in 2023. The visible text still earns its place
 *   for query matching and for AI answer engines. The markup does not.
 *
 * Coverage is partial and that is fine — renderToolArticle() renders nothing for a tool
 * with no entry here.
 */
export const TOOL_ARTICLES = {
  'pdf/compress': {
    article: [
      { heading: 'How it gets a PDF under the limit',
        body: [
          'First, only the photos inside the PDF are made smaller, in five steps from light to strong, stopping at the first one that fits. Text, links and form fields are left alone, so the text stays sharp and searchable. For most scans and photo-heavy files that is enough.',
          'If it is not, the pages themselves are turned into pictures, starting at 150 dots per inch and going down to 70. That works on almost anything, but the text can no longer be selected. The result tells you which of the two happened, and you can switch the second step off.'
        ] },
      { heading: 'Why your PDF is so big',
        body: [
          'Text takes very little space. A long report can be under 200 KB. What fills a PDF is pictures, usually pages scanned in full colour or photographed with a phone. If your file is large and has no photos, embedded fonts are the likely cause, and there is less to gain.'
        ] },
      { heading: 'Limits and units',
        body: [
          'Some websites count a megabyte as 1,000,000 bytes and others as 1,048,576. This tool aims for the smaller number, so the file passes either way.'
        ] }
    ],
    faq: [
      { q: 'Is my PDF uploaded?', a: 'No. It is compressed by your own browser and never leaves your device.' },
      { q: 'Can every PDF reach 100 KB?', a: 'No. One or two pages usually can. A twenty-page scan cannot and stay readable. The tool then gives you the smallest version it could make and says so.' },
      { q: 'Does it work with a password-protected PDF?', a: 'No. Save an unlocked copy first.' }
    ]
  },

  'pdf/sign': {
    article: [
      { heading: 'Three ways to make a signature',
        body: [
          'Draw it with a finger, pen or mouse. Type your name to get it in a handwriting style from your device. Or sign on white paper and take a photo: the paper is made see-through and only the ink is kept, which gives the most natural result.'
        ] },
      { heading: 'What gets saved',
        body: [
          'Your signature is placed on the page as a picture, and the rest of the document stays as it was, with its text still selectable. You can put it on several pages, and add the date, your initials or a tick.',
          'This is the kind of signature you would get by printing, signing and scanning. It is not a certificate-based digital signature, which proves who signed and shows whether the file changed later. If someone asks for a certified or qualified signature, you need a signing service. Adding anything to a PDF that already has such a signature makes that signature invalid, and the tool warns you first.'
        ] }
    ],
    faq: [
      { q: 'Does anyone get a copy of my signature?', a: 'No. It is drawn and placed in your browser, and it is forgotten when you leave the page.' },
      { q: 'Can I send it to someone else to sign?', a: 'Not from here. Send them the PDF, and they can sign it on this page too.' },
      { q: 'How do I move the signature without a mouse?', a: 'Select it with the Tab key, then use the arrow keys. Plus and minus change the size, and Delete removes it.' }
    ]
  },

  'pdf/redact': {
    article: [
      { heading: 'Why a black box is not enough',
        body: [
          'A PDF keeps its text separately from anything drawn on top of it. If you cover a line with a black rectangle in an ordinary editor, the line is still there, and anyone can select it, copy it and paste it somewhere else. Courts, companies and government offices have all published secrets this way.',
          'This tool makes a new PDF from pictures of the pages with the boxes already painted in. The original text, notes, form values, attachments and document details are not copied across, so there is nothing under the boxes to find.'
        ] },
      { heading: 'What you give up',
        body: [
          'Because every page becomes a picture, at 200 dots per inch, text in the new file cannot be selected or searched, links no longer work, and the file may be larger. That applies to pages without boxes too: PDF pages share data, and leaving some as they were could carry a hidden copy along.'
        ] },
      { heading: 'Check before you share',
        body: [
          'Mark all finds a word wherever the PDF spells it the same way. It cannot find text inside scans, or a name that is misspelled or split in two. Look through every page, and remember that the text around a box can give away what was in it.'
        ] }
    ],
    faq: [
      { q: 'Is my document uploaded?', a: 'No. It is opened and saved by your own browser.' },
      { q: 'Can the redaction be undone?', a: 'Not from the new file, because the covered text is not in it. Keep your original somewhere safe if you need it.' },
      { q: 'Why is the new file called redacted.pdf?', a: 'File names often contain a name or account number, so the original name is not reused.' }
    ]
  },

  'image/compress-to-size': {
    article: [
      { heading: 'How it finds the best photo that fits',
        body: [
          'It looks for the highest JPEG quality that stays under your limit. If quality would have to drop below half, it makes the picture smaller instead, because a slightly smaller sharp photo looks better than a large blocky one.',
          'If you enter exact pixels, the size is kept and only the quality changes. The photo is cropped around its centre to fit the shape, never stretched. If the face ends up off centre, crop the photo first.'
        ] },
      { heading: 'Reading what the form asks for',
        body: [
          'Forms often give two rules, for example 200 × 230 pixels and 20 to 50 KB. Enter the pixels, choose the upper limit, and check the size shown in the result. The tool aims as close to the upper limit as it can, but a very small picture may stay below the lower one even at the best quality.'
        ] },
      { heading: 'What changes in the file',
        body: [
          'The result is always a JPG, which is what almost every form accepts. See-through areas become white. Location and camera details from your phone are not copied into the new file.'
        ] }
    ],
    faq: [
      { q: 'Is my photo uploaded?', a: 'No. It is compressed in your browser.' },
      { q: 'Can I use an iPhone photo?', a: 'Yes. HEIC photos are converted automatically.' },
      { q: 'Will 20 KB still look good?', a: 'At form sizes, a few hundred pixels wide, usually yes. A large photo squeezed to 20 KB will become a small picture.' }
    ]
  },

  'image/card-wallet': {
    article: [
      { heading: 'More than a photo of your card',
        body: [
          'A photo of a barcode is often blurry, tilted or has glare on it, and scanners struggle with that. This tool reads the code and draws it again with perfectly sharp edges and the white border scanners expect. It then reads its own drawing and compares it with your card, so you only get a card that matches exactly.',
          'It reads QR, Aztec, Data Matrix and PDF417 codes and the usual barcodes on membership and shop cards, such as Code 128, Code 39, EAN and UPC.'
        ] },
      { heading: 'Adding it to Apple Wallet',
        body: [
          'On an iPhone, open a saved card and tap Add to Apple Wallet. It then opens from Wallet like any other card, without this website and without a connection.',
          'Wallet shows QR, Aztec, PDF417 and Code 128 codes on any iPhone. EAN-13, UPC-A, Code 39, Codabar and ITF barcodes need iOS 27; older iPhones show the same number as Code 128, which most scanners also read. Wallet cannot show other kinds, such as Data Matrix, so save those as a picture.',
          'Apple only accepts passes that carry a signature, so your browser builds the pass and sends us a fingerprint of it to sign. The fingerprint is a scrambled code. The name, number and photo of your card are not sent.'
        ] },
      { heading: 'At the gym door',
        body: [
          'Tap the card, and the code fills a white screen that stays on. Turn your brightness up if the scanner hesitates. If reception is poor where you use it, tap Save as picture once at home, and open the card from your photos.'
        ] }
    ],
    faq: [
      { q: 'Where are my cards kept?', a: 'In this browser, on this device, and in Apple Wallet if you add them there. Clearing your browsing data removes the ones in the browser, and some browsers clear sites you have not opened for a while, so save a picture as a backup.' },
      { q: 'My gym app shows a code that keeps changing. Will this work?', a: 'No. A changing code is made to stop copies, so use the gym’s own app.' },
      { q: 'Will every scanner accept it?', a: 'Most scanners that read phone screens will. Some older laser scanners only read printed cards.' }
    ]
  },

  'video/compress': {
    article: [
      { heading: 'How the size is worked out',
        body: [
          'File size is bitrate times length. The tool measures how long your video is, divides the limit by that, and sets the bitrate to match. It then picks a frame size that still looks good at that bitrate, from 1080p down to 240p. It never enlarges a video, and it limits it to 30 frames per second.',
          'If the first try comes out slightly over, it encodes again a little lower, up to three times.'
        ] },
      { heading: 'What to expect',
        body: [
          'A one-minute clip fits in 20 MB at 720p or better. Ten minutes in 20 MB will look rough, because there is simply not enough room. Trimming the parts you do not need helps more than anything else.',
          'The work is done by your own device, so it takes a while: often longer than the video itself, and longer still on a phone. Keep the page open. Videos over 1 GB are more than a browser can hold.'
        ] },
      { heading: 'Common limits',
        body: [
          'Discord accounts without Nitro can send files up to 20 MB, raised from 10 MB in August 2026. Gmail takes attachments up to 25 MB. Limits change, so if a service refuses your file, choose the next size down.'
        ] }
    ],
    faq: [
      { q: 'Is my video uploaded?', a: 'No. It is compressed in your browser.' },
      { q: 'Is there a watermark?', a: 'No.' },
      { q: 'Which format do I get?', a: 'An MP4 with H.264 video and AAC sound, which plays almost everywhere. Location and other details stored by the camera are removed.' }
    ]
  },

  'time/timer': {
    article: [
      { heading: 'Timing a plank without touching your phone',
        body: [
          'Tap Start, put the phone on the floor and get into position. The get-ready count is 2 seconds by default and goes up to 15 if you need longer to get down. A high tone means go, and the last three seconds of every set are counted with beeps, so you never have to lift your head to look.',
          'Sets of 20 seconds or longer get a double beep at halfway, which is the moment to switch sides in a side plank or a stretch. You can turn it off if you do not need it.',
          'If you feel strong, tap +10 sec to extend the set you are in. Pause keeps your place, and the End button only appears once you have paused, so a stray touch cannot throw the workout away.'
        ] },
      { heading: 'Sound and music on iPhone',
        body: [
          'Every second ticks, and the ticks and beeps are set to sound even when the phone is in silent mode. iPhone treats that as media playback, so it may pause your music. To keep the music going, turn off Sound in silent mode: the beeps then play over it, but follow the silent switch. A web page cannot have both.',
          'The screen is kept on while the timer runs. If you lock the phone, the timer still shows the right time when you come back, but do not count on hearing it while locked. For that you need an installed app.'
        ] }
    ],
    faq: [
      { q: 'Can I save my workout?', a: 'Yes. Set the time, sets and rest, then tap Save this workout. Up to eight are kept in this browser on this device, and nothing is sent anywhere.' },
      { q: 'Are there ads or a subscription?', a: 'No. There are no ads, no account and nothing to buy.' },
      { q: 'Can it count up instead of down?', a: 'Yes. Change Show from Time left to Time passed. The set still ends at the time you chose.' }
    ]
  },

  'image/compressor': {
    article: [
      { heading: 'What compression actually does to your image',
        body: [
          'This tool re-encodes your image at a lower quality setting rather than resizing it. The quality slider runs from 0.1 to 1.0 and starts at 0.6, which is usually the point where file size drops sharply but visible artefacts have not appeared yet on photographs.',
          'Compression here is lossy and one-way. Each pass discards detail permanently, so compressing an already-compressed JPEG a second time degrades it further rather than recovering anything. Always compress from your original file, not from a previous export.',
          'Images larger than roughly 200KB are converted to JPEG automatically, because JPEG beats PNG substantially on photographic content. If you need a lossless result or transparency, pick PNG or WebP explicitly instead of leaving the format on auto.'
        ] },
      { heading: 'Choosing a quality setting',
        body: [
          'For photographs headed to a website, 0.6 to 0.8 is the useful range. Below 0.5 you will start to see blocking around high-contrast edges and banding in skies and gradients.',
          'Screenshots, line art, and anything containing text behave differently. JPEG compression smears text edges badly, so for those choose PNG or WebP and accept the larger file, or keep quality above 0.85.'
        ] },
      { heading: 'Why this runs in your browser',
        body: [
          'Compression happens on your own machine using the browser Canvas API. The image is never uploaded, which matters if the photo contains a face, a document, a screenshot of private information, or location metadata.',
          'A practical consequence: very large images are limited by your device memory rather than by an upload cap. On a phone, extremely large source files may fail where a desktop browser would succeed.'
        ] }
    ],
    faq: [
      { q: 'Does compressing remove EXIF and location data?', a: 'There is a preserve-EXIF option. When it is off, the re-encode drops the metadata block, including GPS coordinates and camera details. Turn it off if you are sharing a photo publicly and do not want to disclose where it was taken.' },
      { q: 'Can I get the original quality back afterwards?', a: 'No. Lossy compression discards image data permanently. Keep your original file if you may need a higher-quality version later.' },
      { q: 'Is there a file size limit?', a: 'There is no server-side limit because nothing is uploaded. The practical ceiling is your device memory and the browser tab, which is generally generous on desktop and tighter on mobile.' }
    ]
  },

  'image/convert': {
    article: [
      { heading: 'Which format to convert to',
        body: [
          'This tool outputs JPG, PNG, or WebP. JPG is the right default for photographs and produces the smallest files, but it cannot store transparency and it is lossy. PNG is lossless and supports transparency, which makes it correct for logos, icons, screenshots, and anything with sharp edges or text, at the cost of a much larger file.',
          'WebP is usually the best of both for the web: noticeably smaller than JPG at comparable quality, with transparency support. Every current browser reads it. Its main drawback is that some older desktop software and a few printing workflows still will not open it.'
        ] },
      { heading: 'Quality and what it applies to',
        body: [
          'The quality slider runs from 0.1 to 1.0 and defaults to 0.9. It only affects lossy output — JPG and WebP. Converting to PNG ignores it entirely, because PNG encodes losslessly, which is also why converting a photo to PNG often produces a file larger than the original.',
          'Converting between lossy formats compounds loss. Going JPG to WebP re-encodes already-degraded data, so start from the highest-quality source you have rather than from an export.'
        ] },
      { heading: 'Transparency, and where it goes',
        body: [
          'Converting a transparent PNG or WebP to JPG discards the alpha channel, because JPG has no way to represent it. Transparent regions become solid, which is usually not what you want for a logo. Convert to WebP instead if you need both a smaller file and transparency.'
        ] }
    ],
    faq: [
      { q: 'Can I convert HEIC photos from my iPhone?', a: 'Use the HEIC to JPG tool instead, which decodes HEIC itself. This converter can only open HEIC if your browser supports it, as Safari generally does.' },
      { q: 'Why did my PNG get bigger after converting?', a: 'PNG is lossless, so a photograph re-encoded as PNG stores every pixel exactly and typically grows several times larger than the JPG it came from. That is expected. Use PNG for graphics and text, not photos.' },
      { q: 'Does converting change the image dimensions?', a: 'No. Conversion changes only the encoding. Pixel dimensions are preserved — use the resize tool if you need to change them.' }
    ]
  },

  'image/resize': {
    article: [
      { heading: 'How the resize is performed',
        body: [
          'The image is drawn into an HTML canvas at the target dimensions and re-encoded at quality 0.92, keeping the original file type. That means a JPEG in produces a JPEG out and a PNG stays lossless.',
          'Downscaling is safe and generally looks good. Upscaling cannot invent detail that is not in the source — enlarging a small image produces a soft, blurry result, and no browser-side tool changes that.'
        ] },
      { heading: 'Aspect ratio and distortion',
        body: [
          'Keeping the aspect ratio locked is almost always what you want. Setting width and height independently stretches the image, which is immediately obvious on faces and on anything containing straight lines or text.',
          'If you need exact dimensions that do not match the source ratio, resize to the nearest matching size and then crop, rather than distorting.'
        ] }
    ],
    faq: [
      { q: 'Will resizing reduce the file size?', a: 'Usually yes, and substantially — halving both dimensions removes about three quarters of the pixels. If you want a smaller file at the same dimensions, use the compressor instead.' },
      { q: 'Does resizing lose quality?', a: 'Downscaling discards pixels by definition, but the result normally looks clean. For JPEG sources the re-encode adds a small additional loss; for PNG the output stays lossless.' }
    ]
  },

  'video/gif': {
    article: [
      { heading: 'Why GIF files get so large',
        body: [
          'GIF stores every frame as a separate paletted image with no motion compression, so file size scales almost linearly with frame count and dimensions. A few seconds of full-size video can easily exceed 20MB as a GIF.',
          'The two settings that actually control size are frame rate and dimensions. Frame rate here ranges from 5 to 30fps and defaults to 12, which reads as smooth for most screen recordings and reaction clips. Dropping from 24 to 12fps roughly halves the file.'
        ] },
      { heading: 'How the colours are chosen',
        body: [
          'Conversion runs a two-pass palette process: the first pass analyses the clip and builds an optimal colour table, the second maps frames onto it with dithering. This is why output looks considerably better than a naive conversion at the same size.',
          'GIF is limited to 256 colours per frame, and the lower quality preset narrows that to 64. Flat graphics and screen recordings survive this well. Gradients, skies, and film footage show visible banding — that is the format, not the encoder.'
        ] }
    ],
    faq: [
      { q: 'Why does my GIF have no sound?', a: 'The GIF format cannot store audio at all. If you need sound, keep the clip as MP4 or WebM.' },
      { q: 'How do I make the GIF smaller?', a: 'Reduce dimensions first, then frame rate, then the quality preset. Trimming the clip shorter helps most of all, since size scales with frame count.' },
      { q: 'Why does conversion take so long?', a: 'Encoding runs entirely in your browser through WebAssembly, which is slower than a native application, and the palette process reads the clip twice. Longer or larger clips take proportionally longer.' }
    ]
  },

  'video/reverse': {
    article: [
      { heading: 'What reversing actually requires',
        body: [
          'Playing a video backwards cannot be streamed. The encoder has to decode the segment, hold the frames, and re-encode them in reverse order, which is why this is slower and more memory-hungry than trimming or re-encoding the same clip.',
          'Because the whole selected range is held during processing, clip length is the setting that matters most. Selecting a few seconds with the range slider is dramatically faster than reversing a long video, and much less likely to exhaust memory on a phone.'
        ] },
      { heading: 'Audio, and why removing it is the default',
        body: [
          'Reversed audio is rarely useful and roughly doubles the work, so the remove-audio option is enabled by default. Leaving it on produces a faster export and a smaller file.',
          'Turn it off only when the reversed sound is the point — the effect is distinctive and deliberate, not something you want by accident.'
        ] }
    ],
    faq: [
      { q: 'Is there a length limit?', a: 'No hard limit, but reversing holds decoded frames in memory, so long or high-resolution clips can fail on constrained devices. Select a shorter range with the slider if processing stalls.' },
      { q: 'Does the video get re-encoded?', a: 'Yes, necessarily. Frame order cannot be changed without decoding and re-encoding, so expect a small generational quality loss.' }
    ]
  },

  'video/mp4': {
    article: [
      { heading: 'What converting to MP4 buys you',
        body: [
          'MP4 with H.264 video is the most broadly compatible video format there is — it plays on essentially every phone, browser, TV, and editing application without extra codecs. Converting to it is usually about compatibility rather than quality or size.',
          'Output is written with the metadata index at the front of the file, so it starts playing before it has fully downloaded rather than requiring the whole file first. That matters if you are uploading the result somewhere it will be streamed.'
        ] },
      { heading: 'Choosing a resolution',
        body: [
          'Keep source is the right default when you only need format compatibility. Downscaling to 1080p or 720p is what actually reduces file size meaningfully, and for footage that will be watched on a phone, 720p is often indistinguishable from 1080p at a fraction of the size.',
          'Upscaling a low-resolution source to 4K only makes the file larger. The detail is not there to recover.'
        ] }
    ],
    faq: [
      { q: 'Why is conversion slow compared to a desktop app?', a: 'Encoding runs in your browser through WebAssembly on a single thread, which is inherently slower than a native multi-threaded encoder. The trade is that your video is never uploaded anywhere.' },
      { q: 'Will converting improve quality?', a: 'No. Re-encoding can only preserve or lose detail, never add it. Convert for compatibility or smaller size, not to improve a low-quality source.' }
    ]
  },

  'text/json-formatter': {
    article: [
      { heading: 'Formatting, validating, and minifying',
        body: [
          'Formatting re-indents JSON so structure is readable, which is the fastest way to find a misplaced bracket in a long API response. Minifying strips whitespace for the opposite reason — smaller payloads over the wire.',
          'Both operations parse the document first, so invalid JSON is reported rather than silently mangled. The parse error points at where the document stopped being valid, which is usually just after the real mistake.'
        ] },
      { heading: 'Mistakes that make JSON invalid',
        body: [
          'The common ones are a trailing comma after the last item, single quotes instead of double quotes around keys or strings, unquoted keys, and comments. All four are legal in JavaScript object literals and none are legal in JSON, which is why hand-edited config files break so often.'
        ] }
    ],
    faq: [
      { q: 'Is my data sent anywhere?', a: 'No. Parsing and formatting happen in your browser. This matters because JSON pasted for debugging routinely contains API keys, tokens, and personal records.' },
      { q: 'Does formatting change my data?', a: 'No. Only whitespace changes. Keys, values, types, and ordering are preserved exactly.' }
    ]
  },

  'ml/transcribe': {
    article: [
      { heading: 'Speech recognition that runs on your device',
        body: [
          'Transcription uses a Whisper speech-recognition model that downloads to your browser and runs locally. The audio never leaves your machine, which is the entire point for recordings of meetings, interviews, medical appointments, or anything else you would not upload to a third party.',
          'The first run downloads model weights, which takes time and bandwidth depending on the size you pick. After that the model is cached and subsequent transcriptions start immediately.'
        ] },
      { heading: 'Choosing a model size',
        body: [
          'Smaller models start faster and use less memory; larger ones are more accurate, particularly on accented speech, background noise, and technical vocabulary. Tiny is a reasonable starting point for clear single-speaker audio; step up if the transcript has errors.',
          'English-only variants are more accurate than multilingual ones at the same size when the audio is definitely English. Use a multilingual model when the language is not English or when you want to translate speech into English.'
        ] }
    ],
    faq: [
      { q: 'Is my audio uploaded for transcription?', a: 'No. The model runs in your browser and the audio stays on your device. Nothing is sent to a transcription service.' },
      { q: 'Why is the first transcription slow?', a: 'The model weights have to download before inference can start. That is a one-time cost per model — later runs reuse the cached copy.' },
      { q: 'Can it transcribe a video file?', a: 'Yes. The audio track is extracted from the video in the browser and transcribed the same way.' }
    ]
  },

  'video/info': {
    article: [
      { heading: 'What the report contains',
        body: [
          'For the video stream you get width and height, duration, the aspect ratio as a decimal, the container format, the codec (for example h264, hevc or vp9), frame rate, bitrate, pixel format (such as yuv420p), the codec profile, display and sample aspect ratios, and colour space and range where the file declares them.',
          'For the audio stream you get the codec, the sample rate in kHz, the channel layout (mono, stereo or 5.1) and the bitrate. Fields the file does not declare are simply left out rather than guessed.'
        ] },
      { heading: 'How it reads the file',
        body: [
          'The file is opened by FFmpeg compiled to WebAssembly, running in your browser tab. It decodes a single frame and discards it, which is enough for FFmpeg to report every stream header without processing the whole video. Width, height and duration are cross-checked against what the browser video element reports.',
          'Because nothing is uploaded, the file has to fit in your browser memory. Multi-gigabyte files work on a desktop but may fail on a phone.'
        ] },
      { heading: 'Reading the numbers',
        body: [
          'If a video plays on your computer but not on a phone or TV, the codec and pixel format are the first things to check. H.264 in yuv420p plays nearly everywhere; HEVC, 10-bit pixel formats (yuv420p10le) and VP9 do not.',
          'A display aspect ratio that differs from width divided by height means the pixels are not square, and players stretch the picture on playback. That is normal for some camcorder and broadcast footage.'
        ] }
    ],
    faq: [
      { q: 'Can I save the metadata?', a: 'Yes. Download as JSON saves the video, audio and file details to a file named after your video, with empty fields removed.' },
      { q: 'Does it show where or when a video was recorded?', a: 'No. It reports technical stream properties only. GPS coordinates, camera model and creation date tags are not extracted.' },
      { q: 'Why is the bitrate missing or different from my editor?', a: 'Some containers, WebM in particular, do not store a per-stream bitrate. In that case the overall file bitrate is shown instead, which includes audio.' }
    ]
  },

  'video/trim': {
    article: [
      { heading: 'Fast trim first, re-encode only if needed',
        body: [
          'The trimmer first tries a stream copy: it cuts the file between your start and end times without decoding or re-encoding anything. That is fast even on long videos, and the output keeps the original quality and the original file format.',
          'If the stream copy fails for a particular file, the tool falls back to re-encoding the selected range as H.264 MP4 at about 1600 kbps with AAC audio. That path is slower but produces a file that plays almost everywhere.'
        ] },
      { heading: 'Why a cut can start slightly early',
        body: [
          'Compressed video stores complete pictures only at keyframes, typically every one to several seconds, and every frame between them depends on the one before. A stream copy can only begin cleanly at a keyframe, so the trimmed clip may start a little before the time you chose.',
          'For most clips this is invisible. If you need a frame-exact start, set the start point a moment before the action you want, or re-encode the result with the re-encode tool.'
        ] },
      { heading: 'Setting the range',
        body: [
          'Drag the two handles on the timeline, or type times directly. The time fields accept minutes and seconds such as 1:30, or plain seconds such as 90.5.'
        ] }
    ],
    faq: [
      { q: 'Does trimming reduce video quality?', a: 'Not on the fast path. A stream copy keeps the original video and audio data untouched. Only the fallback re-encode is lossy.' },
      { q: 'Can I cut out a section from the middle?', a: 'The tool keeps one continuous range. To remove a middle section, trim the two halves separately.' },
      { q: 'Is my video uploaded?', a: 'No. Trimming runs in your browser through FFmpeg compiled to WebAssembly. The file never leaves your device.' }
    ]
  },

  'video/audio': {
    article: [
      { heading: 'Two jobs: add sound or remove it',
        body: [
          'Remove audio makes a silent copy of your video. The picture stream is copied untouched, so it is fast and lossless, and only the soundtrack is dropped.',
          'Add audio takes a second file and puts its sound on your video, replacing any audio that was already there. The second file can be an audio file or another video; the tool uses its first audio track.'
        ] },
      { heading: 'What happens when the lengths differ',
        body: [
          'The output is always the length of your video. If the new audio is longer, it is cut off where the video ends. If it is shorter, the remaining video plays in silence.',
          'The new soundtrack is encoded as AAC at 128 kbps in an MP4, which every phone, browser and editor accepts. The video stream is copied without re-encoding when the format allows; if it does not, the tool re-encodes it as H.264 so the result still plays.'
        ] }
    ],
    faq: [
      { q: 'Can I extract the audio from a video as an MP3?', a: 'Not with this tool. It always produces a video. It adds, replaces or removes the soundtrack of a video you already have.' },
      { q: 'Can I mix new music with the original sound?', a: 'No. Adding audio replaces the existing soundtrack rather than mixing with it.' },
      { q: 'Why did it say my audio source has no audio track?', a: 'The second file you chose contains no sound stream, for example a screen recording made without audio. Choose a file that plays with sound.' }
    ]
  },

  'image/passport-photo': {
    article: [
      { heading: 'Sizes this tool produces',
        body: [
          'US Passport exports a 600 x 600 pixel JPEG, which is 2 x 2 inches (51 x 51 mm) at 300 DPI. US Visa Digital is also 600 x 600 and tries to keep the file under 240 KB, the limit on the online visa application. The 35 x 45 mm preset, used by the UK, the Schengen countries, India and many others, exports 413 x 531 pixels. The Canada preset is 50 x 70 mm, 591 x 827 pixels.',
          'Every preset is calculated at 300 DPI, so a file printed at actual size comes out at the physical size the preset names.'
        ] },
      { heading: 'Print sheets',
        body: [
          'Instead of a single digital file you can download a print sheet: the photo tiled onto a 4 x 6 inch, US Letter or A4 page at 300 DPI. A 4 x 6 print from a pharmacy kiosk or photo lab is usually the cheapest way to get physical passport photos. Print at 100% scale with no fit-to-page option, or the photos come out the wrong size.'
        ] },
      { heading: 'Getting a photo that is accepted',
        body: [
          'Auto Align Face uses a MediaPipe face detection model that runs in your browser to centre and scale your face to the guide. You can then drag, zoom and rotate by hand.',
          'The tool does not change your background, lighting or expression, and it does not retouch, since most authorities reject edited photos. Take the picture facing the camera against a plain, light wall with even light. Rules differ by country, and Canada usually requires a photo from a commercial photographer, so check your issuing authority before submitting.'
        ] }
    ],
    faq: [
      { q: 'Is my photo uploaded anywhere?', a: 'No. Cropping, face alignment and export all run in your browser. Only the face detection model is downloaded, once; your photo stays on your device.' },
      { q: 'Can it remove or whiten the background?', a: 'No. Photograph yourself against a plain light background instead. Many authorities also reject photos with an artificially replaced background.' },
      { q: 'How big is the head supposed to be?', a: 'For a US passport, roughly 1 to 1 3/8 inches from chin to top of head on the 2 x 2 inch photo. Zoom until your face fills the on-screen guide.' }
    ]
  },

  'ml/image2text': {
    article: [
      { heading: 'How the text is recognised',
        body: [
          'Text recognition uses Tesseract, a long-established open-source OCR engine, compiled to WebAssembly and run in your browser. The engine and the language data for the language you pick download on first use; the image itself stays on your device.',
          'You can choose from 22 languages, including English, French, German, Spanish, Russian, Arabic, Chinese (Simplified and Traditional), Japanese and Korean, and Indian scripts such as Hindi, Bengali, Tamil, Telugu, Malayalam, Kannada, Gujarati, Marathi, Punjabi and Urdu. Picking the language that is actually in the image matters more than anything else for accuracy.'
        ] },
      { heading: 'What gives good results',
        body: [
          'OCR works best on printed text: screenshots, scanned pages, and photos of documents taken straight on with even light. It struggles with handwriting, stylised fonts, text over busy backgrounds, and photos taken at a steep angle.',
          'Every result carries a confidence score. Above 80% the text is usually clean; below 60% expect errors, and a sharper, better-lit or tighter-cropped image will help more than anything else.'
        ] }
    ],
    faq: [
      { q: 'Is my image uploaded for OCR?', a: 'No. Recognition runs locally in your browser. Only the OCR engine and language data are downloaded.' },
      { q: 'Can it read handwriting?', a: 'Poorly. Tesseract is trained on printed text. Neat block capitals sometimes work; cursive generally does not.' },
      { q: 'How do I get the text out?', a: 'Copy Text puts it on your clipboard, and Download as TXT saves it as a plain text file.' }
    ]
  },

  'text/word-count': {
    article: [
      { heading: 'How each number is counted',
        body: [
          'Words are runs of characters separated by whitespace, so hyphenated words and contractions count as one word and a number counts as a word. This matches how most word processors count.',
          'Characters are reported twice: with spaces, which is what most social media and form limits measure, and without spaces, which some translation and publishing rates use. Sentences are counted at full stops, question marks, exclamation marks and ellipses. Paragraphs are blocks separated by a blank line.',
          'Reading time assumes 200 words per minute, a typical rate for reading on screen.'
        ] },
      { heading: 'Why count locally',
        body: [
          'Stats update as you type, and nothing you paste is sent anywhere. That makes it safe for unpublished manuscripts, essays before submission, legal text or client copy.'
        ] }
    ],
    faq: [
      { q: 'Why does my count differ slightly from Word or Google Docs?', a: 'Editors disagree on edge cases such as dashes surrounded by spaces, URLs and numbers with spaces in them. Differences are usually a handful of words in several thousand.' },
      { q: 'Does it count abbreviations like "e.g." as sentence ends?', a: 'Yes. The sentence count is a punctuation-based estimate, so abbreviations with full stops can raise it slightly.' },
      { q: 'Is there a length limit?', a: 'No fixed limit. Very long texts are limited only by your browser.' }
    ]
  },

  'video/reencode': {
    article: [
      { heading: 'Converting HEVC to H.264, and MP4 to WebM or MOV',
        body: [
          'Choose MP4 when you want a file that plays everywhere. The tool encodes the picture as H.264 in yuv420p with AAC audio, the combination that phones, TVs, browsers and editors almost all accept. This is the usual fix for an HEVC (H.265) phone recording that will not open on a Windows PC or an older TV.',
          'MOV uses exactly the same H.264 and AAC streams in a QuickTime container, which some Apple and editing workflows prefer. WebM is different: it encodes VP8 video with Vorbis audio, for websites and apps that ask for WebM specifically.'
        ] },
      { heading: 'What the quality and bitrate settings do',
        body: [
          'For MP4 and MOV, High, Medium and Low set the encoder quality target (CRF 20, 24 and 29) and how hard the encoder works, so High is slower as well as better looking. The bitrate box, 2000 kb/s by default, is a ceiling: simple footage may come out well below it, and busy footage is held to it.',
          'For WebM, the bitrate is the main control over quality and file size, and the quality menu mostly trades speed. For 1080p footage with a lot of movement, raise the bitrate to 4000 to 6000 kb/s. The minimum accepted value is 500. Audio is encoded at 96 kb/s in every format.'
        ] },
      { heading: 'What to expect on long videos',
        body: [
          'Every frame is decoded and encoded again inside your browser tab, on a single processor thread. That is far slower than a desktop encoder, so short clips are comfortable and long recordings take patience. Keep the tab open until it finishes.',
          'If you only need to shorten a video, use the trimmer instead. It can usually cut without re-encoding, which is much faster and loses no quality.'
        ] }
    ],
    faq: [
      { q: 'Is my video uploaded to be converted?', a: 'No. FFmpeg runs inside your browser as WebAssembly, and the converted file is created on your device.' },
      { q: 'Will re-encoding improve a blurry video?', a: 'No. Encoding can only keep or lose detail. A higher bitrate avoids adding new damage but cannot restore what the original has already lost.' },
      { q: 'Why is the new file bigger than the original?', a: 'The original was probably encoded more efficiently, for example as HEVC, or at a lower bitrate than you chose. Lower the bitrate or the quality setting to shrink it.' }
    ]
  },

  'video/resize': {
    article: [
      { heading: 'Choosing a size',
        body: [
          'When you load a video, the width and height boxes fill with its current dimensions. With Keep Aspect Ratio ticked, changing one updates the other so nothing looks stretched. Common targets are 1920 x 1080, 1280 x 720 and 854 x 480 for landscape video, and 1080 x 1920 for vertical.',
          'Untick the box to set both numbers freely. That stretches the picture to fit: this tool scales the whole frame and does not crop it or add black bars.'
        ] },
      { heading: 'Why your numbers may change by one pixel',
        body: [
          'H.264 video in this format needs an even width and height. If you type an odd number, the tool rounds it up by one and shows the final size before you start.'
        ] },
      { heading: 'Quality, sound and file size',
        body: [
          'The result is always an H.264 MP4, encoded with settings that favour speed and a small file (CRF 30, ultrafast preset). That suits sharing and messaging. It is not meant for a master copy, so keep your original.',
          'The soundtrack is copied across untouched when the MP4 format allows it, and converted to AAC when it does not. If you need finer control over quality, the re-encode tool has quality and bitrate settings.'
        ] }
    ],
    faq: [
      { q: 'Can I turn a 720p video into 1080p or 4K?', a: 'You can enter a larger size, but scaling up only enlarges the existing pixels. It adds no detail and makes the file bigger.' },
      { q: 'How do I make a video small enough to email or send?', a: 'Reduce the dimensions. Going from 1920 x 1080 to 1280 x 720 removes more than half of the pixels in every frame, which usually cuts the file size sharply.' },
      { q: 'Is the video uploaded?', a: 'No. It is resized by FFmpeg running in your browser, and the file stays on your device.' }
    ]
  },

  'image/crop': {
    article: [
      { heading: 'Cropping to an exact size',
        body: [
          'Drag inside the box to move it, drag a corner or an edge to resize it, or drag on the dark area to start a new selection. The readout under the picture shows the selection in real image pixels, not screen pixels, so 800 x 600 there means an 800 x 600 file.',
          'The selection starts as the middle 80% of the image. Thin guide lines divide it into thirds, which helps if you want to place a horizon or a face off centre.'
        ] },
      { heading: 'What happens to the image',
        body: [
          'The crop is taken from the full-resolution original even when the preview is scaled down to fit your screen, so you do not lose detail by cropping a large photo on a phone.',
          'JPEG and WebP images are saved in the same format at 92% quality. Everything else is saved as PNG, which is lossless and keeps transparency. The picture is redrawn, so hidden metadata such as GPS location is not carried into the cropped file.'
        ] }
    ],
    faq: [
      { q: 'Can I lock the crop to a square or 16:9?', a: 'Not at the moment. The box is free-form, so use the pixel readout to match the ratio you need. For passport and visa sizes, use the passport photo maker, which has fixed presets.' },
      { q: 'Does it work on a phone?', a: 'Yes. The handles respond to touch and have a larger touch area than they appear to.' },
      { q: 'Are my photos uploaded?', a: 'No. Cropping happens on a canvas in your browser and the file never leaves your device.' }
    ]
  },

  'image/rotate': {
    article: [
      { heading: 'Rotating and flipping are not the same',
        body: [
          'Rotating turns the picture, in steps of 90 degrees clockwise, 90 degrees anticlockwise, or 180 degrees. Flipping mirrors it. A selfie in which text reads backwards needs Flip Horizontal, while a photo lying on its side needs a rotation.',
          'The buttons build on each other: each click applies to what you see in the preview. Reset returns to the image you loaded.'
        ] },
      { heading: 'Why photos turn sideways in some apps',
        body: [
          'Many phones save the picture as the sensor saw it and add a hidden orientation tag telling apps how to turn it. Apps that ignore the tag show the photo sideways. This tool redraws the pixels the right way up and saves a new file without that tag, so it looks the same everywhere.'
        ] },
      { heading: 'Output format',
        body: [
          'JPEG photos are exported as JPEG at 92% quality. PNG, WebP and other images are exported as PNG, which keeps transparency but can make a WebP photo noticeably larger. Use the format converter afterwards if you need WebP again.'
        ] }
    ],
    faq: [
      { q: 'Can I straighten a photo by a few degrees?', a: 'No. Only 90 and 180 degree turns are supported, which avoids empty corners and blurring.' },
      { q: 'Does it remove location data?', a: 'Yes. The exported file is redrawn from pixels, so EXIF data such as GPS coordinates and camera details is not included.' },
      { q: 'Is my image uploaded?', a: 'No. Everything happens in your browser.' }
    ]
  },

  'text/latex-pdf': {
    article: [
      { heading: 'A real pdfTeX, running in the browser',
        body: [
          'Your source is compiled by pdfTeX built for WebAssembly, not converted by an approximation, so equations, numbering and page layout come out as LaTeX intends. The engine, core fonts and the article class download on first use, roughly 15 MB. The largest piece is then stored in your browser for next time.',
          'The amsmath, amssymb and geometry packages are included. For any other package, the engine asks the public SwiftLaTeX package server for that file by name. Your document text is not sent, but the names of the extra packages you use are, and the compile will fail if that server is unavailable.'
        ] },
      { heading: 'What works well, and what does not',
        body: [
          'It suits single-file documents: homework, short papers, equation sheets, letters and quick tests of a snippet. There is one source box, so you cannot add image files, a separate .bib file or your own .sty files. Bibliographies need to be written in the document with thebibliography.',
          'Each click runs LaTeX once. A table of contents and cross-references need two passes, so they are empty or show question marks the first time. Click Compile to PDF again and they fill in.'
        ] }
    ],
    faq: [
      { q: 'Is my document uploaded?', a: 'No. The source is compiled on your device. Only the engine files, and any extra packages you use, are downloaded.' },
      { q: 'Is this a replacement for Overleaf?', a: 'For a single private file, yes. It has no projects, collaboration, image uploads or version history.' },
      { q: 'Where do I see errors?', a: 'Open the Compilation Log. It shows the full pdfTeX output; the first line that starts with an exclamation mark is normally the real problem.' }
    ]
  },

  'ml/text-to-speech': {
    article: [
      { heading: 'Natural voices without a cloud service',
        body: [
          'Speech is generated by Kokoro, an open 82-million-parameter voice model released under the Apache 2.0 licence. It runs on your own device, so the text is never sent to a speech service. The model downloads once, about 98 MB, and your browser keeps it for later visits.',
          'There are ten voices: five American English, two British English, and one each for Spanish, Japanese and Mandarin. Pick a voice that matches the language of your text, because an English voice will not pronounce Spanish correctly.'
        ] },
      { heading: 'Length, speed and output',
        body: [
          'Each run accepts up to 2,000 characters, a little over two minutes of speech at normal speed. For longer scripts, generate one section at a time and join the files. Speed can be set from 0.5x to 2x.',
          'The result plays on the page and downloads as an uncompressed WAV file at 24 kHz, which opens in any audio or video editor.'
        ] },
      { heading: 'If it is slow',
        body: [
          'Generation uses your processor, so a recent laptop is much quicker than an older phone. The tool stops with a message if a step takes longer than a minute. If that happens, try a shorter passage.'
        ] }
    ],
    faq: [
      { q: 'Can I use the audio in a video or podcast?', a: 'The model licence, Apache 2.0, permits commercial use. You remain responsible for the text you have it read.' },
      { q: 'Can it clone my voice?', a: 'No. Only the ten built-in voices are available.' },
      { q: 'Can I get an MP3?', a: 'Not directly. The download is a WAV file, which most audio software can convert to MP3.' }
    ]
  },

  'image/heic-to-jpg': {
    article: [
      { heading: 'Why iPhone photos are HEIC, and why they will not open',
        body: [
          'iPhones have saved photos as HEIC since iOS 11 because the files are about half the size of a JPG at similar quality. The catch is support: many Windows PCs, older programs and website upload forms do not accept it. Converting to JPG gives you a file that opens everywhere.',
          'To avoid the problem in future, open Settings on the iPhone, choose Camera, then Formats, and pick Most Compatible. New photos are then saved as JPG, and take more space.'
        ] },
      { heading: 'JPG, PNG or WebP',
        body: [
          'JPG at 90% quality, the default, is right for almost every photo. Expect the JPG to be larger than the HEIC, often around twice the size, because JPG compresses less efficiently. That is normal and does not mean quality was added.',
          'PNG keeps every decoded pixel but makes very large files, so choose it only for further editing. WebP is smaller than JPG and works in all current browsers.'
        ] },
      { heading: 'What is kept and what is not',
        body: [
          'Photos keep their full resolution and are saved the right way up. Hidden details such as GPS location, date taken and camera settings are not copied to the new file. That is good for sharing, but keep your originals if you sort photos by date.',
          'For a Live Photo, the still picture is converted. The motion part is stored in a separate video file.'
        ] }
    ],
    faq: [
      { q: 'Are my photos uploaded?', a: 'No. A decoder of about 3 MB is downloaded to your browser once, and every photo is converted on your own device.' },
      { q: 'How many photos can I convert at once?', a: 'There is no set limit. Photos are converted one after another, so a large batch simply takes longer. On a phone, convert a large album in smaller groups to avoid running out of memory.' },
      { q: 'Why does it say my file is not HEIC?', a: 'iPhones often convert photos to JPG automatically when you email them or pick them on a website. If that has happened, the file is already a JPG, even if its name still ends in .heic.' }
    ]
  },

  'pdf/jpg-to-pdf': {
    article: [
      { heading: 'Each image becomes one page',
        body: [
          'Add as many images as you need, use the arrows to order them, and every image is placed on its own page. JPG, PNG, WebP and iPhone HEIC photos can be mixed in the same PDF.',
          'A4 and US Letter centre each picture and scale it to fit the page without cropping. With Match each image, wide photos get landscape pages and tall ones get portrait. Same as image makes the page exactly the shape of the picture, which is best for screenshots and for reading on screen.'
        ] },
      { heading: 'Quality and file size',
        body: [
          'JPG and PNG pictures are placed in the PDF without lossy compression, so no quality is lost. The PDF is therefore about as large as your images added together. If it is too big to email, run the photos through the image compressor first.',
          'There is one exception. Phone photos that carry a rotation tag are redrawn the right way up, because PDF readers ignore that tag and would show them sideways. HEIC photos are converted to JPG, and WebP to PNG.'
        ] }
    ],
    faq: [
      { q: 'Are my images uploaded?', a: 'No. The PDF is built in your browser, which matters for photos of passports, receipts and signed forms.' },
      { q: 'Can I search or copy the text in the PDF?', a: 'No. The pages are pictures. To get the words out of a photo, use the image to text tool.' },
      { q: 'Is there a watermark or a page limit?', a: 'Neither. The only limit is the memory on your device.' }
    ]
  },

  'pdf/merge': {
    article: [
      { heading: 'Merging without uploading',
        body: [
          'PDFs people merge are often the ones they should be careful with: contracts, bank statements, medical letters, job applications. Many online mergers send the files to a server. Here they are read, joined and saved by your own browser.'
        ] },
      { heading: 'What carries over',
        body: [
          'Pages are copied whole, not turned into pictures, so text stays sharp, selectable and searchable, and images keep their quality. Different page sizes and orientations can sit in one document.',
          'Bookmarks are not carried over. Fillable form fields may stop being editable, and a digital signature is no longer valid once pages move to a new file. If you need those, keep the originals as well.'
        ] },
      { heading: 'If a file will not add',
        body: [
          'Each PDF is opened as you add it, and the page count appears next to its name. A file that needs a password is refused, so save an unlocked copy first. If a file is reported as damaged, opening it in a PDF reader and printing it to a new PDF often repairs it.'
        ] }
    ],
    faq: [
      { q: 'Are my PDFs uploaded?', a: 'No. Everything happens on your device.' },
      { q: 'Is there a limit on files or pages?', a: 'No fixed limit. Very large scans are limited by the memory on your device, so a computer copes better than a phone.' },
      { q: 'Can I merge a photo with a PDF?', a: 'Yes, in two steps. Turn the photo into a PDF with the JPG to PDF tool, then merge the two files here.' }
    ]
  },

  'time/timezone-converter': {
    article: [
      { heading: 'Daylight saving time is handled for the date you pick',
        body: [
          'Conversions use the time zone database built into your browser, the same IANA data your operating system uses, and are calculated for the specific date you enter. That matters because daylight saving time starts and ends on different dates in different countries: London and New York are usually five hours apart, but for a few weeks each spring and autumn they are four.',
          'Zones are named by region, such as America/New_York or Asia/Kolkata, rather than abbreviations like EST or IST. Abbreviations are ambiguous, since IST means India, Ireland or Israel depending on who writes it, and they do not say whether daylight saving applies.'
        ] },
      { heading: 'Comparing several cities at once',
        body: [
          'The converter shows your chosen time alongside four other zones, by default New York, London, India and Singapore, each with its UTC offset. The source zone defaults to your own device time zone. Use it to check a meeting time across a distributed team; the meeting planner tool goes further and finds overlapping working hours.'
        ] }
    ],
    faq: [
      { q: 'Why is the offset different from last month?', a: 'One of the zones has entered or left daylight saving time. The converter uses the rules for the date you entered, so the offset is correct for that date.' },
      { q: 'Does India observe daylight saving time?', a: 'No. Asia/Kolkata is UTC+5:30 all year, so its offset from Europe and North America changes twice a year when they switch.' },
      { q: 'Is any data sent to a server?', a: 'No. Conversion is done by your browser using its built-in time zone data.' }
    ]
  }
};

/** Article + FAQ for a tool path, or null. */
export function getToolArticle(toolPath) {
  return TOOL_ARTICLES[toolPath] || null;
}

/**
 * Long-form article content for a tool page: the "what this actually does" prose,
 * plus its FAQ.
 *
 * Rendered into BOTH the live tool page (below the tool UI) and the prerendered
 * crawler body, from this one function. That is deliberate and not optional — the
 * client router replaces <main> on first render, so content that existed only in the
 * prerendered HTML would be served to Googlebot and never to a human. That is
 * cloaking, and it is a manual-action risk, not a clever trick.
 *
 * Tools without an `article` entry render nothing here, so this degrades cleanly
 * while coverage is filled in.
 */
export function renderToolArticle(tool) {
  if (!tool) return '';

  const extra = getToolArticle(`${tool.category}/${tool.id}`) || {};
  const sections = (extra.article || [])
    .map(({ heading, body = [] }) => `
      <section class="mt-6">
        <h2 class="text-lg font-bold text-slate-900 dark:text-white">${heading}</h2>
        ${body.map(par => `<p class="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">${par}</p>`).join('')}
      </section>`)
    .join('');

  const steps = Array.isArray(tool.howToUse) && tool.howToUse.length
    ? `
      <section class="mt-6">
        <h2 class="text-lg font-bold text-slate-900 dark:text-white">How to use ${tool.name}</h2>
        <ol class="mt-2 list-decimal space-y-1 pl-5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          ${tool.howToUse.map(step => `<li>${step}</li>`).join('')}
        </ol>
      </section>`
    : '';

  const faqItems = extra.faq || tool.faq;
  const faq = Array.isArray(faqItems) && faqItems.length
    ? `
      <section class="mt-6">
        <h2 class="text-lg font-bold text-slate-900 dark:text-white">Questions</h2>
        <dl class="mt-2 space-y-3">
          ${faqItems.map(({ q, a }) => `
            <div>
              <dt class="text-sm font-semibold text-slate-800 dark:text-slate-100">${q}</dt>
              <dd class="mt-1 text-sm leading-relaxed text-slate-600 dark:text-slate-300">${a}</dd>
            </div>`).join('')}
        </dl>
      </section>`
    : '';

  if (!sections && !steps && !faq) return '';

  return `
    <div class="border-t border-slate-200 px-4 py-5 dark:border-gray-700 sm:p-6" data-agent-region="tool-article">
      ${steps}${sections}${faq}
    </div>
  `;
}
