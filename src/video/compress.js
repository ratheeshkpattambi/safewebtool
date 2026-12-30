/**
 * Compress Video to a Size — work out the bitrate that fits a limit, and re-encode.
 */
import { Tool } from '../common/base.js';
import { COMMON_ELEMENTS, dropZone, processButton, resultArea, setStatus } from '../common/tool-ui.js';
import { describeSize, readSizeTarget, setupSizeTarget, sizeTarget } from '../common/size-target.js';
import { cleanupFFmpeg, executeFFmpeg, getExtension, loadFFmpeg, readOutputFile, writeInputFile } from './ffmpeg-utils.js';

export const template = `
    <div class="tool-container">
      ${dropZone({ icon: '🎞️', title: 'Drop a video here', hint: 'MP4, MOV, WebM and more. Never uploaded.', accept: 'video/*', button: 'Select video' })}
      <p id="fileInfo" class="mt-3 text-sm text-slate-600 dark:text-slate-300"></p>
      <video id="input-video" controls playsinline class="mt-3 max-h-80 w-full rounded-lg bg-black" style="display: none;"></video>
      ${sizeTarget({
        label: 'Make it smaller than', unit: 'MB', selected: '20 MB',
        sizes: [['5 MB'], ['8 MB'], ['10 MB'], ['16 MB'], ['20 MB', 'Discord free'], ['25 MB', 'Gmail'], ['50 MB'], ['100 MB']]
      })}
      ${processButton('Compress video')}
      <video id="output-video" controls playsinline class="mt-4 max-h-80 w-full rounded-lg bg-black" style="display: none;"></video>
      ${resultArea()}
    </div>
`;

/** FFmpeg in a browser has 2 GB of memory for the input, the output and its own work. */
const MAX_INPUT_BYTES = 1_000_000_000;
/** Least video bitrate (kbit/s) at which each short side still looks right. */
const SHORT_SIDES = [[2600, 1080], [1100, 720], [550, 480], [280, 360], [0, 240]];
const MIN_VIDEO_KBPS = 60;

class CompressVideoTool extends Tool {
  constructor() {
    super({ id: 'compress', name: 'Compress Video to Size', category: 'video', needsProcessButton: true, hasOutput: true, template });
  }

  getElementsMap() {
    return { ...COMMON_ELEMENTS, fileInfo: 'fileInfo', inputVideo: 'input-video', outputVideo: 'output-video' };
  }

  async setup() {
    setupSizeTarget();
    this.initFileUpload({
      acceptTypes: 'video/*',
      hideDropZoneOnSelect: false,
      onFileSelected: (file) => {
        this.elements.fileInfo.textContent = `${file.name}: ${describeSize(file.size)}`;
        this.displayPreview(file, 'inputVideo');
        setStatus(this.elements.status);
      }
    });
    this.log('Ready. Select a video and the limit it has to fit under.', 'info');
  }

  async processFile(file) {
    const { status, outputVideo, downloadContainer } = this.elements;
    const target = readSizeTarget();
    if (!target.bytes) {
      setStatus(status, 'Enter a size in MB.', 'error');
      return;
    }
    if (file.size <= target.bytes) {
      setStatus(status, `This video is already ${describeSize(file.size)}, which is under ${target.text}. You can send it as it is.`);
      return;
    }
    if (file.size > MAX_INPUT_BYTES) {
      setStatus(status, 'This video is over 1 GB, which is more than a browser can hold. Trim it first.', 'error');
      return;
    }
    setStatus(status);
    outputVideo.style.display = 'none';
    downloadContainer.style.display = 'none';
    this.startProcessing();
    let ffmpeg;
    try {
      ffmpeg = await loadFFmpeg();
      const input = `input${getExtension(file.name)}`;
      await writeInputFile(ffmpeg, input, file);
      const info = await inspect(ffmpeg, input);
      this.log(`${info.seconds.toFixed(1)} seconds, ${info.hasAudio ? 'with' : 'no'} sound`, 'info');

      let budget = target.bytes;
      let blob;
      for (let attempt = 0; attempt < 3; attempt += 1) {
        const plan = planEncode(budget, info);
        if (!plan) throw new Error(`This video is too long to fit in ${target.text}. Trim it, or choose a larger size.`);
        this.log(`Encoding at ${plan.videoKbps} kbit/s, short side ${plan.shortSide} pixels`, 'info');
        await executeFFmpeg(ffmpeg, encodeArgs(input, plan));
        blob = new Blob([await readOutputFile(ffmpeg, 'output.mp4')], { type: 'video/mp4' });
        if (blob.size <= target.bytes) break;
        // The encoder overshot. Ask for less by as much as it missed.
        this.log(`Came out at ${describeSize(blob.size)}. Trying again a little lower.`, 'info');
        budget *= (target.bytes / blob.size) * 0.95;
      }
      if (blob.size > target.bytes) throw new Error(`This video could not be made to fit in ${target.text}. Trim it, or choose a larger size.`);

      this.displayOutputMedia(blob, 'outputVideo', `${file.name.replace(/\.[^.]+$/, '')}-compressed.mp4`);
      setStatus(status, `Done: ${describeSize(file.size)} is now ${describeSize(blob.size)}, under ${target.text}.`);
      this.endProcessing();
    } catch (error) {
      setStatus(status, error.message, 'error');
      this.log(`Error: ${error.message}`, 'error');
      this.endProcessing(false);
    } finally {
      if (ffmpeg) await cleanupFFmpeg(ffmpeg);
    }
  }
}

/**
 * Length and sound, from FFmpeg's own report. Copying to nowhere reads the file to the
 * end, which gives the length even for browser recordings that do not state it.
 */
async function inspect(ffmpeg, input) {
  const lines = [];
  const collect = ({ message }) => lines.push(message);
  ffmpeg.on('log', collect);
  try {
    await executeFFmpeg(ffmpeg, ['-i', input, '-map', '0:v:0', '-c', 'copy', '-f', 'null', '-']);
  } finally {
    ffmpeg.off('log', collect);
  }
  const text = lines.join('\n');
  const stated = text.match(/Duration: (\d+):(\d+):([\d.]+)/);
  const measured = [...text.matchAll(/time=(\d+):(\d+):([\d.]+)/g)].at(-1);
  const match = stated || measured;
  const seconds = match ? Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]) : 0;
  if (!(seconds > 0)) throw new Error('The length of this video could not be read.');
  return { seconds, hasAudio: /Stream #0.*Audio:/.test(text) };
}

/** Share the budget between picture and sound, and pick a frame size that suits it. */
export function planEncode(bytes, { seconds, hasAudio }) {
  const totalKbps = (bytes * 8 * 0.94) / 1000 / seconds; // 6% for the container and drift
  const audioKbps = hasAudio ? (totalKbps > 1000 ? 128 : totalKbps > 350 ? 64 : 32) : 0;
  const videoKbps = Math.floor(Math.min(8000, totalKbps - audioKbps));
  if (videoKbps < MIN_VIDEO_KBPS) return null;
  return { videoKbps, audioKbps, shortSide: SHORT_SIDES.find(([least]) => videoKbps >= least)[1] };
}

function encodeArgs(input, { videoKbps, audioKbps, shortSide }) {
  // Limits the shorter side, so portrait videos are treated like landscape ones. Never
  // enlarges, and keeps both sides even, which H.264 needs.
  const fit = `min(1,${shortSide}/min(iw,ih))`;
  return [
    '-i', input, '-map', '0:v:0', '-map', '0:a:0?',
    '-vf', `scale='trunc(iw*${fit}/2)*2':'trunc(ih*${fit}/2)*2'`, '-fpsmax', '30',
    '-c:v', 'libx264', '-preset', 'veryfast', '-pix_fmt', 'yuv420p',
    '-b:v', `${videoKbps}k`, '-maxrate', `${Math.round(videoKbps * 1.4)}k`, '-bufsize', `${videoKbps * 2}k`,
    ...(audioKbps ? ['-c:a', 'aac', '-b:a', `${audioKbps}k`, '-ac', audioKbps < 64 ? '1' : '2'] : ['-an']),
    '-map_metadata', '-1', '-movflags', '+faststart', '-y', 'output.mp4'
  ];
}

export function initTool() {
  return new CompressVideoTool().init();
}
