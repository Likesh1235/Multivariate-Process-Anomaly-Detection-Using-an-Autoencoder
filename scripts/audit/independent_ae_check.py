#!/usr/bin/env python
"""Independent re-computation of the saved autoencoder's results WITHOUT TensorFlow (audit, 2026-10-27).

Why: in the audit workspace TensorFlow could not be installed, so the saved model could not be run.
This script reads the float32 weights directly out of outputs/models/autoencoder_v1/model.keras
(a zip holding config.json and model.weights.h5), runs the dense forward pass in numpy and checks:

  1. the demo sample outputs/predictions/demo/02_in_range_multivariate.json against the score TensorFlow recorded
     when the sample was made (outputs/predictions/demo/02_in_range_multivariate.context.json);
  2. (with --full) the saved scaler, the saved threshold and the clean false-alarm rate on calibration and
     evaluation runs, and the autoencoder TP/FP of all six families in outputs/metrics/equal_fpr_comparison.csv.

How the weights are found: HDF5 stores each small weight array contiguously; its Data Layout message
(version 3, class 1) holds the file address and byte size. The arrays are taken in file-address order and
must match the layer shapes from config.json one by one. A wrong match cannot reproduce the recorded scores,
so agreement in step 1 confirms the extraction.

Run from the project folder:
    python scripts/audit/independent_ae_check.py            # step 1 only (seconds; no dataset needed)
    python scripts/audit/independent_ae_check.py --full     # also step 2 (needs the two fault-free .RData files)
Add --rdata-shim to read the .RData files with scripts/audit/rdata_reader.py instead of pyreadr.
"""
from __future__ import annotations

import argparse
import json
import struct
import sys
import zipfile
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
MODEL_DIR = ROOT / "outputs" / "models" / "autoencoder_v1"


class NumpyAutoencoder:
    def __init__(self, model_dir: Path = MODEL_DIR):
        z = zipfile.ZipFile(model_dir / "model.keras")
        h5, cfg = z.read("model.weights.h5"), json.loads(z.read("config.json"))
        self.meta = json.loads((model_dir / "metadata.json").read_text(encoding="utf-8"))
        self.features = list(self.meta["feature_columns"])
        sc = self.meta["scaler"]
        if list(sc["feature_columns"]) != self.features:
            raise ValueError("scaler feature order differs from model feature order")
        self.center, self.scale = np.asarray(sc["center"], float), np.asarray(sc["scale"], float)
        self.threshold = float(self.meta["threshold"])
        self.layers: list[tuple[str, int, str]] = []

        def walk(o):
            if isinstance(o, dict):
                if o.get("class_name") == "Dense":
                    self.layers.append((o["config"]["name"], o["config"]["units"], o["config"]["activation"]))
                for v in o.values():
                    walk(v)
            elif isinstance(o, list):
                for v in o:
                    walk(v)
        walk(cfg)
        shapes, prev = [], len(self.features)
        for _, units, _ in self.layers:
            shapes += [(prev, units), (units,)]
            prev = units
        cands = set()
        for i in range(len(h5) - 18):
            if h5[i] == 3 and h5[i + 1] == 1:
                addr, size = struct.unpack_from("<QQ", h5, i + 2)
                if 0 < addr < len(h5) and 0 < size <= len(h5) - addr:
                    cands.add((addr, size))
        self.weights, k = [], 0
        for addr, size in sorted(cands):
            need = int(np.prod(shapes[k])) * 4 if k < len(shapes) else -1
            if size == need:
                self.weights.append(np.frombuffer(h5, "<f4", need // 4, addr).reshape(shapes[k]))
                k += 1
        if k != len(shapes):
            raise ValueError(f"found {k} of {len(shapes)} weight arrays")

    def score_scaled(self, x) -> np.ndarray:
        h = np.asarray(x, dtype=np.float32)
        xs = h.astype(np.float64)
        for j, (_, _, act) in enumerate(self.layers):
            h = h @ self.weights[2 * j] + self.weights[2 * j + 1]
            if act == "relu":
                h = np.maximum(h, 0)
        return ((xs - h) ** 2).mean(axis=1)

    def score_raw(self, rows: list[dict]) -> np.ndarray:
        x = np.array([[r[f] for f in self.features] for r in rows], dtype=np.float64)
        return self.score_scaled(((x - self.center) / self.scale).astype(np.float32))


def main(argv=None) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--full", action="store_true")
    ap.add_argument("--rdata-shim", action="store_true")
    a = ap.parse_args(argv)
    ae = NumpyAutoencoder()
    print("layers:", [(n, u, act) for n, u, act in ae.layers])

    sample = json.loads((ROOT / "outputs/predictions/demo/02_in_range_multivariate.json").read_text(encoding="utf-8"))
    ctx = json.loads((ROOT / "outputs/predictions/demo/02_in_range_multivariate.context.json").read_text(encoding="utf-8"))
    s = sample["samples"][0] if "samples" in sample else sample
    v = float(ae.score_raw([s.get("features", s)])[0])
    rel = abs(v - ctx["ae_score"]) / ctx["ae_score"]
    print(f"[1] demo sample: numpy {v:.7f} vs TensorFlow {ctx['ae_score']:.7f} (relative diff {rel:.1e}); flagged {v > ae.threshold}")
    ok = rel < 1e-4

    if a.full:
        sys.path.insert(0, str(ROOT / "src"))
        if a.rdata_shim:
            import types
            sys.path.insert(0, str(ROOT / "scripts" / "audit"))
            from rdata_reader import read_rdata
            sys.modules["pyreadr"] = types.SimpleNamespace(read_r=read_rdata, __version__="audit-shim")
        import pandas as pd
        from production_pulse import get_paths, load_config
        from production_pulse.anomaly_generation import FAMILIES, AnomalyGenerator, AnomalySpec
        from production_pulse.evaluation import threshold_for_fpr
        from production_pulse.workflow import prepare_fault_free_data
        paths = get_paths(); config = load_config(root=paths.root)
        data = prepare_fault_free_data(paths, config)
        d_c = float(np.abs(ae.center - data.scaler.center_).max()); d_s = float(np.abs(ae.scale - data.scaler.scale_).max())
        cal = ae.score_scaled(data["calibration"])
        fresh = threshold_for_fpr(cal, 0.01)
        ev, em = data["evaluation"], data.metadata["evaluation"]
        clean_fpr = float((ae.score_scaled(ev) > ae.threshold).mean())
        print(f"[2] scaler max diff centre {d_c:.2g} scale {d_s:.2g}; threshold saved {ae.threshold:.8f} recomputed {fresh:.8f}; "
              f"calibration FPR {(cal > ae.threshold).mean():.4f}; evaluation clean FPR {clean_fpr:.6f}")
        ref = pd.read_csv(ROOT / "outputs/metrics/equal_fpr_comparison.csv")
        ref = ref[ref.detector == "autoencoder"].set_index("family")
        gen = AnomalyGenerator().fit(data["train"])
        for fam in FAMILIES:
            r = gen.generate(ev, AnomalySpec(fam, 0.05), seed=config.random_seed, groups=em["simulationRun"])
            lab = r.labels.to_numpy().astype(bool); pred = ae.score_scaled(r.features) > ae.threshold
            tp, fp = int((pred & lab).sum()), int((pred & ~lab).sum())
            same = tp == ref.loc[fam, "tp"] and fp == ref.loc[fam, "fp"]
            ok &= same
            print(f"    {fam:22s} numpy TP {tp:5d} FP {fp:5d} | saved TP {ref.loc[fam, 'tp']:5d} FP {ref.loc[fam, 'fp']:5d} | {'MATCH' if same else 'DIFFERENT'}")
    print("RESULT:", "PASS" if ok else "FAIL")
    return 0 if ok else 1


if __name__ == "__main__":
    raise SystemExit(main())
