FROM python:3.13-slim

ENV PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PP_API_HOST=0.0.0.0 \
    PRODUCTION_PULSE_ROOT=/app

WORKDIR /app

COPY pyproject.toml ./
COPY src ./src
COPY configs ./configs

RUN pip install . && mkdir -p data/api outputs/logs

EXPOSE 8000

CMD ["sh", "-c", "PP_API_PORT=${PORT:-8000} exec python -m production_pulse.api"]
