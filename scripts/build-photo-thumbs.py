#!/usr/bin/env python3
"""Miniaturas (400 px) das fotos de player-photos/s2 e das fotos soltas na raiz, usadas no Mercado e na Bala de Ouro.

Uso: python3 scripts/build-photo-thumbs.py          gera o que falta ou mudou (precisa de Pillow)
     python3 scripts/build-photo-thumbs.py --check  só confere, sem Pillow
"""
import hashlib, json, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT, SIZE = ROOT / 'player-photos/thumbs', 400
NOT_PLAYERS = {'silhueta.webp', 'noticia1.webp'}
MANIFEST = OUT / 'origens.json'


def width(path):
    """Largura de um WebP com transparência, lida do cabeçalho."""
    head = path.read_bytes()[:30]
    return 1 + int.from_bytes(head[24:27], 'little') if head[12:16] == b'VP8X' else 0


def main():
    # Na raiz, só as fotos de jogadores passam de 1000 px; os escudos têm 512.
    photos = {'raiz/' + p.name: p for p in ROOT.glob('*.webp') if p.name not in NOT_PLAYERS and width(p) >= 1000}
    photos.update({p.name: p for p in (ROOT / 'player-photos/s2').glob('*.webp')})
    want = {n: hashlib.sha256(p.read_bytes()).hexdigest()[:16] for n, p in sorted(photos.items())}
    have = json.loads(MANIFEST.read_text()) if MANIFEST.exists() else {}
    stale = [n for n in want if have.get(n) != want[n] or not (OUT / n).exists()]
    extra = [p for p in OUT.rglob('*.webp') if p.relative_to(OUT).as_posix() not in want]
    if '--check' in sys.argv:
        if stale or extra:
            sys.exit('Rode python3 scripts/build-photo-thumbs.py: ' + ', '.join(stale + [p.name for p in extra]))
        print(f'{len(want)} miniaturas em dia')
        return
    from PIL import Image
    (OUT / 'raiz').mkdir(parents=True, exist_ok=True)
    for name in stale:
        with Image.open(photos[name]) as image:
            image = image.convert('RGBA')
            image.thumbnail((SIZE, SIZE), Image.LANCZOS)
            image.save(OUT / name, 'WEBP', quality=82, method=4)
    for path in extra:
        path.unlink()
    MANIFEST.write_text(json.dumps(want, indent=1) + '\n')
    print(f'{len(stale)} miniaturas geradas')


main()
