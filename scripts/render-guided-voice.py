# Renders the guided-mode adviser lines (frontend/public/app/voice/open/*.mp3) with Kokoro-82M (Apache-2.0).
# Setup: pip install kokoro-onnx soundfile; download kokoro-v1.0.onnx and voices-v1.0.bin from
# github.com/thewh1teagle/kokoro-onnx/releases (model-files-v1.0); run from the repo root: python3 scripts/render-guided-voice.py <model-dir>
import sys, json, subprocess, soundfile as sf
from kokoro_onnx import Kokoro
k = Kokoro(sys.argv[1] + "/kokoro-v1.0.onnx", sys.argv[1] + "/voices-v1.0.bin")
lines = json.load(open("scripts/guided-voice-lines.json"))
out = "frontend/public/app/voice/open/"
for i, t in lines.items():
    t = t.replace("’", "'").replace("StudentCover", "Student Cover")
    a, sr = k.create(t, voice="af_heart", speed=1.0, lang="en-us")
    sf.write(f"/tmp/{i}.wav", a, sr)
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", f"/tmp/{i}.wav", "-af", "loudnorm=I=-18:TP=-1.5", "-ac", "1", "-ar", "24000", "-b:a", "64k", out + i + ".mp3"], check=True)
    print(i, round(len(a)/sr, 1))
