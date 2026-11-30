#!/usr/bin/env node
/**
 * Compiles every approved message into one tribute video.
 *
 *   SITE_URL=https://birthday.bootwhistle.com ADMIN_PASSWORD=... npm run compile-video
 *
 * For each message (in the admin "Order"):
 *   - video  -> name card, then the clip (blurred-background fill for portrait phones, loudness-normalised)
 *   - audio  -> name + animated waveform over the clip
 *   - text   -> the message on a card, read time based on length
 * Everything is rendered to identical 1280x720/30fps H.264 + AAC segments and joined without re-encoding.
 *
 * Requires ffmpeg + ffprobe on PATH (Windows: `winget install Gyan.FFmpeg`).
 * Options: --out <file>   --font <ttf>   --keep (keep the work folder)
 */
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { config } from "dotenv";

config({ path: ".env.local" });
config();

const args = process.argv.slice(2);
const opt = (name) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};

const here = path.dirname(fileURLToPath(import.meta.url));
const SITE = (process.env.SITE_URL || "http://localhost:3000").replace(/\/$/, "");
const PASSWORD = process.env.ADMIN_PASSWORD;
const WORK = path.join(here, "work");
const OUT = path.resolve(opt("out") || path.join(here, "out", `tribute-${new Date().toISOString().slice(0, 10)}.mp4`));

const W = 1280, H = 720, FPS = 30;
const COLORS = { bg: "0x1e2a3a", text: "0xfbf7f0", gold: "0xd9a441", muted: "0xb7bfca" };
const ENCODE = [
  "-c:v", "libx264", "-preset", "medium", "-crf", "20", "-pix_fmt", "yuv420p", "-r", String(FPS),
  "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2",
];

const FONT_CANDIDATES = [
  opt("font"),
  process.env.FONT,
  "C:/Windows/Fonts/georgia.ttf",
  "/System/Library/Fonts/Supplemental/Georgia.ttf",
  "/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf",
  "/usr/share/fonts/dejavu/DejaVuSerif.ttf",
  "/usr/share/fonts/ttf-dejavu/DejaVuSerif.ttf",
].filter(Boolean);

function run(cmd, cmdArgs) {
  const res = spawnSync(cmd, cmdArgs, { cwd: WORK, encoding: "utf8" });
  if (res.error) throw new Error(`Could not run ${cmd}: ${res.error.message}. Is ffmpeg installed?`);
  if (res.status !== 0) throw new Error(`${cmd} failed:\n${res.stderr.split("\n").slice(-15).join("\n")}`);
  return res.stdout;
}

const ffmpeg = (a) => run("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", ...a]);
const hasAudio = (file) =>
  run("ffprobe", ["-v", "error", "-select_streams", "a", "-show_entries", "stream=index", "-of", "csv=p=0", file]).trim() !== "";

/** Word-wrap to lines of at most `width` characters. */
function wrap(text, width) {
  const lines = [];
  for (const para of text.split(/\r?\n/)) {
    let line = "";
    for (const word of para.split(/\s+/).filter(Boolean)) {
      if (line && (line + " " + word).length > width) {
        lines.push(line);
        line = word;
      } else line = line ? `${line} ${word}` : word;
    }
    lines.push(line);
  }
  return lines;
}

let textCount = 0;
/** drawtext filter reading from a file (avoids every ffmpeg escaping problem). */
function line(content, { size, color, y, extra }) {
  const file = `text-${++textCount}.txt`;
  writeFileSync(path.join(WORK, file), content);
  return `drawtext=fontfile=font.ttf:textfile=${file}:expansion=none:fontsize=${size}:fontcolor=${color}:x=(w-text_w)/2:y=${y}${extra}`;
}

/**
 * Centred text block. Each line is its own layer because drawtext left-aligns the
 * lines of a multi-line block. `y` moves the block's centre up/down from the frame's centre.
 */
function text(content, { size, color = COLORS.text, y = 0, extra = "" }) {
  const lines = content.split("\n");
  const lineHeight = Math.round(size * 1.35);
  const top = y - (lines.length * lineHeight) / 2;
  return lines
    .map((l, i) => line(l, { size, color, extra, y: `(h/2)+(${Math.round(top + i * lineHeight)})` }))
    .join(",");
}

const fades = (seconds) => `fade=t=in:st=0:d=0.4,fade=t=out:st=${(seconds - 0.4).toFixed(2)}:d=0.4`;

/** A solid card with text layers and silent audio. */
function card(out, seconds, layers) {
  ffmpeg([
    "-f", "lavfi", "-i", `color=c=${COLORS.bg}:s=${W}x${H}:r=${FPS}:d=${seconds}`,
    "-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo",
    "-vf", [...layers, fades(seconds), "setsar=1"].join(","),
    "-t", String(seconds), ...ENCODE, out,
  ]);
}

function nameCard(out, item) {
  const layers = [text(item.name, { size: 72, color: COLORS.gold, y: -30 })];
  if (item.relationship) layers.push(text(item.relationship, { size: 40, color: COLORS.muted, y: 55 }));
  card(out, 3, layers);
}

/** Long messages are split across several cards so the text stays readable. */
function messageCards(prefix, item) {
  const lines = wrap(item.body, 44);
  const pages = [];
  for (let i = 0; i < lines.length; i += 9) pages.push(lines.slice(i, i + 9));
  return pages.map((page, i) => {
    const words = page.join(" ").split(/\s+/).length;
    const seconds = Math.min(20, Math.max(6, 3 + words * 0.35));
    const out = `${prefix}-text-${i + 1}.mp4`;
    const signature = i === pages.length - 1 ? `- ${item.name}` : "";
    card(out, seconds, [
      text(page.join("\n"), { size: 44, y: -30 }),
      ...(signature ? [text(signature, { size: 36, color: COLORS.gold, y: 270 })] : []),
    ]);
    return out;
  });
}

function videoSegment(out, src, item) {
  const audio = hasAudio(src);
  const lowerThird = text(item.relationship ? `${item.name}  ·  ${item.relationship}` : item.name, {
    size: 34,
    y: 290,
    extra: ":box=1:boxcolor=0x1e2a3a@0.75:boxborderw=18:enable='lt(t,5)'",
  });
  ffmpeg([
    "-i", src,
    ...(audio ? [] : ["-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo"]),
    "-filter_complex",
    // Portrait phone videos: fill the frame with a blurred copy instead of black bars.
    `[0:v]split[a][b];` +
      `[a]scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},boxblur=25:2,eq=brightness=-0.12[bg];` +
      `[b]scale=${W}:${H}:force_original_aspect_ratio=decrease[fg];` +
      `[bg][fg]overlay=(W-w)/2:(H-h)/2,fps=${FPS},${lowerThird},setsar=1[v];` +
      `[${audio ? "0:a:0" : "1:a"}]loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000[aout]`,
    "-map", "[v]", "-map", "[aout]", "-shortest", ...ENCODE, out,
  ]);
}

function audioSegment(out, src, item) {
  const layers = [text(item.name, { size: 64, color: COLORS.gold, y: -160 })];
  if (item.relationship) layers.push(text(item.relationship, { size: 36, color: COLORS.muted, y: -95 }));
  ffmpeg([
    "-f", "lavfi", "-i", `color=c=${COLORS.bg}:s=${W}x${H}:r=${FPS}`,
    "-i", src,
    "-filter_complex",
    `[1:a]aformat=channel_layouts=stereo,asplit[a1][a2];` +
      `[a2]showwaves=s=1000x220:mode=cline:draw=full:scale=sqrt:colors=${COLORS.gold}:rate=${FPS},format=rgba[waves];` +
      `[0:v][waves]overlay=(W-w)/2:400:shortest=1,${layers.join(",")},setsar=1[v];` +
      `[a1]loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000[aout]`,
    "-map", "[v]", "-map", "[aout]", ...ENCODE, out,
  ]);
}

const EXT = { "video/mp4": "mp4", "video/webm": "webm", "video/quicktime": "mov", "audio/mp4": "m4a", "audio/mpeg": "mp3", "audio/webm": "webm", "audio/ogg": "ogg", "audio/wav": "wav" };

async function download(url, file) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Download failed (${res.status})`);
  await writeFile(path.join(WORK, file), Buffer.from(await res.arrayBuffer()));
}

async function main() {
  if (!PASSWORD) throw new Error("Set ADMIN_PASSWORD (in .env.local or the environment).");
  const font = FONT_CANDIDATES.find((f) => existsSync(f));
  if (!font) throw new Error("No font found. Pass --font path/to/font.ttf");

  console.log(`Fetching approved messages from ${SITE} …`);
  const res = await fetch(`${SITE}/api/admin/export`, { headers: { Authorization: `Bearer ${PASSWORD}` } });
  if (!res.ok) throw new Error(`Export failed: ${res.status} ${await res.text()}`);
  const manifest = await res.json();
  if (manifest.items.length === 0) throw new Error("No approved messages yet.");

  rmSync(WORK, { recursive: true, force: true });
  mkdirSync(WORK, { recursive: true });
  mkdirSync(path.dirname(OUT), { recursive: true });
  copyFileSync(font, path.join(WORK, "font.ttf"));

  const segments = [];
  const intro = "00-intro.mp4";
  card(intro, 5, [
    text(`Happy 80th Birthday,\n${manifest.honoreeName}!`, { size: 80, color: COLORS.gold, y: -40 }),
    text("Messages from the people who love you", { size: 36, color: COLORS.muted, y: 130 }),
  ]);
  segments.push(intro);

  const failed = [];
  for (const item of manifest.items) {
    const prefix = String(item.index).padStart(3, "0");
    console.log(`[${item.index}/${manifest.items.length}] ${item.name} (${item.mediaKind})`);
    try {
      if (item.mediaKind !== "none" && item.mediaUrl) {
        const src = `${prefix}-src.${EXT[item.mediaType] ?? "bin"}`;
        await download(item.mediaUrl, src);
        const seg = `${prefix}-clip.mp4`;
        if (item.mediaKind === "video") {
          const title = `${prefix}-name.mp4`;
          nameCard(title, item);
          videoSegment(seg, src, item);
          segments.push(title, seg);
        } else {
          audioSegment(seg, src, item);
          segments.push(seg);
        }
      }
      if (item.body) segments.push(...messageCards(prefix, item));
    } catch (err) {
      failed.push(item.name);
      console.warn(`  ! skipped: ${err.message.split("\n")[0]}`);
    }
  }

  const outro = "99-outro.mp4";
  card(outro, 5, [text("With love,\nfrom all of us", { size: 72, color: COLORS.gold})]);
  segments.push(outro);

  writeFileSync(path.join(WORK, "list.txt"), segments.map((s) => `file '${s}'`).join("\n"));
  ffmpeg(["-f", "concat", "-safe", "0", "-i", "list.txt", "-c", "copy", "-movflags", "+faststart", OUT]);

  if (!args.includes("--keep")) rmSync(WORK, { recursive: true, force: true });
  console.log(`\n✓ ${OUT}`);
  if (failed.length) console.log(`  Skipped ${failed.length}: ${failed.join(", ")} (check those files in the admin page)`);
}

main().catch((err) => {
  console.error(`\n✗ ${err.message}`);
  process.exit(1);
});
