"""Exercise the translation models, rather than only the language-list API."""
import json
import os
import re
import urllib.request


def translate(target, text, format="text"):
    request = urllib.request.Request(
        "http://127.0.0.1:5000/translate",
        data=json.dumps({"q": text, "source": "id", "target": target, "format": format}).encode(),
        headers={"Content-Type": "application/json"},
    )
    with urllib.request.urlopen(request, timeout=120) as response:
        value = json.load(response).get("translatedText")
    assert isinstance(value, str) and value.strip() and value != text, f"Empty/unchanged {target} translation"
    return value


for key in ("ORT_INTRA_OP_NUM_THREADS", "ORT_INTER_OP_NUM_THREADS", "ARGOS_INTRA_THREADS", "ARGOS_INTER_THREADS"):
    assert int(os.environ.get(key, "0")) > 0, f"{key} must be explicitly positive"

# Importing Requests with warnings promoted to errors catches incompatible
# chardet installations in the deployed image, without hiding the warning.
import warnings
with warnings.catch_warnings():
    warnings.simplefilter("error")
    import requests

with urllib.request.urlopen("http://127.0.0.1:5000/languages", timeout=10) as response:
    languages = json.load(response)
source = next((value for value in languages if value["code"] == "id"), {})
assert "en" in source.get("targets", []), "Indonesian to English model unavailable"
chinese = next((code for code in ("zh", "zh-Hans") if code in source.get("targets", [])), None)
assert chinese, "Indonesian to Chinese model unavailable"

translate("en", "Selamat pagi. Selamat datang.")
translated = translate(chinese, "<h2>Selamat pagi</h2><p>Selamat datang.</p>", "html")
assert re.search(r"[\u3400-\u9fff]", translated), "Chinese response has no Chinese text"
assert "<h2>" in translated and "<p>" in translated, "Article HTML was lost"
print("PASS ID-to-EN and ID-to-ZH model inference, article HTML and compatible Requests dependencies")
