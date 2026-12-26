#!/usr/bin/env python3
"""
一鍵打包成 100% 離線單檔 HTML（純 Python 標準函式庫，免安裝套件）
用法：
  python build_single.py                -> 輸出 dist/circuit_v4_portable.html（老師母版）
  python build_single.py --student-elem -> 額外輸出 dist/circuit_v4_student_elem.html（國小學生純淨版）
"""
import json
import re
import sys
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
INDEX_FILE = BASE_DIR / "index.html"
DIST_FILE = BASE_DIR / "dist" / "circuit_v4_portable.html"
STUDENT_ELEM_FILE = BASE_DIR / "dist" / "circuit_v4_student_elem.html"


def build(build_config: dict | None = None, out_path: Path = DIST_FILE) -> Path:
    html = INDEX_FILE.read_text(encoding="utf-8")

    def inline_css(match: re.Match) -> str:
        href = match.group(1)
        css_path = BASE_DIR / href
        if not css_path.is_file():
            return match.group(0)
        css_text = css_path.read_text(encoding="utf-8")
        return f"  <style>\n/* --- {href} --- */\n{css_text}\n  </style>"

    html = re.sub(r'<link\s+rel="stylesheet"\s+href="([^"]+)"\s*/?>', inline_css, html)

    def inline_js(match: re.Match) -> str:
        src = match.group(1)
        js_path = BASE_DIR / src
        if not js_path.is_file():
            return match.group(0)
        js_text = js_path.read_text(encoding="utf-8").replace("</script>", "<\\/script>")
        return f"  <script>\n/* --- {src} --- */\n{js_text}\n  </script>"

    html = re.sub(r'<script\s+src="([^"]+)"></script>', inline_js, html)

    if build_config is not None:
        safe_json = json.dumps(build_config, ensure_ascii=False).replace("</", "<\\/")
        html = re.sub(
            r'<script\s+id="circuit-build-config">[\s\S]*?</script>',
            f'<script id="circuit-build-config">\n  window.__CIRCUIT_BUILD_CONFIG__ = {safe_json};\n  </script>',
            html,
        )
        if build_config.get("editionTitle"):
            html = re.sub(r"<title>.*?</title>", f"<title>{build_config['editionTitle']}</title>", html)

    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(html, encoding="utf-8")
    print(f"✅ 打包完成：{out_path} ({out_path.stat().st_size:,} bytes)")
    return out_path


def build_default_student_elem() -> Path:
    cfg = {
        "isStudentEdition": True,
        "editionTitle": "互動電路實驗室（國小探索學生版）",
        "profile": "elementary",
        "defaultGradeMode": "elementary",
        "defaultVisualStyle": "realistic",
        "defaultLineMode": "curve",
        "allowBlankCanvas": True,
        "allowTemplates": True,
        "hideFaultEditor": True,
        "hideSettingsDrawer": True,
        "hideGradeSwitch": True,
        "flags": {
            "show3D": True,
            "showXray": True,
            "showDetach": True,
            "showPredict": True,
            "showRainbow": True,
            "showTimeControls": True,
            "showWireMeter": True,
            "showFaultEditor": False,
        },
        "embeddedBuiltins": [
            "elem_basic",
            "elem_cond",
            "elem_bulb_series",
            "elem_bulb_parallel",
            "elem_compare",
            "elem_batt_series",
        ],
        "embeddedCustomTemplates": [],
    }
    return build(cfg, STUDENT_ELEM_FILE)


if __name__ == "__main__":
    build()
    if "--student-elem" in sys.argv:
        build_default_student_elem()
