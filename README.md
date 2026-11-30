# Production Pulse

![Production Pulse overview](production-pulse-hero.svg)

Production Pulse is a multivariate process anomaly detection application for
Tennessee Eastman Process (TEP) sensor data. A FastAPI service scores sensor
samples with a calibrated autoencoder, while a React dashboard displays system
health, predictions, and evaluation views.

## The problem

A process can become abnormal through relationships between sensors even when
each individual reading remains within its usual range. Independent
single-sensor limits do not identify every such pattern.

## What it does

The project loads TEP data, separates runs for training and evaluation, scales
the 52 process measurements, and trains a dense autoencoder using normal
training data. Reconstruction error is compared with a threshold calibrated on
a separate normal-data split. Samples above that threshold are flagged for
review.

The API also exposes health and model status, input validation, prediction
history, and evaluation-report endpoints. The dashboard provides prediction,
CSV replay, history, sensor, and evaluation views.

## Features

- FastAPI backend with batch prediction, health checks, model status, and
  optional prediction-history storage.
- React, TypeScript, and Vite dashboard.
- Autoencoder and baseline detector implementations with configurable
  preprocessing and threshold calibration.
- Four notebooks for data exploration, synthetic anomaly validation, model
  training, and detector comparison.
- Python and frontend test suites.
- Optional Docker image for the API.

## Architecture

```text
TEP .RData files (provided separately)
        |
        v
Data validation -> run-level splits -> feature scaling
        |                               |
        |                               v
        |                      Autoencoder training
        |                               |
        |                      threshold calibration
        |                               |
        +-------------------------------+
                                        v
                          FastAPI prediction service
                                        |
                                        v
                           React / TypeScript dashboard
```

The model is trained and calibrated offline. The API loads the resulting model
artifact at startup; it does not train a model while serving requests.

## Technology

- Python 3.10+ (Python 3.13 is the verified environment)
- NumPy, pandas, TensorFlow/Keras, FastAPI, and Pydantic
- React 18, TypeScript, Vite, Tailwind CSS, and Vitest
- pytest for backend tests

## Project structure

```text
configs/                 Runtime configuration
frontend/                React dashboard and frontend tests
notebooks/               Data exploration, validation, training, and comparison
scripts/                 Data, demo, experiment, and verification utilities
src/production_pulse/    Data pipeline, detectors, evaluation, and API
tests/                   Python test suite
Dockerfile               API container image
pyproject.toml           Python package and dependency metadata
requirements-lock.txt    Verified environment package snapshot
```

Runtime data and generated artifacts are intentionally kept outside the
repository. The root `.gitignore` excludes `data/` and `outputs/`.

## Installation

The original TEP `.RData` files are not included. Obtain them from an authorized
distribution and place these files in `data/raw/`:

- `TEP_FaultFree_Training.RData`
- `TEP_FaultFree_Testing.RData`
- `TEP_Faulty_Training.RData`
- `TEP_Faulty_Testing.RData`

Create an environment and install the application with its development and
notebook tools.

**Windows PowerShell**

```powershell
py -3.13 -m venv .venv313
.\.venv313\Scripts\Activate.ps1
python -m pip install --upgrade pip
python -m pip install -e ".[dev,notebooks,analysis]"
```

**macOS / Linux**

```bash
python3.13 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
python -m pip install -e ".[dev,notebooks,analysis]"
```

The project declares Python 3.10 or later; verify TensorFlow wheel availability
for your operating system and Python version.

## Train the model

From the repository root, start JupyterLab and run notebooks `01` through `04`
in order. Notebook `03` trains and saves the model under
`outputs/models/autoencoder_v1`; notebook `04` writes the evaluation report.
Generated files remain local and are excluded from Git.

```bash
python -m jupyter lab
```

## Run the backend

From the repository root:

```bash
python -m uvicorn production_pulse.api.main:app --app-dir src --host 127.0.0.1 --port 8000
```

The API starts even when no trained model is present so that health and status
endpoints remain available. Predictions are unavailable until a compatible,
calibrated model artifact exists at the configured model directory. The API
uses `configs/default.toml`; settings can be overridden with `PP_API_*`
environment variables. The optional model-reload endpoint is disabled unless
`PP_API_ADMIN_TOKEN` is configured.

## Run the dashboard

In another terminal:

```bash
cd frontend
npm ci
npm run dev
```

The default API URL is `http://127.0.0.1:8000`. To change it, copy
`frontend/.env.example` to `frontend/.env.local` and set
`VITE_API_BASE_URL`. Values prefixed with `VITE_` are embedded in the browser
bundle and must never contain secrets.

## Run tests

Backend:

```bash
python -m pytest
```

Frontend:

```bash
cd frontend
npm test
npm run typecheck
npm run build
```

Tests that require the external TEP data are skipped when the files are absent.

## Docker

Build and run the API image:

```bash
docker build -t production-pulse-api .
docker run --rm -p 8000:8000 production-pulse-api
```

The image contains application code, not TEP data or trained model files. The
API will start without a model, but prediction endpoints require a trained
artifact to be mounted at the configured model directory.
