"""讀詮釋檔（interpretations/*.json）。獨立一支，因為 add_phrasing.py 也要讀，而它不需要 interpret.py 用的 mido。"""
import json
from pathlib import Path


def merge(base, over):
    """詮釋檔的 extends：字典逐層合併，其他（數字、清單、null）整個換掉。"""
    out = dict(base)
    for k, v in over.items():
        out[k] = merge(out[k], v) if isinstance(v, dict) and isinstance(out.get(k), dict) else v
    return out


def load_interp(path: Path):
    interp = json.loads(path.read_text(encoding="utf-8"))
    parent = interp.pop("extends", None)
    if parent:
        interp = merge(load_interp(path.with_name(f"{parent}.json")), interp)
    return interp
