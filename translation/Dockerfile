# Tested LibreTranslate 1.10.0 image; keep dependency rebuilds reproducible.
ARG TRANSLATION_BASE_IMAGE=libretranslate/libretranslate@sha256:21202863c71d6d0bd56c78a70e76503794e9c6faafd19f8e177ab520d5c21ec7
FROM ${TRANSLATION_BASE_IMAGE}

USER root
# ORT 1.32 supports thread counts through these environment variables, including
# MiniSBD sessions created without explicit SessionOptions thread counts.
# Requests 2.31 bundled by LibreTranslate requires chardet < 6.
RUN ./venv/bin/pip install --no-cache-dir onnxruntime==1.32.0 chardet==5.2.0

ENV ORT_INTRA_OP_NUM_THREADS=1 \
    ORT_INTER_OP_NUM_THREADS=1 \
    ARGOS_INTRA_THREADS=1 \
    ARGOS_INTER_THREADS=1 \
    LT_THREADS=1

COPY check-service.py ./scripts/check-raho-translation.py
USER libretranslate
RUN ./venv/bin/python -W error -c "import requests,onnxruntime; assert onnxruntime.__version__ == '1.32.0'"
