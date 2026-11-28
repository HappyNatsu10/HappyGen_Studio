"""
Syncs en.json with missing t('key', 'fallback') calls across src/ and generates/updates
all 36 Tier-1 bundled offline locale files in src/locales/ while protecting interpolation
variables ({{var}}) and AI/brand terms.

Usage:
    python scripts/sync-locales.py
"""
import concurrent.futures
import json
import os
import re
import time
import urllib.parse
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC_DIR = os.path.join(ROOT, "src")
LOCALES_DIR = os.path.join(SRC_DIR, "locales")

TIER1_LANGS = [
    ("es", "es"), ("fr", "fr"), ("de", "de"), ("pt", "pt"), ("it", "it"),
    ("nl", "nl"), ("pl", "pl"), ("ru", "ru"), ("uk", "uk"), ("tr", "tr"),
    ("ar", "ar"), ("fa", "fa"), ("he", "iw"), ("hi", "hi"), ("bn", "bn"),
    ("ur", "ur"), ("id", "id"), ("ms", "ms"), ("vi", "vi"), ("th", "th"),
    ("tl", "tl"), ("ja", "ja"), ("ko", "ko"), ("zh", "zh-CN"), ("zh-TW", "zh-TW"),
    ("sv", "sv"), ("no", "no"), ("da", "da"), ("fi", "fi"), ("cs", "cs"),
    ("ro", "ro"), ("el", "el"), ("hu", "hu"), ("sw", "sw"), ("bg", "bg"),
]

# Terms that must never be mangled by machine translation
PROTECTED_PATTERN = re.compile(
    r"(\{\{[^}]+\}\}|HappyGen Studio|HappyGen|AUTOMATIC1111|Real-ESRGAN|Google Colab|CivitAI|ComfyUI|"
    r"SD-WebUI-Forge|ADetailer|GFPGAN|ESRGAN|Face ID|Touch ID|SDXL|LoRAs?|VRAM|CFG|API|URL|GPU|TPU|"
    r"Colab|Kaggle|Forge|Compel|Flux|Anima|Pony|Illustrious|CLIP|VLM|WD14|NSFW|PNG|JPG|WebP|PIN|4K|18\+)"
)


def flatten(d, prefix=""):
    out = {}
    for k, v in d.items():
        key = f"{prefix}.{k}" if prefix else k
        if isinstance(v, dict):
            out.update(flatten(v, key))
        elif isinstance(v, str):
            out[key] = v
    return out


def set_nested(d, dotted_key, value):
    parts = dotted_key.split(".")
    cur = d
    for p in parts[:-1]:
        if p not in cur or not isinstance(cur[p], dict):
            cur[p] = {}
        cur = cur[p]
    cur[parts[-1]] = value


def sync_en_json():
    en_path = os.path.join(LOCALES_DIR, "en.json")
    en = json.loads(open(en_path, encoding="utf-8").read())
    en_flat = flatten(en)

    # Scan src/ for t('key', 'fallback') calls
    pat = re.compile(r"""\bt\(\s*['"]([a-zA-Z0-9_.-]+)['"]\s*,\s*(['"`])((?:\\.|(?!\2).)*)\2""")
    added = 0
    for root, _, files in os.walk(SRC_DIR):
        for f in sorted(files):
            if not f.endswith((".js", ".jsx")):
                continue
            txt = open(os.path.join(root, f), encoding="utf-8", errors="ignore").read()
            for m in pat.finditer(txt):
                k = m.group(1)
                fb = m.group(3).replace("\\'", "'").replace('\\"', '"')
                if k not in en_flat and "${" not in fb:
                    set_nested(en, k, fb)
                    en_flat[k] = fb
                    added += 1

    # Add language picker UI keys
    picker_keys = {
        "languagePicker.searchPlaceholder": "Search any language (e.g. Deutsch, العربية, Yoruba)...",
        "languagePicker.title": "Select Language",
        "languagePicker.subtitle": "Search from 100+ world languages",
        "languagePicker.offlineReady": "Offline",
        "languagePicker.cached": "Cached",
        "languagePicker.download": "Download",
        "languagePicker.downloading": "Downloading language...",
        "languagePicker.noResults": "No matching languages found",
        "languagePicker.offlineError": "Connect to the internet once to download this language.",
        "languagePicker.popular": "Popular",
        "languagePicker.allLanguages": "All Languages",
        "promptEditor.weightGuide": "Weight Guide",
        "promptEditor.weightGuideTitle": "Prompt Weights",
    }
    for k, v in picker_keys.items():
        if k not in en_flat:
            set_nested(en, k, v)
            en_flat[k] = v
            added += 1

    with open(en_path, "w", encoding="utf-8") as f:
        json.dump(en, f, ensure_ascii=False, indent=2)
        f.write("\n")
    print(f"en.json synced: {len(en_flat)} total keys (+{added} added)")
    return en, en_flat


def protect_text(text):
    tokens = []
    def repl(m):
        idx = len(tokens)
        tokens.append(m.group(0))
        return f"__HG{idx}__"
    return PROTECTED_PATTERN.sub(repl, text), tokens


def restore_text(text, tokens):
    for idx, tok in enumerate(tokens):
        # Match minor spacing or case alterations Google Translate may apply to sentinels
        text = re.sub(rf"__\s*HG\s*{idx}\s*__", lambda _, t=tok: t, text, flags=re.I)
    return text


def translate_batch(strings, target_lang, retries=3):
    """Translate a list of strings using Google Translate single-batch endpoint."""
    protected = []
    token_lists = []
    for s in strings:
        p, toks = protect_text(s)
        protected.append(p.replace("\n", " "))
        token_lists.append(toks)

    sep = "\n|||HGSEP|||\n"
    payload = sep.join(protected)
    url = (
        "https://translate.googleapis.com/translate_a/single"
        f"?client=gtx&sl=en&tl={urllib.parse.quote(target_lang)}&dt=t&q={urllib.parse.quote(payload)}"
    )

    for attempt in range(retries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
            with urllib.request.urlopen(req, timeout=15) as resp:
                data = json.loads(resp.read().decode("utf-8"))
            joined = "".join(seg[0] for seg in data[0] if seg and seg[0])
            parts = re.split(r"\s*\|\|\|\s*HGSEP\s*\|\|\|\s*", joined, flags=re.I)
            if len(parts) == len(strings):
                return [restore_text(parts[i].strip(), token_lists[i]) for i in range(len(strings))]
            # Separator count mismatch: fall back to smaller half-batches
            if len(strings) > 1:
                mid = len(strings) // 2
                return translate_batch(strings[:mid], target_lang) + translate_batch(strings[mid:], target_lang)
            return [restore_text(joined.strip(), token_lists[0])]
        except Exception as e:
            if attempt == retries - 1:
                if len(strings) > 1:
                    mid = len(strings) // 2
                    return translate_batch(strings[:mid], target_lang) + translate_batch(strings[mid:], target_lang)
                return list(strings)
            time.sleep(0.8 * (attempt + 1))


def sync_language(file_code, google_code, en_flat):
    out_path = os.path.join(LOCALES_DIR, f"{file_code}.json")
    existing = {}
    existing_flat = {}
    if os.path.exists(out_path):
        try:
            existing = json.loads(open(out_path, encoding="utf-8").read())
            existing_flat = flatten(existing)
        except Exception:
            existing = {}
            existing_flat = {}

    missing_keys = [k for k in en_flat.keys() if k not in existing_flat or not str(existing_flat[k]).strip()]
    if not missing_keys:
        return file_code, 0, len(existing_flat)

    # Chunk by total character budget (~1600 chars per request so GET URL stays well under limits)
    batches = []
    cur_keys, cur_vals, cur_len = [], [], 0
    for k in missing_keys:
        val = en_flat[k]
        if cur_keys and (cur_len + len(val) > 1500 or len(cur_keys) >= 20):
            batches.append((cur_keys, cur_vals))
            cur_keys, cur_vals, cur_len = [], [], 0
        cur_keys.append(k)
        cur_vals.append(val)
        cur_len += len(val) + 15
    if cur_keys:
        batches.append((cur_keys, cur_vals))

    for b_keys, b_vals in batches:
        translated = translate_batch(b_vals, google_code)
        for k, tr in zip(b_keys, translated):
            set_nested(existing, k, tr)

    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(existing, f, ensure_ascii=False, indent=2)
        f.write("\n")

    return file_code, len(missing_keys), len(flatten(existing))


def main():
    _, en_flat = sync_en_json()
    print(f"Syncing {len(TIER1_LANGS)} Tier-1 bundled languages in parallel...")
    with concurrent.futures.ThreadPoolExecutor(max_workers=6) as ex:
        futs = {ex.submit(sync_language, fc, gc, en_flat): fc for fc, gc in TIER1_LANGS}
        for fut in concurrent.futures.as_completed(futs):
            fc = futs[fut]
            try:
                code, added, total = fut.result()
                print(f"  [OK] {code}.json: +{added} translated (total {total} keys)")
            except Exception as e:
                print(f"  [ERR] {fc}: {e}")


if __name__ == "__main__":
    main()
