"""Guards for the current project folder layout. No real data or TensorFlow is needed."""
import json
import re
from pathlib import Path

import pytest

from production_pulse.config import default_config

ROOT = Path(__file__).resolve().parents[1]
OLD_FOLDER = re.compile(r"(?<![\w./\\-])(artifacts|reports|logs)[/\\]")


def _notebook_sources(name: str) -> str:
    nb = json.loads((ROOT / "notebooks" / name).read_text(encoding="utf-8"))
    return "\n".join("".join(c["source"]) for c in nb["cells"])


def test_notebook03_never_writes_the_default_api_report():
    """Regression: notebook 03 must name its own report file. Its report used to go to api.metrics_report,
    which since 2026-10-27 is the notebook 04 equal-FPR report, so a re-run would have overwritten it."""
    src = _notebook_sources("03_autoencoder_training.ipynb")
    assert 'target="outputs/metrics/evaluation_metrics.json"' in src
    assert default_config().api.metrics_report != "outputs/metrics/evaluation_metrics.json"


@pytest.mark.parametrize("folder", ["src", "scripts", "tests", "notebooks", "configs"])
def test_active_code_uses_the_current_layout(folder):
    """No active code or notebook may point at the pre-migration folders artifacts/, reports/ or logs/."""
    offenders = []
    for p in sorted((ROOT / folder).rglob("*")):
        if p.suffix not in {".py", ".ps1", ".toml", ".ipynb"} or "__pycache__" in p.parts or p.name == Path(__file__).name:
            continue
        text = _notebook_sources(p.name) if p.suffix == ".ipynb" else p.read_text(encoding="utf-8")
        offenders += [f"{p.relative_to(ROOT)}: {m.group(0)}" for m in OLD_FOLDER.finditer(text)]
    assert not offenders, offenders


def test_configured_folders_match_the_documented_layout():
    p = default_config().paths
    assert (p.raw_data_dir, p.data_dir, p.artifacts_dir) == ("data/raw", "data/api", "outputs")
    assert (p.models_dir, p.reports_dir, p.figures_dir, p.logs_dir) == (
        "outputs/models", "outputs/metrics", "outputs/figures", "outputs/logs")
    api = default_config().api
    assert api.model_dir.startswith("outputs/models/") and api.metrics_report.startswith("outputs/metrics/")
