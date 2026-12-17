"""Refresh selected native controls without copying the entire Romb-2 app."""
from pathlib import Path
import json, re, subprocess, sys

here = Path(__file__).resolve().parent
revision = sys.argv[1] if len(sys.argv)>1 else "HEAD"
html = subprocess.check_output(["git","show",f"{revision}:mayatnik/romb-2.html"],cwd=here).decode()
version = re.search(r'mayatnik-rhomb-pendulum.js\?v=(\d+)',html)[1]
def section(element):
    m = re.search(r'<(\w+)\b[^>]*\bid="'+element+r'"[^>]*>',html)
    if not m: raise ValueError(element)
    depth=1
    for tag in re.finditer(r'</?'+m[1]+r'\b[^>]*>',html[m.end():]):
        depth += -1 if tag[0].startswith('</') else 1
        if not depth: return html[m.start():m.end()+tag.end()]
    raise ValueError(element)
def between(a,b):
    start=html.index(a)
    return html[start:html.index(b,start)].strip()
blocks = {
    "transport":["romb-frame-control","romb-strobe-group"],
    "view":["romb-field-view-group"],
    "rail":["romb-view-group","romb-bit-mark-shortcuts","romb-field-actions"],
    "void":["romb-void-levels"]
}
css = "\n".join(between(a,b) for a,b in [
    (".romb-field-action-zone:not([hidden])","#romb-field-axis {"),
    (".romb-foldable .zgh-head.zgh-mini {",".romb-group-content .romb-pattern-palette {"),
    (".romb-field-loupe {",".romb-draft-two #romb-compare-ring"),
    (".romb-draft-name {","#rhomb-pendulum:not(.romb-zen) .romb-draft-controls"),
    (".romb-view-modes {","#romb-workspace[hidden]"),
    (".romb-view-frame-defs {",".romb-half-phases #romb-phase-panel"),
    (".romb-view-buttons {",".romb-scale-mode-cluster {")
])
out=[f"// Generated from mayatnik/romb-2.html v{version} by sync-rhomb.py. Edit the source or adapter.",
     "window.SalutUI = {"]
for name,ids in blocks.items():
    text="\n".join(section(i) for i in ids)
    if any(x in text for x in ('$'+'{',chr(96),'<script')): raise ValueError(name)
    out.append(f"  {name}:String.raw{chr(96)}{text}{chr(96)},")
out.append("  css:"+json.dumps(css,ensure_ascii=False)+"\n};\n")
(here/"rhomb-ui.js").write_text("\n".join(out),encoding="utf-8",newline="\n")
