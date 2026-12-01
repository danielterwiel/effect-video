# /// script
# requires-python = ">=3.12"
# dependencies = ["mlx-audio", "misaki[en]", "soundfile", "numpy"]
# ///
import json
import sys

import numpy as np
import soundfile as sf
from mlx_audio.tts.utils import load_model

request = json.load(open(sys.argv[1]))
model = load_model(request.get("model", "prince-canuma/Kokoro-82M"))
for line in request["lines"]:
    chunks = []
    rate = 24000
    for result in model.generate(text=line["text"], voice=request["voice"], speed=request.get("speed", 1.0), lang_code=request.get("lang", "a")):
        chunks.append(np.array(result.audio))
        rate = result.sample_rate
    sf.write(line["out"], np.concatenate(chunks), rate)
    print(line["out"], flush=True)
