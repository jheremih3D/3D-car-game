"""
Run this before every upload:   python bump-build.py
It raises the build number everywhere (the title-screen tag, and the ?v= on every
script/style link), so browsers and GitHub Pages stop serving old cached files.
"""
import re, glob

html = open('index.html', encoding='utf-8').read()
m = re.search(r'class="menu-build"[^>]*>build (\d+)<', html)
old = int(m.group(1)) if m else 0
new = old + 1

def swap(text):
    text = re.sub(r'(\.(?:js|css))\?v=\d+', lambda mm: f'{mm.group(1)}?v={new}', text)
    return re.sub(r'(class="menu-build"[^>]*>)build \d+<', lambda mm: f'{mm.group(1)}build {new}<', text)

for path in ['index.html'] + glob.glob('js/*.js'):
    s = open(path, encoding='utf-8').read()
    t = swap(s)
    if t != s:
        open(path, 'w', encoding='utf-8').write(t)
print(f'Build number: {old} -> {new}')
