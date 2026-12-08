// Generates the adviser's videos with HeyGen audio-to-video: the recorded MP3s in
// frontend/public/app/voice/ are lip-synced onto one avatar and saved next to them as <id>.mp4,
// plus listening.mp4 (silent audio) that loops while the student answers.
//
//   npm run videos -- --list            show avatars you can use (copy an id into HEYGEN_AVATAR_ID)
//   npm run videos                      create the missing videos (takes a few minutes)
//   npm run videos -- --force           create all again
//   npm run videos -- --only q1,q2b     create only these
//
// Needs HEYGEN_API_KEY and HEYGEN_AVATAR_ID in .env. Uses HeyGen credits.
import { readFile, writeFile, access } from "node:fs/promises";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const VOICE = path.join(ROOT, "frontend/public/app/voice");
const API = process.env.HEYGEN_API_BASE || "https://api.heygen.com";
const KEY = process.env.HEYGEN_API_KEY;
const AVATAR = process.env.HEYGEN_AVATAR_ID;
const ENGINE = process.env.HEYGEN_ENGINE || ""; // empty = Avatar IV (default); HEYGEN_ENGINE=heygen-avatar-6 for Avatar 6
const BACKGROUND = process.env.HEYGEN_BACKGROUND || "#eef5fc"; // matches the call window
const CLIPS = ["q1", "q2", "q2b", "q3", "q3ack", "q4", "summary"];
const LOOP = "listening";
const args = process.argv.slice(2);
const flag = name => args.includes(name);
const option = name => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const exists = p => access(p).then(() => true, () => false);

function die(message) { console.error(message); process.exit(1); }

async function api(method, route, body) {
  const headers = { "x-api-key": KEY };
  if (body && !(body instanceof FormData)) { headers["Content-Type"] = "application/json"; body = JSON.stringify(body); }
  const res = await fetch(API + route, { method, headers, body, signal: AbortSignal.timeout(60000) });
  const text = await res.text();
  let json; try { json = JSON.parse(text); } catch { json = { raw: text.slice(0, 300) }; }
  if (!res.ok) throw Object.assign(new Error(`${method} ${route} → ${res.status}: ${JSON.stringify(json).slice(0, 400)}`), { status: res.status });
  return json;
}

// 16-bit mono PCM WAV of silence, for the listening loop.
function silentWav(seconds = 8, rate = 24000) {
  const data = seconds * rate * 2, b = Buffer.alloc(44 + data);
  b.write("RIFF", 0); b.writeUInt32LE(36 + data, 4); b.write("WAVE", 8); b.write("fmt ", 12);
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(rate, 24);
  b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(data, 40);
  return b;
}

async function listAvatars() {
  for (const ownership of ["private", "public"]) {
    const json = await api("GET", `/v3/avatars/looks?ownership=${ownership}&limit=50`);
    const looks = json.data || [];
    console.log(`\n${ownership === "private" ? "Your avatars" : "Stock avatars"} (${looks.length}${json.has_more ? ", more exist" : ""}):`);
    for (const l of looks) {
      const engines = (l.supported_api_engines || []).join(",");
      console.log(`  ${l.id}  ${l.name || ""}${l.gender ? " · " + l.gender : ""}  [${engines}]${l.preview_image_url ? "\n      preview: " + l.preview_image_url : ""}`);
    }
  }
  console.log("\nPut the chosen id in .env as HEYGEN_AVATAR_ID. Use a stock or fictional avatar, not a real person without their consent.");
}

async function upload(name, buffer, type) {
  const form = new FormData();
  form.set("file", new Blob([buffer], { type }), name);
  const json = await api("POST", "/v3/assets", form);
  const id = json.data?.asset_id;
  if (!id) throw new Error("Upload gave no asset_id: " + JSON.stringify(json).slice(0, 300));
  return id;
}

async function createVideo(clip, assetId) {
  const body = {
    type: "avatar", avatar_id: AVATAR, audio_asset_id: assetId, title: "StudentCover adviser · " + clip,
    aspect_ratio: "16:9", resolution: "720p", fit: "cover", background: { type: "color", value: BACKGROUND }
  };
  let json;
  try { json = await api("POST", "/v3/videos", ENGINE ? { ...body, engine: { type: ENGINE } } : body); }
  catch (err) {
    if (!ENGINE || err.status >= 500) throw err;
    console.log(`  ${clip}: ${ENGINE} not accepted for this avatar, retrying with the default engine`);
    json = await api("POST", "/v3/videos", body);
  }
  const id = json.data?.video_id || json.data?.id || json.video_id;
  if (!id) throw new Error("Create gave no video id: " + JSON.stringify(json).slice(0, 300));
  return id;
}

async function main() {
  if (!KEY) die("HEYGEN_API_KEY is missing. Add it to .env in the project root.");
  if (flag("--list")) return listAvatars();
  if (!AVATAR) die("HEYGEN_AVATAR_ID is missing. Run `npm run videos -- --list` and put an id in .env.");

  const only = option("--only")?.split(",").map(s => s.trim()).filter(Boolean);
  const wanted = [...CLIPS, LOOP].filter(c => !only || only.includes(c));
  const jobs = [];
  for (const clip of wanted) {
    const out = path.join(VOICE, clip + ".mp4");
    if (!flag("--force") && await exists(out)) { console.log(`  ${clip}: already there, skipped (use --force to redo)`); continue; }
    let audio, name, type;
    if (clip === LOOP) { audio = silentWav(); name = "listening.wav"; type = "audio/wav"; }
    else {
      const mp3 = path.join(VOICE, clip + ".mp3");
      if (!await exists(mp3)) { console.log(`  ${clip}: no ${clip}.mp3, skipped`); continue; }
      audio = await readFile(mp3); name = clip + ".mp3"; type = "audio/mpeg";
    }
    const assetId = await upload(name, audio, type);
    const videoId = await createVideo(clip, assetId);
    console.log(`  ${clip}: rendering (${videoId})`);
    jobs.push({ clip, videoId, out, done: false });
  }
  if (!jobs.length) return console.log("Nothing to do.");

  const deadline = Date.now() + 40 * 60 * 1000;
  while (jobs.some(j => !j.done) && Date.now() < deadline) {
    await sleep(10000);
    for (const j of jobs.filter(j => !j.done)) {
      const v = (await api("GET", "/v3/videos/" + encodeURIComponent(j.videoId))).data || {};
      if (v.status === "completed" && v.video_url) {
        const res = await fetch(v.video_url);
        if (!res.ok) throw new Error(`Download of ${j.clip} failed: ${res.status}`);
        await writeFile(j.out, Buffer.from(await res.arrayBuffer()));
        j.done = true; console.log(`  ${j.clip}: saved ${path.relative(ROOT, j.out)}`);
      } else if (v.status === "failed") {
        j.done = true; j.failed = true; console.log(`  ${j.clip}: FAILED ${JSON.stringify(v.error || v).slice(0, 300)}`);
      }
    }
  }
  const open = jobs.filter(j => !j.done), failed = jobs.filter(j => j.failed);
  if (open.length) console.log("Still rendering after 40 minutes: " + open.map(j => j.clip).join(", ") + ". Run the command again later.");
  if (failed.length || open.length) process.exitCode = 1;
  else console.log("All videos saved. Restart is not needed: reload case.html and press Shift+R.");
}

main().catch(err => die(err.message));
