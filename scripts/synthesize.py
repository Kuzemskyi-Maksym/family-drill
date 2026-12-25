"""Called by scripts/audio.ts. Reads jobs as JSON on stdin and prints the length of each recording in seconds."""
import json
import os
import re
import subprocess
import sys
import wave

from piper_tts import PiperVoice, SynthesisConfig

voices_dir = sys.argv[1]
jobs = json.load(sys.stdin)
voices = {m: PiperVoice.load(os.path.join(voices_dir, m + ".onnx")) for m in {j["voice"]["model"] for j in jobs}}


def sentences(text):
    return re.split(r"(?<=[.?!])\s+", text)


# Piper only warns about symbols missing from a model and then skips them. Check every job before recording any.
problems = []
for job in jobs:
    voice = voices[job["voice"]["model"]]
    symbols = {p for s in sentences(job["text"]) for part in voice.phonemize(s) for p in part}
    missing = symbols - set(voice.config.phoneme_id_map)
    if missing:
        problems.append(f'{job["voice"]["model"]} has no {sorted(missing)} for: {job["text"]}')
if problems:
    sys.exit("\n".join(problems))

lengths = []
for job in jobs:
    settings = job["voice"]
    voice = voices[settings["model"]]
    config = SynthesisConfig(
        speaker_id=settings["speakerId"],
        length_scale=settings["lengthScale"],
        noise_scale=settings["noiseScale"],
        noise_w_scale=settings["noiseW"],
    )
    rate = voice.config.sample_rate
    pause = b"\0\0" * int(rate * settings["sentenceSilence"])
    pcm = pause.join(
        b"".join(chunk.audio_int16_bytes for chunk in voice.synthesize(s, syn_config=config)) for s in sentences(job["text"])
    )
    wav = job["out"] + ".wav"
    with wave.open(wav, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(rate)
        w.writeframes(pcm)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", wav, "-map_metadata", "-1", "-b:a", "64k", job["out"]], check=True)
    lengths.append(round(len(pcm) / 2 / rate, 2))
print(json.dumps(lengths))
