/**
 * Centralized metadata for all tools
 * Used for SEO, tool descriptions, and site structure
 */

// Site-wide information
export const siteInfo = {
  name: 'SafeWebTool',
  // Search-result title for the homepage; the brand is appended.
  seoTitle: 'Free Video, Image & PDF Tools, No Upload',
  tagline: 'A safe, open-source collection of everyday tools that run in your browser.',
  philosophy: 'Your files stay private - processing happens in your browser. **No uploads, no login, no ads, no paywalls**. Free, open-source tools [built by the community](https://github.com/ratheeshkpattambi/safewebtool).',
  description: 'Free, open-source tools to convert, compress and edit video, images, PDFs and text in your browser. Nothing is uploaded: your files stay on your device.',
  keywords: ['online tools', 'privacy tools', 'browser tools', 'no upload tools', 'local processing', 'ad-free tools', 'no login']
};

export const baseUrl = 'https://safewebtool.com';

export const routeAliases = {
  '/image/passport': 'image/passport-photo'
};

const canonicalRouteByToolPath = Object.fromEntries(
  Object.entries(routeAliases).map(([aliasPath, toolPath]) => [toolPath, aliasPath])
);

// The one path normaliser for the whole app: strips query, hash and trailing slashes so
// /video/resize and /video/resize/ are the same key everywhere — routing, metadata
// lookups and nav highlighting all import this rather than rolling their own.
export function normalizeRoutePath(path = '/') {
  const withoutQuery = path.split('?')[0].split('#')[0];
  const withLeadingSlash = withoutQuery.startsWith('/') ? withoutQuery : `/${withoutQuery}`;
  return withLeadingSlash.replace(/\/+$/, '') || '/';
}

function resolveMetadataPath(path) {
  const normalizedPath = normalizeRoutePath(path);
  return routeAliases[normalizedPath] ? `/${routeAliases[normalizedPath]}` : normalizedPath;
}

function getCanonicalPath(path) {
  const normalizedPath = normalizeRoutePath(path);
  const metadataPath = resolveMetadataPath(normalizedPath);
  const toolPath = metadataPath.split('/').filter(Boolean).join('/');
  return canonicalRouteByToolPath[toolPath] || normalizedPath;
}

// Canonical URLs are the short, extensionless form (/video/reencode) — the URL the
// prerendered flat file serves directly with a 200. Never emit a trailing slash here:
// that form redirects, and a canonical pointing at a redirect is not indexable.
export function getCanonicalPathForToolPath(toolPath) {
  return canonicalRouteByToolPath[toolPath] || `/${toolPath}`;
}

export function getCanonicalUrlForToolPath(toolPath) {
  return `${baseUrl}${getCanonicalPathForToolPath(toolPath)}`;
}

export function getToolEntries() {
  return Object.entries(tools).map(([path, tool]) => ({
    path,
    tool,
    canonicalPath: getCanonicalPathForToolPath(path),
    canonicalUrl: getCanonicalUrlForToolPath(path)
  }));
}

export function getToolSearchText(path, tool) {
  return [
    path,
    tool.name,
    tool.description,
    tool.useCase,
    tool.category,
    ...(tool.keywords || [])
  ].filter(Boolean).join(' ').toLowerCase();
}

// Tool categories metadata
export const categories = {
  video: {
    id: 'video',
    seoTitle: 'Free Online Video Tools, No Upload',
    name: 'Video Tools',
    description: 'Free online video tools for resizing, converting, and analyzing videos. No upload required - all processing happens in your browser.',
    icon: '🎥',
    keywords: ['video tools', 'video converter', 'video processor', 'browser video tools']
  },
  image: {
    id: 'image',
    seoTitle: 'Free Online Image Tools, No Upload',
    name: 'Image Tools',
    description: 'Free online image editing and optimization tools. Resize, crop, and convert images without uploading them to a server.',
    icon: '🖼️',
    keywords: ['image tools', 'image editor', 'resize images', 'optimize images']
  },
  pdf: {
    id: 'pdf',
    seoTitle: 'Free PDF Tools Online, No Upload',
    name: 'PDF Tools',
    description: 'Free PDF tools that run in your browser. Compress, sign, redact and merge PDFs, or turn images into one, without uploading your documents to a server.',
    icon: '📄',
    keywords: ['pdf tools', 'compress pdf', 'sign pdf', 'redact pdf', 'merge pdf', 'jpg to pdf', 'private pdf tools', 'pdf tools no upload']
  },
  text: {
    id: 'text',
    seoTitle: 'Free Online Text & Code Tools',
    name: 'Text Tools',
    description: 'Free online text editing and formatting tools. Edit, validate, and convert text and code formats in your browser.',
    icon: '📝',
    keywords: ['text tools', 'text editor', 'text formatter', 'code validator']
  },
  ml: {
    id: 'ml',
    seoTitle: 'AI Tools in Your Browser: OCR, Speech, More',
    name: 'ML Tools',
    description: 'Run machine learning models locally in your browser. No uploads, no server-side processing.',
    icon: '🤖',
    keywords: ['machine learning', 'ml', 'ai', 'face detection', 'local ml']
  },
  time: {
    id: 'time',
    seoTitle: 'Timer, Time Zone & Date Calculators',
    name: 'Time Tools',
    description: 'Simple browser-based time tools for timers, meeting planning, time zones, deadlines, and date math.',
    icon: '⏱️',
    keywords: ['timer', 'time tools', 'countdown', 'time zones', 'meeting planner', 'business days', 'date calculator']
  }
};

// Tool-specific metadata
export const tools = {
  'video/info': {
    id: 'info',
    category: 'video',
    seoTitle: 'Video Metadata Viewer Online, No Upload',
    name: 'Extract Video Metadata',
    description: 'Extract metadata (codec, resolution, duration, bitrate) from MP4 and other video files. All in your browser, no uploads.',
    icon: '📊',
    keywords: ['video info', 'video metadata', 'video properties', 'video analyzer', 'check video codec', 'video resolution checker'],
    howToUse: [
      'Drop your video file into the upload area or click to select a file',
      'The tool will automatically extract and display all metadata',
      'View detailed information about video resolution, codec, framerate, and audio properties'
    ],
    useCase: 'Find out technical details about your videos before uploading, sharing, or editing them.',
    related: ['video/trim', 'video/resize', 'video/reencode']
  },
  'video/resize': {
    id: 'resize',
    category: 'video',
    seoTitle: 'Resize Video Online, No Upload',
    name: 'Video Resize',
    description: 'Free online video resizer. Change video width, height and resolution with the aspect ratio locked, all processed locally in your browser.',
    icon: '🔄',
    keywords: ['video resize', 'resize video', 'change video resolution', 'video dimensions', 'scale video online', 'reduce video size'],
    howToUse: [
      'Upload your video by dropping it or selecting from your device',
      'Set the desired width and height (maintains aspect ratio by default)',
      'Click "Resize Video" to process',
      'Download the resized video when complete'
    ],
    useCase: 'Perfect for reducing video size for sharing on social media or adjusting dimensions for specific platforms.',
    related: ['video/trim', 'video/reencode', 'video/mp4']
  },
  'video/trim': {
    id: 'trim',
    category: 'video',
    seoTitle: 'Trim Video Online Free, No Upload',
    name: 'Video Trimmer',
    description: 'Free online video trimmer. Cut videos to specific start and end points without losing quality, all processed in your browser.',
    icon: '✂️',
    keywords: ['video trim', 'trim video', 'cut video', 'video editor', 'clip video'],
    howToUse: [
      'Upload your video by dropping it or selecting from your device',
      'Use the slider to set start and end points',
      'Preview your trimmed video',
      'Click "Trim Video" to process',
      'Download the trimmed video when complete'
    ],
    useCase: 'Perfect for removing unwanted parts from videos or creating short clips for sharing.',
    related: ['video/resize', 'video/gif', 'video/reencode'],
    faq: [
      { q: 'Does this video trimmer upload my video to a server?', a: 'No. All trimming is done using FFmpeg WebAssembly running entirely in your browser. Your video never leaves your device.' },
      { q: 'What video formats does the trimmer support?', a: 'MP4, WebM, MOV, and most common video formats are supported.' },
      { q: 'Is there a file size limit?', a: 'There is no server-side limit. Very large files may be slower depending on your device memory, but no data is uploaded.' }
    ]
  },
  'video/reverse': {
    id: 'reverse',
    category: 'video',
    seoTitle: 'Reverse Video Online Free, No Upload',
    name: 'Video Reverse',
    description: 'Free online video reverser. Play videos backwards with custom start and end points, optionally remove audio — all processed privately in your browser.',
    icon: '⏪',
    keywords: ['video reverse', 'reverse video', 'backwards video', 'video editor', 'reverse playback', 'remove audio'],
    howToUse: [
      'Upload your video by dropping it or selecting from your device',
      'Use the slider to set start and end points for the section to reverse',
      'Choose whether to remove audio (recommended for reversed videos)',
      'Click "Reverse Video" to process',
      'Download the reversed video when complete'
    ],
    useCase: 'Perfect for creating creative effects, reversing action sequences, or making videos play backwards for entertainment. Audio removal option ensures better results.',
    related: ['video/trim', 'video/reencode', 'video/gif']
  },
  'video/reencode': {
    id: 'reencode',
    category: 'video',
    seoTitle: 'Video Converter: MP4, WebM, MOV, No Upload',
    name: 'Video Re-encode',
    description: 'Free online video converter. Convert videos between MP4, WebM, and MOV formats with adjustable quality settings, processed entirely in your browser.',
    icon: '🔄',
    keywords: ['video converter', 'video format converter', 'mp4 converter', 'webm converter', 'change video format', 'video quality settings'],
    howToUse: [
      'Upload your video using the drop area or file selector',
      'Choose your desired output format (MP4, WebM, or MOV)',
      'Select quality level and bitrate',
      'Click "Re-encode Video" to start processing',
      'Download the converted video once complete'
    ],
    useCase: 'Use when you need to convert videos to a specific format for compatibility with different devices or platforms.',
    related: ['video/mp4', 'video/trim', 'video/resize']
  },
  'video/gif': {
    id: 'gif',
    category: 'video',
    seoTitle: 'Video to GIF Converter, No Upload',
    name: 'Video to GIF',
    description: 'Free online video to GIF converter. Create optimized GIF animations from video files with custom settings, all processed locally in your browser.',
    icon: '🎞️',
    keywords: ['video to gif', 'gif maker', 'convert video to gif', 'create gif from video', 'gif converter', 'animated gif creator'],
    howToUse: [
      'Upload your video file',
      'Set the dimensions, framerate, and duration for your GIF',
      'Adjust quality settings to balance file size and appearance',
      'Click "Create GIF" to convert',
      'Download your new GIF animation'
    ],
    useCase: 'Perfect for creating shareable animations for social media, forums, or messaging apps from your videos.',
    featured: true,
    related: ['video/trim', 'video/resize', 'video/reverse']
  },
  'video/audio': {
    id: 'audio',
    category: 'video',
    seoTitle: 'Add or Remove Audio from Video, No Upload',
    name: 'Add or Remove Audio from Video',
    description: 'Add audio to a video or remove its sound. Copy audio from another video or audio file, handle different lengths, and export MP4 locally in your browser.',
    icon: '🔊',
    keywords: ['add audio to video', 'remove audio from video', 'replace video audio', 'copy audio from video', 'mute video', 'video audio tool'],
    howToUse: [
      'Choose the video whose picture you want to keep',
      'Pick Add audio or Remove audio',
      'For Add audio, choose a second video or audio file as the sound source',
      'Click the process button and download the MP4 result'
    ],
    useCase: 'Use when you need to mute a video, add sound to a silent video, or copy audio from one video into another without uploading private media.',
    related: ['video/trim', 'video/reencode', 'ml/transcribe'],
    agent: {
      inputs: [
        { name: 'source video', type: 'file', accept: 'video/*', selector: '#fileInput' },
        { name: 'audio source', type: 'file', accept: 'video/*,audio/*', selector: '#audioFileInput', optionalForModes: ['remove'] },
        { name: 'mode', type: 'radio', selector: 'input[name="audioMode"]', values: ['replace', 'remove'] }
      ],
      outputs: [
        { name: 'processed MP4 video', formats: ['video/mp4'], selector: '#downloadContainer a[download]' }
      ],
      selectors: {
        audioFileInput: '#audioFileInput',
        modeReplace: '#modeReplace',
        modeRemove: '#modeRemove',
        commandSummary: '#lastCommandSummary',
        outputVideo: '#output-video',
        download: '#downloadContainer a[download]'
      },
      exampleTasks: [
        'Use audio from one video in another video.',
        'Remove audio from a video and download a silent MP4.',
        'Add an audio file to a silent video while keeping files in the browser.'
      ]
    }
  },
  'video/mp4': {
    id: 'mp4',
    category: 'video',
    seoTitle: 'Convert Video to MP4 Online, No Upload',
    name: 'Convert to MP4',
    description: 'Convert nearly any video to MP4 (H.264 + AAC) with optional resolution and quality controls. All processing happens in your browser with FFmpeg WASM.',
    icon: '🎥',
    keywords: ['mp4 converter', 'convert to mp4', 'video to mp4', 'h264', 'aac', 'video converter'],
    howToUse: [
      'Upload your video (AVI, MKV, MOV, WebM, MP4, and more).',
      'Choose target resolution (keep source, 4K, 1080p, 720p, etc.).',
      'Pick a quality level and target bitrate.',
      'Click "Convert to MP4" and download the result.'
    ],
    useCase: 'Create universally compatible MP4 files for web and mobile. Inspired by CloudConvert\'s MP4 converter, implemented fully client-side for privacy.',
    related: ['video/reencode', 'video/trim', 'video/resize']
  },
  'video/compress': {
    id: 'compress',
    category: 'video',
    seoTitle: 'Compress Video to 20MB for Discord, Email',
    name: 'Compress Video to Size',
    description: 'Make a video fit under a size limit for Discord, email or a form. Choose the size and the quality is worked out for you. No upload, no watermark.',
    icon: '🎞️',
    keywords: ['compress video for discord', 'compress video to 20mb', 'compress video to 10mb', 'reduce video size', 'video too large to send', 'compress video for email', 'make video smaller'],
    howToUse: [
      'Drop your video in, or click "Select video"',
      'Choose the size it has to fit under',
      'Click "Compress video" and keep the page open',
      'Watch the result and download the MP4'
    ],
    useCase: 'Send a clip on Discord or by email when it is over the limit, without a watermark or an account.',
    featured: true,
    related: ['video/trim', 'video/resize', 'video/mp4'],
    agent: {
      inputs: [{ name: 'video', type: 'file', accept: 'video/*', selector: '#fileInput' }],
      outputs: [{ name: 'compressed MP4', formats: ['video/mp4'], selector: '#downloadContainer a[download]' }]
    }
  },
  'image/resize': {
    id: 'resize',
    category: 'image',
    seoTitle: 'Resize Image Online, No Upload',
    name: 'Image Resize',
    description: 'Free online image resizer. Change image dimensions and resolution while maintaining quality, all processed locally in your browser.',
    icon: '🖼️',
    keywords: ['image resize', 'resize image', 'image dimensions', 'optimize images', 'scale photo', 'change image size'],
    howToUse: [
      'Upload your image by dropping it or selecting from your device',
      'Set the desired width and height (maintains aspect ratio by default)',
      'Click "Resize Image" to process',
      'Download the resized image when complete'
    ],
    useCase: 'Perfect for reducing image size for websites, social media, or email attachments.',
    related: ['image/compressor', 'image/crop', 'image/passport-photo']
  },
  'image/compressor': {
    id: 'compressor',
    category: 'image',
    seoTitle: 'Compress Image Online, No Upload',
    name: 'Image Compressor',
    description: 'Free online image compressor. Reduce file size of JPEG, PNG, and WebP images while maintaining visual quality, all processed locally in your browser.',
    icon: '🗜️',
    keywords: ['image compressor', 'compress image', 'reduce image size', 'optimize images', 'image optimization'],
    howToUse: [
      'Upload your image by dropping it or selecting from your device',
      'Adjust compression quality using the slider (lower = smaller file)',
      'Choose output format (auto, JPEG, PNG, or WebP)',
      'Optionally preserve EXIF metadata',
      'Click "Compress Image" to process',
      'Compare before and after results',
      'Download the compressed image'
    ],
    useCase: 'Perfect for reducing image file sizes for web use, email attachments, or storage optimization while maintaining good visual quality.',
    featured: true,
    related: ['image/resize', 'image/crop', 'image/passport-photo'],
    faq: [
      { q: 'Does the image compressor upload my photos to a server?', a: 'No. Compression runs entirely in your browser using JavaScript. Your images are never sent anywhere.' },
      { q: 'Which image formats are supported?', a: 'JPEG, PNG, and WebP. You can also choose a different output format from your source.' },
      { q: 'How much can it compress an image?', a: 'Typically 40–90% size reduction depending on the image and quality setting, with minimal visible difference at higher quality levels.' }
    ]
  },
  'image/heic-to-jpg': {
    id: 'heic-to-jpg',
    category: 'image',
    seoTitle: 'HEIC to JPG Converter Free, No Upload',
    name: 'HEIC to JPG',
    description: 'Convert iPhone HEIC photos to JPG, PNG or WebP in your browser. Convert many at once, with no upload, no watermark and no sign-up.',
    icon: '📱',
    keywords: ['heic to jpg', 'convert heic to jpg', 'heic to png', 'heic converter', 'heif to jpg', 'iphone photo converter', 'open heic on windows', 'heic to jpg without uploading'],
    howToUse: [
      'Drop your HEIC photos in, or click "Select Photos" and pick as many as you like',
      'Choose JPG, PNG or WebP, and a quality level',
      'Click the Convert button',
      'Download photos one by one, or all together as a ZIP'
    ],
    useCase: 'Open iPhone photos on Windows, or upload them to sites that reject HEIC files.',
    featured: true,
    related: ['image/compressor', 'pdf/jpg-to-pdf', 'image/convert'],
    agent: {
      inputs: [{ name: 'HEIC photos', type: 'file', accept: '.heic,.heif', selector: '#fileInput' }]
    }
  },
  'image/crop': {
    id: 'crop',
    category: 'image',
    seoTitle: 'Crop Image Online, No Upload',
    name: 'Image Crop',
    description: 'Free online image crop tool. Drag a crop box directly on your photo — works with mouse and touch, all processed locally in your browser.',
    icon: '✂️',
    keywords: ['image crop', 'crop image', 'trim image', 'image editor', 'visual crop tool'],
    howToUse: [
      'Open the page and start with the built-in sample image or upload your own image',
      'Drag the highlighted box on the image to choose the crop area',
      'Resize from the corners or edges — the pixel size updates live',
      'Click "Crop & Download" to process and download the result'
    ],
    useCase: 'Perfect for removing unwanted edges, extracting a subject, or preparing exact image dimensions for websites and social media.',
    related: ['image/resize', 'image/compressor', 'image/passport-photo']
  },
  'image/convert': {
    id: 'convert',
    category: 'image',
    seoTitle: 'Convert PNG, JPG & WebP, No Upload',
    name: 'Image Format Converter',
    description: 'Convert images between JPG, PNG, and WebP with adjustable quality. All conversion happens locally in your browser — your photos are never uploaded.',
    icon: '🔁',
    keywords: ['image converter', 'convert image format', 'png to jpg', 'jpg to webp', 'webp to png', 'change image format online', 'image format converter', 'private image tool'],
    howToUse: [
      'Upload your image by dropping it or selecting from your device',
      'Choose the output format (JPG, PNG, or WebP)',
      'Adjust the quality slider for JPG or WebP output',
      'Click "Convert Image" and download the result'
    ],
    useCase: 'Convert screenshots, photos, and graphics into the format a website, form, or app requires — without uploading your images to a conversion server.',
    related: ['image/heic-to-jpg', 'image/compressor', 'image/resize']
  },
  'image/rotate': {
    id: 'rotate',
    category: 'image',
    seoTitle: 'Rotate or Flip Image Online, No Upload',
    name: 'Image Rotator',
    description: 'Rotate images by 90 or 180 degrees, or flip them horizontally and vertically, with a live preview. All processing happens locally in your browser — no uploads.',
    icon: '🔄',
    keywords: ['rotate image', 'image rotator', 'rotate photo online', 'flip image horizontally', 'flip image vertically', 'fix sideways photo', 'mirror image', 'private image tool'],
    howToUse: [
      'Upload your image by dropping it or selecting from your device',
      'Click 90° CW, 90° CCW, 180°, Flip Horizontal, or Flip Vertical — combine as needed',
      'Check the live preview after each step (use Reset to start over)',
      'Click "Export Rotated Image", then download the result'
    ],
    useCase: 'Fix sideways phone photos, mirror selfies, or straighten scanned documents without sending your pictures to a server.',
    related: ['image/convert', 'image/resize', 'image/crop']
  },
  'image/passport-photo': {
    id: 'passport-photo',
    category: 'image',
    seoTitle: 'Free Passport Photo Maker, No Upload',
    name: 'Passport Photo Maker',
    description: 'Free private passport, visa, and ID photo maker. Auto-align faces, crop to official sizes, and export JPEGs or print sheets — no uploads.',
    icon: '🪪',
    keywords: ['passport photo maker', 'visa photo', 'id photo', '2x2 photo', '35x45 photo', 'passport photo online', 'private photo tool'],
    howToUse: [
      'Choose a passport, visa, or ID photo preset',
      'Upload a portrait photo from your device',
      'Use browser face assist to auto-align the head, then fine-tune manually',
      'Download a digital photo or a 4x6 print sheet'
    ],
    useCase: 'Make correctly sized passport, visa, and ID photos without uploading your face photo to a server or paying for a simple digital export.',
    featured: true,
    related: ['image/resize', 'image/compressor', 'ml/face_detect'],
    faq: [
      { q: 'Does the passport photo maker upload my photo?', a: 'No. All cropping, resizing, and face alignment happens in your browser. Your photo never leaves your device.' },
      { q: 'Which passport photo sizes are supported?', a: 'US 2×2 inch, UK 35×45mm, EU 35×45mm, Indian 35×35mm, and many other standard formats. Custom dimensions are also supported.' },
      { q: 'Does the face detection upload my image?', a: 'No. Face alignment uses MediaPipe running entirely in your browser — your photo is not uploaded even for the face-detection step.' }
    ],
    agent: {
      privacy: {
        mode: 'browser-local',
        fileUpload: false,
        note: 'Photos are processed in the browser. MediaPipe face assist may download a model/library, but the user photo is not uploaded.'
      },
      inputs: [
        {
          name: 'photo',
          type: 'file',
          accept: 'image/*'
        }
      ],
      outputs: [
        {
          name: 'digital photo',
          formats: ['image/jpeg']
        },
        {
          name: 'print sheet',
          formats: ['image/jpeg']
        }
      ],
      selectors: {
        ready: '.tool-container[data-tool-ready="true"]',
        fileInput: '#fileInput',
        preset: '#presetSelect',
        faceAssistStatus: '#faceStatus',
        autoAlignFace: '#autoAlignBtn',
        downloadDigital: '#downloadDigitalBtn',
        downloadPrintSheet: '#downloadPrintBtn',
        resultContainer: '#downloadContainer'
      },
      externalDownloads: [
        {
          purpose: 'optional browser face assist',
          hosts: ['cdn.jsdelivr.net', 'storage.googleapis.com']
        }
      ],
      exampleTasks: [
        'Create a 600x600 US passport photo from a local portrait image.',
        'Create a US visa digital JPEG under the target file-size limit.',
        'Create a 4x6 print sheet for local printing.'
      ]
    }
  },
  'image/compress-to-size': {
    id: 'compress-to-size',
    category: 'image',
    seoTitle: 'Compress Image to 50KB, 100KB or 20KB',
    name: 'Compress Image to Size',
    description: 'Get a photo or signature under a form limit such as 20 KB, 50 KB or 100 KB, at exact pixel dimensions if you need them. Runs in your browser, no upload.',
    icon: '📉',
    keywords: ['compress image to 50kb', 'compress image to 100kb', 'compress image to 20kb', 'resize image to 50kb', 'reduce photo size in kb', 'photo size for online form', 'compress jpeg to 200kb'],
    howToUse: [
      'Drop your photo in, or click "Select photo"',
      'Choose the size limit from the form',
      'Enter width and height only if the form asks for exact pixels',
      'Click "Compress photo" and download the JPG'
    ],
    useCase: 'Upload a photo or signature to an exam, job, visa or government form that rejects large files.',
    featured: true,
    related: ['image/passport-photo', 'image/compressor', 'pdf/compress'],
    agent: {
      inputs: [{ name: 'photo', type: 'file', accept: 'image/*,.heic,.heif', selector: '#fileInput' }],
      outputs: [{ name: 'compressed JPG', formats: ['image/jpeg'], selector: '#downloadContainer a[download]' }]
    }
  },
  'image/card-wallet': {
    id: 'card-wallet',
    category: 'image',
    seoTitle: 'Add Gym Card to Apple Wallet, Free',
    name: 'Membership Card Wallet',
    description: 'Add your gym, library or loyalty card to Apple Wallet from a photo of its barcode or QR code. Free, with no app and no account. Works on Android as a picture.',
    icon: '💳',
    keywords: ['add gym card to apple wallet', 'add qr code to apple wallet', 'add barcode to apple wallet', 'membership card wallet', 'gym card on phone', 'loyalty card wallet', 'scan barcode to phone', 'save qr code to phone', 'digital membership card', 'add gym card to phone free', 'barcode card app free'],
    howToUse: [
      'Tap "Take or choose a photo" and use a photo or screenshot of the code',
      'Give the card a name and a colour, then save it',
      'On an iPhone, tap "Add to Apple Wallet"',
      'On other phones, tap "Save as picture" to keep it in your photos'
    ],
    useCase: 'Leave the plastic gym, library and loyalty cards at home without paying for a card app.',
    featured: true,
    related: ['image/crop', 'image/heic-to-jpg', 'image/convert'],
    agent: {
      inputs: [{ name: 'photo of a code', type: 'file', accept: 'image/*,.heic,.heif', selector: '#fileInput' }],
      outputs: [{ name: 'card picture', formats: ['image/png'], selector: '#saveImage' }]
    }
  },
  'pdf/jpg-to-pdf': {
    id: 'jpg-to-pdf',
    category: 'pdf',
    seoTitle: 'JPG to PDF Converter Free, No Upload',
    name: 'JPG to PDF',
    description: 'Turn JPG, PNG, WebP and HEIC images into one PDF in your browser. Set the order, page size and margins. No upload, no watermark.',
    icon: '🖼️',
    keywords: ['jpg to pdf', 'image to pdf', 'png to pdf', 'heic to pdf', 'photo to pdf', 'convert jpg to pdf', 'combine images into pdf', 'jpg to pdf without uploading'],
    howToUse: [
      'Drop your images in, or click "Select Images"',
      'Use the arrows to put them in order; each image becomes one page',
      'Choose the page size, orientation and margin',
      'Click "Create PDF", then download it'
    ],
    useCase: 'Send photos of receipts, forms, homework or ID documents as a single PDF without handing them to a website.',
    featured: true,
    related: ['pdf/merge', 'image/heic-to-jpg', 'image/compressor'],
    agent: {
      inputs: [{ name: 'images', type: 'file', accept: 'image/*,.heic,.heif', selector: '#fileInput' }],
      outputs: [{ name: 'PDF document', formats: ['application/pdf'], selector: '#downloadContainer a[download]' }]
    }
  },
  'pdf/merge': {
    id: 'merge',
    category: 'pdf',
    seoTitle: 'Merge PDF Files Free, No Upload',
    name: 'Merge PDF',
    description: 'Combine PDF files into one document in your browser. Put them in any order and download the result. No upload, no watermark, no sign-up.',
    icon: '📄',
    keywords: ['merge pdf', 'combine pdf', 'join pdf files', 'merge pdf without uploading', 'pdf merger', 'combine pdf files offline', 'private pdf merger'],
    howToUse: [
      'Drop two or more PDFs in, or click "Select PDFs"',
      'Use the arrows to put the files in order',
      'Click "Merge PDFs"',
      'Download the merged PDF'
    ],
    useCase: 'Join contracts, bank statements, scans or applications that you would rather not upload to an unknown server.',
    featured: true,
    related: ['pdf/compress', 'pdf/sign', 'pdf/jpg-to-pdf'],
    agent: {
      inputs: [{ name: 'PDF files', type: 'file', accept: 'application/pdf', selector: '#fileInput' }],
      outputs: [{ name: 'merged PDF', formats: ['application/pdf'], selector: '#downloadContainer a[download]' }]
    }
  },
  'pdf/compress': {
    id: 'compress',
    category: 'pdf',
    seoTitle: 'Compress PDF to 200KB, 500KB or 1MB',
    name: 'Compress PDF',
    description: 'Make a PDF small enough to upload. Choose the limit, such as 200 KB, 500 KB or 1 MB, and download a PDF that fits. Runs in your browser with no upload.',
    icon: '🗜️',
    keywords: ['compress pdf', 'compress pdf to 200kb', 'compress pdf to 500kb', 'reduce pdf size', 'compress pdf to 1mb', 'pdf too large to upload', 'compress pdf without uploading'],
    howToUse: [
      'Drop your PDF in, or click "Select PDF"',
      'Choose the size limit the website gives you',
      'Click "Compress PDF"',
      'Check the result and download it'
    ],
    useCase: 'Get a scan, application or visa document under the limit when a website says the file is too large.',
    featured: true,
    related: ['pdf/merge', 'pdf/redact', 'image/compress-to-size'],
    agent: {
      inputs: [{ name: 'PDF file', type: 'file', accept: 'application/pdf', selector: '#fileInput' }],
      outputs: [{ name: 'compressed PDF', formats: ['application/pdf'], selector: '#downloadContainer a[download]' }]
    }
  },
  'pdf/sign': {
    id: 'sign',
    category: 'pdf',
    seoTitle: 'Sign PDF Online Free, No Upload',
    name: 'Sign PDF',
    description: 'Sign a PDF in your browser. Draw, type or photograph your signature, add the date or other text, place it anywhere and download. No account, no watermark, no upload.',
    icon: '✍️',
    keywords: ['sign pdf', 'sign pdf free', 'add signature to pdf', 'esign pdf without uploading', 'fill and sign pdf', 'signature on pdf', 'sign pdf on iphone'],
    howToUse: [
      'Drop your PDF in, or click "Select PDF"',
      'Draw your signature, type your name, or use a photo of your signature',
      'Click "Place signature", then drag it into position',
      'Add the date or other text if you need it',
      'Click "Save signed PDF" and download it'
    ],
    useCase: 'Sign a lease, contract, permission slip or form without printing it or handing it to a website.',
    featured: true,
    related: ['pdf/redact', 'pdf/merge', 'pdf/compress'],
    agent: {
      inputs: [{ name: 'PDF file', type: 'file', accept: 'application/pdf', selector: '#fileInput' }],
      outputs: [{ name: 'signed PDF', formats: ['application/pdf'], selector: '#downloadContainer a[download]' }]
    }
  },
  'pdf/redact': {
    id: 'redact',
    category: 'pdf',
    seoTitle: 'Redact PDF Free: Really Remove Text',
    name: 'Redact PDF',
    description: 'Black out names, account numbers and addresses in a PDF so they cannot be copied back out. Draw boxes or mark every match of a word. No upload.',
    icon: '⬛',
    keywords: ['redact pdf', 'redact pdf free', 'black out text in pdf', 'remove sensitive information from pdf', 'redact pdf online', 'hide text in pdf permanently', 'redact bank statement'],
    howToUse: [
      'Drop your PDF in, or click "Select PDF"',
      'Drag boxes over what should go, or type a word and click "Mark all"',
      'Check every page',
      'Click "Redact and save" and download the new PDF'
    ],
    useCase: 'Share a bank statement, contract or medical letter without the parts nobody else should see.',
    featured: true,
    related: ['pdf/sign', 'pdf/compress', 'pdf/merge'],
    agent: {
      inputs: [{ name: 'PDF file', type: 'file', accept: 'application/pdf', selector: '#fileInput' }],
      outputs: [{ name: 'redacted PDF', formats: ['application/pdf'], selector: '#downloadContainer a[download]' }]
    }
  },
  'text/editor': {
    id: 'editor',
    category: 'text',
    name: 'Text Editor',
    description: 'Free online text editor for writing and formatting text content. All processing happens locally in your browser.',
    icon: '📝',
    keywords: ['text editor', 'online editor', 'write text', 'edit text', 'plain text editor', 'notepad online'],
    howToUse: [
      'Type or paste your text in the editor',
      'Edit and format as needed',
      'Download your text when complete'
    ],
    useCase: 'Use for quickly writing and saving text content without needing to install an app.',
    related: ['text/json-formatter', 'text/yaml', 'text/remove-extra-spaces']
  },
  'text/yaml': {
    id: 'yaml',
    category: 'text',
    seoTitle: 'YAML Validator & YAML to JSON Converter',
    name: 'YAML Validator',
    description: 'Free online YAML validator and converter. Check YAML syntax and convert to JSON with visual tree display, all processed in your browser.',
    icon: '🔍',
    keywords: ['yaml validator', 'yaml to json', 'validate yaml', 'yaml converter', 'yaml syntax checker', 'yaml lint online'],
    howToUse: [
      'Paste your YAML content in the editor',
      'The tool automatically validates the syntax',
      'View the parsed data in the tree view',
      'Convert to JSON format with a click'
    ],
    useCase: 'Useful for developers working with YAML configuration files or data structures.',
    related: ['text/json-formatter', 'text/editor', 'text/remove-extra-spaces']
  },
  'text/remove-extra-spaces': {
    id: 'remove-extra-spaces',
    category: 'text',
    seoTitle: 'Remove Extra Spaces from Text Online',
    name: 'Remove Extra Spaces',
    description: 'Remove extra spaces from text, such as leading/trailing spaces and multiple spaces between words. All processing happens in your browser.',
    icon: '✂️',
    keywords: ['text tools', 'remove spaces', 'trim text', 'text cleanup', 'remove double spaces', 'whitespace remover'],
    howToUse: [
      'Paste your text into the input area',
      'Click the "Remove Extra Spaces" button',
      'The cleaned text will appear in the output area',
      'Copy the cleaned text to your clipboard'
    ],
    useCase: 'Clean up text by removing unnecessary spaces, making it ready for use in documents, code, or other applications.',
    related: ['text/editor', 'text/json-formatter', 'text/yaml']
  },
  'text/json-formatter': {
    id: 'json-formatter',
    category: 'text',
    seoTitle: 'JSON Formatter, Validator & Converter',
    name: 'JSON Formatter & Converter',
    description: 'Validate, format, minify, and convert JSON to XML, CSV, or YAML. All processing happens in your browser, no uploads required.',
    icon: '⚙️',
    keywords: ['json formatter', 'json validator', 'json beautifier', 'json minifier', 'json to xml', 'json to csv', 'json to yaml', 'text tools', 'developer tools'],
    howToUse: [
      'Paste your JSON data into the input area or click "Upload Data" to load from a file.',
      'Click "Validate" to check if the JSON is well-formed.',
      'Select tab spacing and click "Format / Beautify" for readable JSON.',
      'Click "Minify / Compact" to get a compact version.',
      'Choose a target format (XML, CSV, YAML) and click "Convert".',
      'Click "Download" to save the output.'
    ],
    useCase: 'Ideal for developers and data analysts to quickly inspect, clean up, or transform JSON data for various applications without server-side processing.',
    related: ['text/yaml', 'text/editor', 'text/remove-extra-spaces']
  },
  'text/base64': {
    id: 'base64',
    category: 'text',
    seoTitle: 'Base64 Encode & Decode Online',
    name: 'Base64 Encode & Decode',
    description: 'Encode text to Base64 or decode Base64 back to text with full Unicode support. All processing happens locally in your browser — no uploads.',
    icon: '🔐',
    keywords: ['base64 encode', 'base64 decode', 'base64 converter', 'base64 online', 'encode text to base64', 'decode base64 string', 'base64 unicode', 'developer tools'],
    howToUse: [
      'Paste or type your text (or Base64 string) into the input area',
      'Click "Encode to Base64" to convert text into Base64',
      'Click "Decode from Base64" to convert Base64 back into text',
      'Copy the result from the output area with the Copy button'
    ],
    useCase: 'Encode API tokens, data URIs, email attachments, or config values — and decode Base64 payloads during debugging — without pasting sensitive data into an online service.',
    related: ['text/url-encode', 'text/json-formatter', 'text/word-count']
  },
  'text/word-count': {
    id: 'word-count',
    category: 'text',
    seoTitle: 'Word Counter & Character Counter',
    name: 'Word & Character Counter',
    description: 'Count words, characters, sentences, paragraphs, and estimated reading time as you type. Live stats, all computed locally in your browser.',
    icon: '🔢',
    keywords: ['word counter', 'character counter', 'count words online', 'sentence counter', 'paragraph counter', 'reading time calculator', 'text statistics', 'word count tool'],
    howToUse: [
      'Type or paste your text into the input area',
      'Stats update live on every keystroke — no button needed',
      'Review characters, words, sentences, paragraphs, and reading time in the grid',
      'Edit your text until it hits the target length'
    ],
    useCase: 'Check essay, tweet, meta description, or article length against word and character limits without sending your draft to a server.',
    related: ['text/editor', 'text/remove-extra-spaces', 'text/base64']
  },
  'text/url-encode': {
    id: 'url-encode',
    category: 'text',
    seoTitle: 'URL Encoder & Decoder Online',
    name: 'URL Encode & Decode',
    description: 'Percent-encode text for safe use in URLs or decode encoded URLs back to readable text. All processing happens locally in your browser.',
    icon: '🔗',
    keywords: ['url encode', 'url decode', 'percent encoding', 'encodeURIComponent online', 'url encoder decoder', 'query string encoder', 'escape url characters', 'developer tools'],
    howToUse: [
      'Paste your text or URL-encoded string into the input area',
      'Click "Encode" to percent-encode it for safe use in URLs',
      'Click "Decode" to turn %-sequences back into readable text',
      'Copy the result from the output area'
    ],
    useCase: 'Build query strings, debug redirect URLs, or decode tracking links without pasting them into a third-party website.',
    related: ['text/base64', 'text/json-formatter', 'text/remove-extra-spaces']
  },
  'text/grammar-fix': {
    id: 'grammar-fix',
    category: 'text',
    name: 'AI Grammar Fixer',
    description: 'Fix grammar, spelling, and punctuation errors in your text using a small AI model that runs entirely in your browser. No uploads, no API keys.',
    icon: '✍️',
    keywords: ['grammar checker', 'fix grammar', 'spell check', 'grammar fixer', 'grammar correction', 'AI writing tool', 'free grammar check'],
    howToUse: [
      'Paste your text into the input box',
      'Click "Fix Grammar" — the AI model downloads once (~100MB) and runs locally',
      'Your corrected text appears below',
      'Copy and use the result'
    ],
    useCase: 'Quickly clean up grammar and spelling in emails, documents, or messages without sending your text to any external service.',
    related: ['text/tone', 'text/summarize']
  },
  'text/summarize': {
    id: 'summarize',
    category: 'text',
    seoTitle: 'AI Text Summarizer, Runs in Your Browser',
    name: 'AI Text Summarizer',
    description: 'Summarize articles, documents, or any long text using an AI model that runs entirely in your browser. Choose short, medium, or detailed output.',
    icon: '📝',
    keywords: ['text summarizer', 'summarize text', 'AI summarizer', 'article summary', 'document summary', 'free summarizer', 'browser summarizer'],
    howToUse: [
      'Paste your text into the input box',
      'Choose a summary length: Short, Medium, or Detailed',
      'Click "Summarize" — model downloads once (~250MB) and runs locally',
      'Copy the summary'
    ],
    useCase: 'Get the key points from long articles, meeting notes, or documents without pasting your content into a cloud service.',
    related: ['text/grammar-fix', 'text/tone']
  },
  'text/tone': {
    id: 'tone',
    category: 'text',
    name: 'AI Tone Rewriter',
    description: 'Rewrite your text in a different tone — formal, casual, professional, or friendly — using an AI model that runs entirely in your browser.',
    icon: '🎭',
    keywords: ['tone rewriter', 'rewrite text', 'change tone', 'formal writing', 'casual writing', 'AI rewriter', 'writing style changer'],
    howToUse: [
      'Paste your text into the input box',
      'Select a tone: Formal, Casual, Professional, or Friendly',
      'Click "Rewrite" — model downloads once (~250MB) and runs locally',
      'Copy the rewritten text'
    ],
    useCase: 'Adapt emails or messages for different audiences without exposing your content to cloud services.',
    related: ['text/grammar-fix', 'text/summarize']
  },
  'time/timer': {
    id: 'timer',
    category: 'time',
    name: 'Timer',
    seoTitle: 'Workout & Plank Timer Online Free',
    description: 'Free workout and plank countdown timer that runs in your browser. Get-ready countdown, sets and rest, beeps for the last three seconds, and a screen that stays on.',
    icon: '⏱️',
    keywords: ['workout timer', 'plank timer', 'countdown timer', 'interval timer', 'timer with get ready countdown', 'timer', 'ios home screen timer'],
    howToUse: [
      'Spin the wheel or tap a quick duration from 30 seconds to 5 minutes',
      'Choose how long you need to get into position, and add sets and rest if you want them',
      'Tap Start. It counts you in, then beeps for the last three seconds of each set',
      'On iPhone, use Share then Add to Home Screen to open it like an app'
    ],
    useCase: 'Time planks, stretches, circuits, cooking, or focus sessions without installing an app.',
    featured: true,
    related: ['time/meeting-planner', 'time/business-days', 'time/date-difference']
  },
  'time/meeting-planner': {
    id: 'meeting-planner',
    category: 'time',
    name: 'Meeting Time Finder',
    description: 'Find overlapping working hours across time zones for distributed teams. Uses browser Intl time zone data for DST-aware results.',
    icon: '🌐',
    keywords: ['meeting time finder', 'time zone meeting planner', 'remote team scheduler', 'overlap hours', 'distributed teams'],
    howToUse: [
      'Pick the meeting date, duration, and normal working hours',
      'Choose up to three participant time zones',
      'Click Find Meeting Times to see overlap-friendly options',
      'Use the local times shown for each participant when creating the calendar invite'
    ],
    useCase: 'Useful for PMs, founders, and remote teams coordinating standups, reviews, interviews, and client calls across regions.',
    related: ['time/timezone-converter', 'time/timer', 'time/business-days']
  },
  'time/timezone-converter': {
    id: 'timezone-converter',
    category: 'time',
    name: 'Time Zone Converter',
    description: 'Convert one date and time into several common team time zones with DST-aware browser-local calculations.',
    icon: '🕘',
    keywords: ['time zone converter', 'timezone converter', 'world time converter', 'DST aware time conversion', 'UTC converter', 'compare time zones'],
    howToUse: [
      'Enter the source date and time',
      'Choose the source time zone',
      'Select the time zones you want to compare',
      'Click Convert Time to see every local time side by side'
    ],
    useCase: 'Quickly check release windows, demo times, interview slots, and cross-region handoffs before sending an invite.',
    related: ['time/meeting-planner', 'time/business-days', 'time/date-difference']
  },
  'time/business-days': {
    id: 'business-days',
    category: 'time',
    name: 'Business Days Calculator',
    description: 'Add or subtract business days from a start date while skipping weekends for deadline planning. Runs entirely in your browser — no data sent anywhere.',
    icon: '📅',
    keywords: ['business days calculator', 'deadline calculator', 'working days', 'project date calculator', 'add business days', 'skip weekends calculator'],
    howToUse: [
      'Choose a start date',
      'Enter the number of business days',
      'Choose whether to add or subtract',
      'Click Calculate Date to get the resulting deadline'
    ],
    useCase: 'Estimate sprint deadlines, review windows, launch lead times, procurement dates, and contract response periods.',
    related: ['time/date-difference', 'time/meeting-planner', 'time/timezone-converter']
  },
  'time/date-difference': {
    id: 'date-difference',
    category: 'time',
    name: 'Date Duration Calculator',
    description: 'Calculate days, weeks, and weekdays between two dates for planning timelines and project phases. All calculations happen locally in your browser.',
    icon: '📆',
    keywords: ['date duration calculator', 'date difference', 'days between dates', 'timeline calculator', 'weekday count'],
    howToUse: [
      'Choose start and end dates',
      'Optionally include the end date',
      'Click Calculate Duration',
      'Review total days, weeks and days, and weekday count'
    ],
    useCase: 'Quickly size project phases, campaign windows, hiring timelines, trial periods, and delivery estimates.',
    related: ['time/business-days', 'time/meeting-planner', 'time/timezone-converter']
  },
  'ml/face_detect': {
    id: 'face_detect',
    category: 'ml',
    seoTitle: 'Face Detection Online, No Upload',
    name: 'Face Detection',
    description: 'Detect faces in images using a MediaPipe model, all in your browser. No uploads, no server-side processing.',
    icon: '🧑‍💻',
    keywords: ['face detection', 'mediapipe', 'ml', 'ai', 'local ml'],
    howToUse: [
      'Upload an image with faces.',
      'The tool will highlight detected faces on the image.',
      'No data leaves your browser.'
    ],
    useCase: 'Quickly detect faces in images for privacy, fun, or research.',
    related: ['image/passport-photo', 'ml/image2text', 'image/crop']
  },
  'ml/image2text': {
    id: 'image2text',
    category: 'ml',
    seoTitle: 'Image to Text (OCR) Online, No Upload',
    name: 'Image to Text (OCR)',
    description: 'Convert images to text with 100% privacy. This offline OCR tool runs in your browser using Tesseract.js — no uploads, fast and secure image-to-text.',
    icon: '📷',
    keywords: ['ocr', 'image to text', 'text recognition', 'optical character recognition', 'tesseract', 'ml', 'ai', 'local ml'],
    howToUse: [
      'Upload an image containing text',
      'Select the language of the text in the image',
      'Click "Extract Text" to start OCR processing',
      'View the extracted text with confidence score',
      'Copy or download the text as needed'
    ],
    useCase: 'Extract text from screenshots, scanned documents, photos of signs, receipts, or any image containing text. Perfect for digitizing printed content while maintaining complete privacy.',
    related: ['ml/transcribe', 'ml/face_detect', 'image/crop']
  },
  'ml/transcribe': {
    id: 'transcribe',
    category: 'ml',
    seoTitle: 'Transcribe Audio to Text Free, No Upload',
    name: 'Audio/Video Transcription',
    description: 'Convert speech to text with 100% privacy using Whisper. This offline transcription tool runs in your browser, with audio and video support.',
    icon: '🎤',
    keywords: ['transcription', 'speech to text', 'whisper', 'audio transcription', 'video transcription', 'asr', 'ml', 'ai', 'local ml'],
    howToUse: [
      'Upload an audio or video file',
      'Choose a Whisper model (Tiny English is the default) and tick "Return timestamps" if you need them',
      'Click "Transcribe Audio/Video" to start processing',
      'Read the transcript on the page',
      'Copy the text or download it as a TXT file'
    ],
    useCase: 'Transcribe podcasts, meetings, interviews, lectures, or any audio/video content. Perfect for creating captions, notes, or text records while maintaining complete privacy.',
    related: ['ml/image2text', 'video/trim', 'video/audio']
  },
  'text/latex-pdf': {
    id: 'latex-pdf',
    category: 'text',
    seoTitle: 'LaTeX to PDF Online, No Upload',
    name: 'LaTeX to PDF',
    description: 'Compile LaTeX documents to PDF directly in your browser using WebAssembly. No uploads, no server — your document stays on your device. Supports math, figures, and standard LaTeX packages.',
    icon: '📄',
    keywords: ['latex to pdf', 'latex compiler', 'latex online', 'overleaf alternative', 'browser latex', 'pdf from latex', 'tex to pdf', 'free latex compiler'],
    howToUse: [
      'Paste your LaTeX source into the editor, or use the built-in template',
      'Click "Compile to PDF" — the LaTeX engine is downloaded on first use (~15MB)',
      'Preview the PDF inline and download it',
      'Edit and recompile as often as you like'
    ],
    useCase: 'Compile LaTeX documents privately without uploading to Overleaf or any cloud service. Ideal for academic papers, math documents, and technical reports.',
    related: ['text/grammar-fix', 'text/summarize']
  },
  'ml/text-to-speech': {
    id: 'text-to-speech',
    category: 'ml',
    seoTitle: 'Free Text to Speech, Runs in Your Browser',
    name: 'Text to Speech',
    description: 'Convert text to natural-sounding speech and download it as a WAV file. Powered by Kokoro, a small AI voice model that runs entirely in your browser — your text is never uploaded.',
    icon: '🔊',
    keywords: [
      'text to speech',
      'free text to speech',
      'text to speech online no signup',
      'ai voice generator',
      'text to speech download mp3 wav',
      'offline text to speech',
      'private text to speech',
      'kokoro tts'
    ],
    howToUse: [
      'Type or paste the text you want spoken',
      'Pick a voice — American or British English, Spanish, Japanese, or Mandarin',
      'Adjust the speed slider if you want faster or slower speech',
      'Click "Speak" to download the voice model (first run only) and generate audio',
      'Play the result inline, or click "Download WAV" to save it'
    ],
    useCase: 'Narrate scripts, generate voiceovers, proofread your writing by ear, or make text accessible — without sending your words to a cloud service or paying per character.',
    related: ['ml/transcribe', 'text/summarize', 'ml/image2text']
  },
};

/**
 * Get full tool metadata by path
 * @param {string} path - Tool path (category/id)
 * @returns {Object} Tool metadata
 */
export function getToolMetadata(path) {
  return tools[path] || null;
}

/**
 * Get category metadata
 * @param {string} categoryId - Category ID
 * @returns {Object} Category metadata
 */
export function getCategoryMetadata(categoryId) {
  return categories[categoryId] || null;
}

/**
 * Generate HTML metadata tags for a tool or category
 * @param {string} path - Path (category or category/tool)
 * @returns {string} HTML metadata tags
 */
export function generateMetaTags(path) {
  const metadataPath = resolveMetadataPath(path);
  const parts = metadataPath.split('/').filter(p => p);
  const canonicalPathValue = getCanonicalPath(path);
  // Root canonicalises to "/"; every other route to its bare extensionless path.
  const canonicalPath = canonicalPathValue === '/' || canonicalPathValue === '/home' ? '/' : canonicalPathValue;
  
  // Default metadata for home page
  let title = `${siteInfo.seoTitle} | ${siteInfo.name}`;
  let description = siteInfo.description;
  let keywords = siteInfo.keywords;
  
  if (parts.length > 0) {
    const categoryId = parts[0];
    const category = getCategoryMetadata(categoryId);
    
    if (category) {
      if (parts.length === 1) {
        // Category page
        title = `${category.seoTitle || category.name} | ${siteInfo.name}`;
        description = category.description;
        keywords = category.keywords;
      } else if (parts.length === 2) {
        // Tool page
        const toolId = parts[1];
        const toolPath = `${categoryId}/${toolId}`;
        const tool = getToolMetadata(toolPath);
        
        if (tool) {
          // Google truncates titles past ~60 characters, which cuts the brand off and
          // hides the end of longer tool names. Try the most keyword-rich form first
          // and fall back until one fits, so short names keep "Free Online <X> Tool"
          // and long ones stay legible instead of being clipped mid-phrase.
          const categoryShortName = (category?.name || categoryId).replace(/ Tools$/i, '');
          //
          // `seoTitle` wins when set: it is phrased the way people search ("trim video
          // online") rather than as a product name ("Video Trimmer").
          const titleCandidates = [
            ...(tool.seoTitle ? [`${tool.seoTitle} | ${siteInfo.name}`] : []),
            `${tool.name} — Free Online ${categoryShortName} Tool | ${siteInfo.name}`,
            `${tool.name} — Free Online Tool | ${siteInfo.name}`,
            `${tool.name} — Free | ${siteInfo.name}`,
            `${tool.name} | ${siteInfo.name}`
          ];
          title = titleCandidates.find(candidate => candidate.length <= 60) || titleCandidates[titleCandidates.length - 1];
          const combined = tool.useCase ? `${tool.description} ${tool.useCase}` : tool.description;
          description = combined.length <= 155 ? combined : (tool.description.length <= 155 ? tool.description : `${tool.description.substring(0, 152)}...`);
          keywords = tool.keywords;
        }
      }
    }
  }
  
  return `
    <title>${title}</title>
    <meta name="description" content="${description}">
    <meta name="keywords" content="${keywords.join(', ')}">
    <link rel="canonical" href="${baseUrl}${canonicalPath}">
    <meta property="og:site_name" content="${siteInfo.name}">
    <meta property="og:title" content="${title}">
    <meta property="og:description" content="${description}">
    <meta property="og:type" content="website">
    <meta property="og:url" content="${baseUrl}${canonicalPath}">
    <meta property="og:image" content="${baseUrl}/og/safewebtool.png">
    <meta property="og:image:type" content="image/png">
    <meta property="og:image:width" content="1200">
    <meta property="og:image:height" content="630">
    <meta property="og:image:alt" content="${siteInfo.name} — free, safe browser tools">
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:title" content="${title}">
    <meta name="twitter:description" content="${description}">
    <meta name="twitter:image" content="${baseUrl}/og/safewebtool.png">
    <meta name="twitter:image:alt" content="${siteInfo.name} — free, safe browser tools">
  `;
}

/**
 * Generate JSON-LD for a category or tool page: a BreadcrumbList plus, for
 * tools, a SoftwareApplication. Accepts any path (category, tool, or alias).
 * @param {string} path - e.g. "video", "video/reencode", "/image/passport"
 * @returns {string} One or more <script type="application/ld+json"> blocks
 */
export function generateStructuredData(path) {
  const normalizedPath = normalizeRoutePath(path);
  if (normalizedPath === '/' || normalizedPath === '/home') {
    const faq = {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      "mainEntity": [
        {
          "@type": "Question",
          "name": "Are these tools free?",
          "acceptedAnswer": { "@type": "Answer", "text": "Yes, all tools on SafeWebTool are completely free to use. No subscription, no credits, no paywalls — ever." }
        },
        {
          "@type": "Question",
          "name": "Do you upload my files to a server?",
          "acceptedAnswer": { "@type": "Answer", "text": "No. All processing happens entirely in your browser using WebAssembly and JavaScript. Your files never leave your device." }
        },
        {
          "@type": "Question",
          "name": "Do I need to create an account?",
          "acceptedAnswer": { "@type": "Answer", "text": "No account required. Open any tool and start using it immediately — no sign-up, no email, no login." }
        },
        {
          "@type": "Question",
          "name": "Is SafeWebTool open source?",
          "acceptedAnswer": { "@type": "Answer", "text": "Yes. SafeWebTool is open source and available on GitHub. You can inspect the code to verify that no data is sent to any server." }
        },
        {
          "@type": "Question",
          "name": "Which browsers are supported?",
          "acceptedAnswer": { "@type": "Answer", "text": "SafeWebTool works on all modern browsers including Chrome, Firefox, Safari, and Edge. Some tools require SharedArrayBuffer support — Chrome or Firefox is recommended for video and ML tools." }
        }
      ]
    };
    return `\n    <script type="application/ld+json">\n      ${JSON.stringify(faq, null, 2)}\n    </script>`;
  }

  const parts = resolveMetadataPath(path).split('/').filter(Boolean);
  const category = parts.length > 0 ? getCategoryMetadata(parts[0]) : null;
  if (!category) return '';

  const crumbs = [
    { "@type": "ListItem", "position": 1, "name": siteInfo.name, "item": `${baseUrl}/` },
    { "@type": "ListItem", "position": 2, "name": category.name, "item": `${baseUrl}/${parts[0]}` }
  ];

  const blocks = [];
  const tool = parts.length === 2 ? getToolMetadata(`${parts[0]}/${parts[1]}`) : null;
  if (parts.length === 2 && !tool) return '';

  if (tool) {
    const url = getCanonicalUrlForToolPath(`${parts[0]}/${parts[1]}`);
    crumbs.push({ "@type": "ListItem", "position": 3, "name": tool.name, "item": url });
    blocks.push({
      "@context": "https://schema.org",
      "@type": "SoftwareApplication",
      "name": `${tool.name} | ${siteInfo.name}`,
      "description": tool.description,
      "applicationCategory": "WebApplication",
      "operatingSystem": "Any",
      "offers": { "@type": "Offer", "price": "0", "priceCurrency": "USD" },
      "url": url
    });
    if (tool.faq && tool.faq.length > 0) {
      blocks.push({
        "@context": "https://schema.org",
        "@type": "FAQPage",
        "mainEntity": tool.faq.map(({ q, a }) => ({
          "@type": "Question",
          "name": q,
          "acceptedAnswer": { "@type": "Answer", "text": a }
        }))
      });
    }
  }

  blocks.unshift({ "@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": crumbs });

  return blocks.map(data => `
    <script type="application/ld+json">
      ${JSON.stringify(data, null, 2)}
    </script>`).join('');
}

/**
 * Generate welcome content for the landing page
 * @returns {string} HTML for the home page
 */
export function getWelcomeContent() {
  const formattedPhilosophy = siteInfo.philosophy
    .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
    .replace(/\[(.*?)\]\((.*?)\)/g, '<a href="$2" target="_blank" rel="noopener" class="text-blue-600 dark:text-blue-400 hover:underline">$1</a>');

  const content = `
    <div class="container mx-auto px-4 py-8">
      <!-- Main Welcome Card -->
      <div class="divide-y divide-gray-200 dark:divide-gray-600 overflow-hidden rounded-lg bg-white dark:bg-gray-800 shadow-sm mb-8 transition-colors">
        <div class="px-4 py-5 sm:px-6">
          <h1 class="text-4xl font-bold text-slate-800 dark:text-slate-100 mb-2 text-center">Welcome to ${siteInfo.name}</h1>
          <p class="text-lg text-slate-600 dark:text-slate-300 text-center">${siteInfo.tagline}</p>
        </div>
        <div class="px-4 py-5 sm:p-6">
          <div class="bg-gradient-to-r from-sky-100 to-blue-100 dark:from-blue-900/20 dark:to-sky-900/20 rounded-xl p-6 md:p-8 shadow-sm transition-colors">
            <h2 class="text-2xl font-semibold text-blue-700 dark:text-blue-300 mb-3">Our Philosophy</h2>
            <p class="text-base text-slate-700 dark:text-slate-300 leading-relaxed">${formattedPhilosophy}</p>
          </div>
        </div>
      </div>
      
      ${Object.entries(categories).map(([categoryId, config], index) => `
        <!-- ${config.name} Tools Card -->
        <div class="divide-y divide-gray-200 dark:divide-gray-600 overflow-hidden rounded-lg bg-white dark:bg-gray-800 shadow-sm mb-8 transition-colors" itemscope itemtype="https://schema.org/SoftwareApplication">
          <div class="category-toggle px-4 py-5 sm:px-6 flex items-center justify-between cursor-pointer select-none hover:bg-blue-50 dark:hover:bg-blue-900/10 transition-colors" data-category="${categoryId}">
            <div class="flex-1">
              <h2 class="text-3xl font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-3" itemprop="applicationCategory">
                <span class="text-4xl">${config.icon}</span>
                ${config.name}
              </h2>
              <p class="text-slate-600 dark:text-slate-400 mt-2" itemprop="description">${config.description}</p>
            </div>
            <svg class="ml-4 h-6 w-6 text-slate-400 dark:text-slate-500 flex-shrink-0 transition-transform duration-300 transform" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"></path>
            </svg>
          </div>
          <div class="category-content overflow-hidden transition-all duration-300 ease-in-out" data-category-content="${categoryId}">
            <div class="px-4 py-5 sm:p-6">
              <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                ${Object.entries(tools)
                  .filter(([path]) => path.startsWith(categoryId + '/'))
                  .map(([path, tool]) => {
                    return `
                      <a href="/${path}" class="bg-slate-50 dark:bg-gray-700 rounded-lg border border-slate-200 dark:border-gray-600 p-5 flex flex-col gap-2 hover:bg-white dark:hover:bg-gray-600 hover:shadow-md hover:border-slate-300 dark:hover:border-gray-500 transition-all duration-200">
                        <div class="text-3xl mb-1">${tool.icon}</div>
                        <h3 class="text-lg font-semibold text-slate-700 dark:text-slate-200" itemprop="name">${tool.name}</h3>
                        <p class="text-sm text-slate-500 dark:text-slate-400 flex-grow" itemprop="description">${tool.description}</p>
                      </a>
                    `;
                  }).join('')}
              </div>
            </div>
          </div>
        </div>
      `).join('')}
    </div>
  `;

  return content;
}

/**
 * Get the template for a specific tool
 * @param {string} category - The category (video, image, text)
 * @param {string} toolId - The tool ID
 * @returns {string} The HTML template or null if not found
 */
export function getToolTemplate(category, toolId) {
  return null;
}

/**
 * Generate a 404 Not Found template
 * @returns {string} HTML for a 404 page
 */
export function get404Template() {
  return `
    <div class="container mx-auto px-4 py-8">
      <div class="divide-y divide-gray-200 dark:divide-gray-600 overflow-hidden rounded-lg bg-white dark:bg-gray-800 shadow-sm transition-colors">
        <div class="px-4 py-5 sm:px-6">
          <h1 class="text-4xl font-bold text-slate-800 dark:text-slate-100 text-center">404 - Page Not Found</h1>
        </div>
        <div class="px-4 py-5 sm:p-6 text-center">
          <p class="text-lg text-slate-600 dark:text-slate-300 mb-6">Sorry, the page you requested does not exist.</p>
          <a href="/" class="px-6 py-2 bg-blue-600 dark:bg-blue-500 text-white rounded-md hover:bg-blue-700 dark:hover:bg-blue-600 transition-colors text-sm font-medium">Back to Home</a>
        </div>
      </div>
    </div>
  `;
}

/**
 * Generate an error template
 * @param {string} title - The error title
 * @param {string} message - The error message
 * @param {string} [details] - Additional error details
 * @returns {string} HTML for an error page
 */
export function getErrorTemplate(title, message, details = '') {
  return `
    <div class="container mx-auto px-4 py-8">
      <div class="divide-y divide-gray-200 dark:divide-gray-600 overflow-hidden rounded-lg bg-white dark:bg-gray-800 shadow-sm transition-colors">
        <div class="px-4 py-5 sm:px-6">
          <h1 class="text-4xl font-bold text-red-600 dark:text-red-400 text-center">Error: ${title}</h1>
        </div>
        <div class="px-4 py-5 sm:p-6 text-center">
          <p class="text-lg text-slate-600 dark:text-slate-300 mb-6">${message}</p>
          ${details ? `<pre class="bg-red-100 dark:bg-red-900/20 border border-red-400 dark:border-red-600 rounded-lg p-4 text-left text-sm text-red-700 dark:text-red-300 mb-6 overflow-auto">${details}</pre>` : ''}
          <a href="/" class="px-6 py-2 bg-blue-600 dark:bg-blue-500 text-white rounded-md hover:bg-blue-700 dark:hover:bg-blue-600 transition-colors text-sm font-medium">Back to Home</a>
        </div>
      </div>
    </div>
  `;
} 
