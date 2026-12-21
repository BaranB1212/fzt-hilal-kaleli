"""Generate fixed studio-quality Turkish female neural MP3s (tr-TR-EmelNeural)
into public/audio/ + public/audio/manifest.json.

Covers:
1. All 15 InstallAppGuide steps (iPhone Safari, Android Chrome, Desktop Chrome)
2. All 7 WORKOUT_CORE_CUES + session completion message
3. All curated physiotherapy exercises from src/data/physioExercises.ts & physioVideoExercises.ts
   (both short "Sıradaki hareket" cue and full Set-1 how-to explanation)
"""

import asyncio
import hashlib
import json
import os
import re
from pathlib import Path

import edge_tts

VOICE = "tr-TR-EmelNeural"
RATE = "-4%"

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "public" / "audio"
OUT_DIR.mkdir(parents=True, exist_ok=True)


def clean_spoken_text(raw: str) -> str:
    s = re.sub(r"\([^)]*\)", "", raw)
    s = re.sub(r"^[\d•\-*.)\s]+", "", s)
    s = re.sub(r"[*_`#]", "", s)
    s = re.sub(r"\s+", " ", s).strip()
    return s


def truncate_at_sentence(text: str, max_len: int) -> str:
    if len(text) <= max_len:
        return text
    sliced = text[:max_len]
    last_period = max(sliced.rfind("."), sliced.rfind("!"), sliced.rfind("?"))
    if last_period >= max_len // 2:
        return sliced[: last_period + 1].strip()
    last_space = sliced.rfind(" ")
    return (sliced[:last_space] if last_space > 40 else sliced).strip() + "."


def build_next_cue(name: str) -> str:
    return f"Sıradaki hareket: {clean_spoken_text(name)}. Hazırlanın."


def build_intro_cue(name: str, instructions: list[str]) -> str:
    clean_name = clean_spoken_text(name) or name.strip()
    parts = [f"Sıradaki hareket: {clean_name}."]
    instr = [clean_spoken_text(x) for x in instructions]
    instr = [x for x in instr if len(x) >= 6][:2]
    for line in instr:
        parts.append(line if line.endswith((".", "!")) else f"{line}.")
    return truncate_at_sentence(" ".join(parts), 380)


def extract_guide_lines() -> list[tuple[str, str]]:
    src = (ROOT / "src" / "components" / "InstallAppGuide.tsx").read_text(encoding="utf-8")
    voices = re.findall(r"voice:\s*'([^']+)'", src)
    items: list[tuple[str, str]] = []
    for idx, text in enumerate(voices):
        items.append((f"guide_{idx:02d}.mp3", text.strip()))
    return items


def extract_core_cues() -> list[tuple[str, str]]:
    src = (ROOT / "src" / "lib" / "voiceCoach.ts").read_text(encoding="utf-8")
    m = re.search(r"export const WORKOUT_CORE_CUES = \{([\s\S]*?)\};", src)
    items: list[tuple[str, str]] = []
    if m:
        for key, val in re.findall(r"(\w+):\s*'([^']+)'", m.group(1)):
            items.append((f"cue_{key}.mp3", val.strip()))
    items.append(("cue_session_done.mp3", "Tebrikler! Tüm egzersiz seansını başarıyla tamamladınız."))
    return items


def extract_curated_exercises() -> list[dict]:
    found: dict[str, dict] = {}
    for rel in ["src/data/physioExercises.ts", "src/data/physioVideoExercises.ts"]:
        path = ROOT / rel
        if not path.exists():
            continue
        text = path.read_text(encoding="utf-8")
        # Split on object blocks containing id: 'physio_...' or id: 'vid_...'
        for block in re.split(r"\n\s*\{", text):
            m_id = re.search(r"id:\s*'([^']+)'", block)
            m_name = re.search(r"name:\s*'([^']+)'", block)
            if not m_id or not m_name:
                continue
            ex_id = m_id.group(1)
            ex_name = m_name.group(1)
            instr_block = re.search(r"instructions:\s*\[([\s\S]*?)\]", block)
            instr: list[str] = []
            if instr_block:
                instr = re.findall(r"'([^']+)'", instr_block.group(1))
            if ex_id not in found or len(instr) > len(found[ex_id]["instructions"]):
                found[ex_id] = {"id": ex_id, "name": ex_name, "instructions": instr}
    return list(found.values())


async def synth_one(sem: asyncio.Semaphore, filename: str, text: str) -> tuple[str, str, int]:
    out_path = OUT_DIR / filename
    if out_path.exists() and out_path.stat().st_size > 1500:
        return filename, text, out_path.stat().st_size
    async with sem:
        for attempt in range(3):
            try:
                comm = edge_tts.Communicate(text, VOICE, rate=RATE)
                await comm.save(str(out_path))
                if out_path.exists() and out_path.stat().st_size > 500:
                    return filename, text, out_path.stat().st_size
            except Exception as exc:
                if attempt == 2:
                    raise exc
                await asyncio.sleep(0.8 * (attempt + 1))
    return filename, text, 0


async def main():
    by_text: dict[str, str] = {}
    by_exercise_id: dict[str, dict[str, str]] = {}
    jobs: list[tuple[str, str]] = []

    for fname, text in extract_guide_lines():
        jobs.append((fname, text))
        by_text[text] = f"/audio/{fname}"

    for fname, text in extract_core_cues():
        jobs.append((fname, text))
        by_text[text] = f"/audio/{fname}"

    exercises = extract_curated_exercises()
    for ex in exercises:
        h = hashlib.md5(ex["id"].encode("utf-8")).hexdigest()[:10]
        next_text = build_next_cue(ex["name"])
        intro_text = build_intro_cue(ex["name"], ex["instructions"])
        next_fname = f"ex_{h}_next.mp3"
        intro_fname = f"ex_{h}_intro.mp3"
        jobs.append((next_fname, next_text))
        jobs.append((intro_fname, intro_text))
        by_text[next_text] = f"/audio/{next_fname}"
        by_text[intro_text] = f"/audio/{intro_fname}"
        by_exercise_id[ex["id"]] = {
            "next": f"/audio/{next_fname}",
            "intro": f"/audio/{intro_fname}",
        }

    sem = asyncio.Semaphore(4)
    print(f"Generating {len(jobs)} static MP3s ({len(exercises)} curated exercises) with {VOICE}...")
    results = await asyncio.gather(*(synth_one(sem, fn, txt) for fn, txt in jobs))

    total_bytes = sum(r[2] for r in results)
    ok_count = sum(1 for r in results if r[2] > 500)
    manifest = {
        "voice": VOICE,
        "rate": RATE,
        "count": ok_count,
        "byText": by_text,
        "byExerciseId": by_exercise_id,
    }
    (OUT_DIR / "manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    print(f"DONE: {ok_count}/{len(jobs)} files, total {total_bytes / (1024 * 1024):.2f} MB")


if __name__ == "__main__":
    asyncio.run(main())
