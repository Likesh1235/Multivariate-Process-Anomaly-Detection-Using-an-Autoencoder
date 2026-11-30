"""Minimal, independent reader for gzip-compressed RDX2/RDX3 XDR .RData files holding data.frames.

Audit tool only (written 2026-10-27 because pyreadr cannot be installed in the audit workspace).
It supports exactly what the TEP files need: data.frames of numeric/integer/logical/character
columns. It is a second-opinion check of the project's pyreadr-based loader, not a replacement.
Used by scripts/audit/independent_ae_check.py --rdata-shim. Usage: python scripts/audit/rdata_reader.py FILE.RData ...
"""
from __future__ import annotations

import gzip
import struct
import sys
import types

import numpy as np
import pandas as pd

NILVALUE, LISTSXP, SYMSXP, CHARSXP, LGLSXP, INTSXP, REALSXP, STRSXP, VECSXP = 254, 2, 1, 9, 10, 13, 14, 16, 19
REFSXP, NILSXP, GLOBALENV, EMPTYENV = 255, 0, 253, 242
NA_INT = -2147483648


class _R:
    def __init__(self, buf: bytes):
        self.b, self.p, self.refs = buf, 0, []

    def i(self):
        v = struct.unpack_from(">i", self.b, self.p)[0]; self.p += 4; return v

    def item(self):
        flags = self.i()
        t = flags & 0xFF
        has_attr, has_tag = bool(flags & (1 << 9)), bool(flags & (1 << 10))
        if t in (NILVALUE, NILSXP, GLOBALENV, EMPTYENV):
            return None
        if t == REFSXP:
            idx = flags >> 8
            if idx == 0:
                idx = self.i()
            return self.refs[idx - 1]
        if t == SYMSXP:
            name = self.item(); self.refs.append(("sym", name)); return ("sym", name)
        if t == LISTSXP:
            out = []
            while True:
                attr = self.item() if has_attr else None
                tag = self.item() if has_tag else None
                car = self.item()
                out.append((tag[1] if tag else None, car))
                nf = self.i(); t2 = nf & 0xFF
                if t2 in (NILVALUE, NILSXP):
                    return out
                has_attr, has_tag = bool(nf & (1 << 9)), bool(nf & (1 << 10))
                if t2 != LISTSXP:
                    raise ValueError(f"unexpected cdr type {t2}")
        if t == CHARSXP:
            n = self.i()
            if n == -1:
                return None
            s = self.b[self.p:self.p + n].decode("utf-8", "replace"); self.p += n; return s
        if t in (LGLSXP, INTSXP):
            n = self.i(); a = np.frombuffer(self.b, ">i4", n, self.p).astype(np.int64); self.p += 4 * n
            val = a
        elif t == REALSXP:
            n = self.i(); val = np.frombuffer(self.b, ">f8", n, self.p).astype(np.float64); self.p += 8 * n
        elif t in (STRSXP, VECSXP):
            n = self.i(); val = [self.item() for _ in range(n)]
        else:
            raise ValueError(f"unsupported SEXP type {t} at byte {self.p}")
        attrs = dict((k, v) for k, v in self.item()) if has_attr else {}
        return {"type": t, "v": val, "attrs": attrs}


def read_rdata(path: str) -> dict[str, pd.DataFrame]:
    with gzip.open(path, "rb") as fh:
        buf = fh.read()
    if buf[:5] not in (b"RDX2\n", b"RDX3\n"):
        raise ValueError("not an RDX2/RDX3 workspace")
    r = _R(buf); r.p = 5
    if buf[r.p:r.p + 2] != b"X\n":
        raise ValueError("only XDR format supported")
    r.p += 2
    version = r.i(); r.i(); r.i()
    if version == 3:
        n = r.i(); r.p += n  # native encoding string
    out = {}
    for name, obj in r.item():
        names = obj["attrs"].get("names")["v"]
        cols = {}
        for cname, col in zip(names, obj["v"]):
            v = col["v"]
            if col["type"] in (INTSXP, LGLSXP):
                v = np.where(v == NA_INT, np.nan, v) if (v == NA_INT).any() else v.astype(np.int32)
            cols[cname] = v
        out[name] = pd.DataFrame(cols)
    return out


def install_pyreadr_shim() -> None:
    """Register a fake `pyreadr` module whose read_r() uses this reader (audit use only)."""
    mod = types.ModuleType("pyreadr")
    mod.read_r = lambda p: read_rdata(p)
    mod.__version__ = "audit-shim"
    sys.modules["pyreadr"] = mod


if __name__ == "__main__":
    for p in sys.argv[1:]:
        for k, df in read_rdata(p).items():
            print(p, k, df.shape, dict(df.dtypes.astype(str).value_counts()), "NaN:", int(df.isna().sum().sum()))
