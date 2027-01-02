#!/usr/bin/env python3
"""Miniaturas (400 px) das fotos de player-photos/s2 e das fotos soltas na raiz, usadas no Mercado e na Bala de Ouro,
e data/career-photo-catalog.json, a galeria de fotos do admin-carreiras.

No GitHub isso roda sozinho quando uma foto entra na main (.github/workflows/check-photo-thumbs.yml).
Thumb enviada à mão vale mais que a gerada: "nome.webp" ou "nome - thumb.webp" em player-photos/thumbs/.

Uso: python3 scripts/build-photo-thumbs.py          gera o que falta ou mudou (precisa de Pillow)
     python3 scripts/build-photo-thumbs.py --check  só confere, sem Pillow
"""
import hashlib, json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT, SIZE = ROOT / 'player-photos/thumbs', 400
NOT_PLAYERS = {'silhueta.webp', 'noticia1.webp'}
MANIFEST = OUT / 'origens.json'
CATALOG = ROOT / 'data/career-photo-catalog.json'
IMAGES = {'.webp', '.png', '.jpg', '.jpeg', '.avif'}
SENT = re.compile(r'(.+?)[ _-]+thumb(?:nail)?\.webp', re.I)


def width(path):
    """Largura de um WebP com transparência, lida do cabeçalho."""
    head = path.read_bytes()[:30]
    return 1 + int.from_bytes(head[24:27], 'little') if head[12:16] == b'VP8X' else 0


def images(folder):
    return [p for p in (ROOT / folder).rglob('*') if p.suffix.lower() in IMAGES]


def catalog():
    """Fotos para escolher no admin-carreiras. A mesma pessoa pode ter várias."""
    def item(path, kind, thumb=None):
        name = re.sub(r'[ _]+', ' ', path.stem if thumb != path else re.sub(r'[ _-]+thumb(?:nail)?$', '', path.stem, flags=re.I))
        entry = {'name': name, 'path': '' if thumb == path else '/' + path.relative_to(ROOT).as_posix(), 'kind': kind}
        if thumb:
            entry['thumb'] = '/' + thumb.relative_to(ROOT).as_posix()
        return entry

    coaches = [item(p, 'coach') for p in images('assets/coaches')]
    players, used = [item(p, 'player') for p in images('home-assets/players')], set()
    for path in images('player-photos'):
        if OUT in path.parents:
            continue
        thumb = OUT / path.name
        thumb = thumb if path.parent.name == 's2' and thumb.exists() else None
        used.add(thumb)
        players.append(item(path, 'player', thumb))
    # Thumb enviada sem a foto normal também pode ser escolhida.
    players += [item(p, 'player', p) for p in OUT.glob('*.webp') if p not in used]
    order = lambda e: (e['name'].lower(), e['path'] or e['thumb'])
    photos = sorted(coaches, key=order) + sorted(players, key=order)
    return json.dumps({'schema': 1, 'description': 'Galeria de fotos do admin-carreiras. Gerada por scripts/build-photo-thumbs.py.',
                       'photos': photos}, ensure_ascii=False, indent=1) + '\n'


def main():
    # Na raiz, só as fotos de jogadores passam de 1000 px; os escudos têm 512.
    photos = {'raiz/' + p.name: p for p in ROOT.glob('*.webp') if p.name not in NOT_PLAYERS and width(p) >= 1000}
    photos.update({p.name: p for p in (ROOT / 'player-photos/s2').glob('*.webp')})
    want = {n: hashlib.sha256(p.read_bytes()).hexdigest()[:16] for n, p in sorted(photos.items())}
    have = json.loads(MANIFEST.read_text()) if MANIFEST.exists() else {}
    by_name = {n[:-5].lower(): n for n in want if '/' not in n}
    sent = {by_name[m[1].lower()]: p for p in sorted(OUT.glob('*.webp')) if p.name not in want
            and (m := SENT.fullmatch(p.name)) and m[1].lower() in by_name}
    stale = [n for n in want if have.get(n) != want[n] or not (OUT / n).exists()]
    # Só apaga miniatura que este script fez e cuja foto saiu do repositório.
    extra = [OUT / n for n in have if n not in want and (OUT / n).exists()]
    if '--check' in sys.argv:
        pending = stale + [p.name for p in [*extra, *sent.values()]]
        if not pending and (not CATALOG.exists() or CATALOG.read_text(encoding='utf-8') != catalog()):
            pending = [CATALOG.name]
        if pending:
            sys.exit('Rode python3 scripts/build-photo-thumbs.py: ' + ', '.join(pending))
        print(f'{len(want)} miniaturas em dia')
        return
    from PIL import Image
    (OUT / 'raiz').mkdir(parents=True, exist_ok=True)
    for name in {*stale, *sent}:
        source = sent.get(name)
        if not source and name not in have and (OUT / name).exists():
            source = OUT / name
        with Image.open(source or photos[name]) as image:
            fits = source and max(image.size) <= SIZE
            if not fits:
                image = image.convert('RGBA')
                image.thumbnail((SIZE, SIZE), Image.LANCZOS)
        if fits:
            source.replace(OUT / name)
        else:
            image.save(OUT / name, 'WEBP', quality=82, method=4)
            if name in sent:
                source.unlink()
    for path in extra:
        path.unlink()
    MANIFEST.write_text(json.dumps(want, indent=1) + '\n')
    CATALOG.write_text(catalog(), encoding='utf-8')
    print(f'{len(stale)} miniaturas geradas ou conferidas')


main()
