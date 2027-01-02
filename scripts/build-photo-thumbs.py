#!/usr/bin/env python3
"""Miniaturas (400 px) das fotos de player-photos/s2 e das fotos soltas na raiz, usadas no Mercado e na Bala de Ouro,
data/career-photo-catalog.json, a galeria de fotos do admin-carreiras, e functions/career-new-photos.json,
que leva as fotos da pasta "fotos novas" ao cadastro de quem tem aquele nick (functions/career-new-photos.js).

No GitHub isso roda sozinho quando uma foto entra na main (.github/workflows/check-photo-thumbs.yml).
Thumb enviada à mão vale mais que a gerada: "nome.webp" ou "nome - thumb.webp" em player-photos/thumbs/.

Uso: python3 scripts/build-photo-thumbs.py          gera o que falta ou mudou (precisa de Pillow)
     python3 scripts/build-photo-thumbs.py --check  só confere, sem Pillow
"""
import hashlib, json, re, sys
from urllib.parse import quote
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT, SIZE = ROOT / 'player-photos/thumbs', 400
NOT_PLAYERS = {'silhueta.webp', 'noticia1.webp'}
MANIFEST = OUT / 'origens.json'
CATALOG = ROOT / 'data/career-photo-catalog.json'
NEW, NEW_PHOTOS = ROOT / 'fotos novas', ROOT / 'functions/career-new-photos.json'
IMAGES = {'.webp', '.png', '.jpg', '.jpeg', '.avif'}
THUMB = re.compile(r'(.+?)[ _-]+thumb(?:nail)?', re.I)
SENT = re.compile(r'(.+?)[ _-]+thumb(?:nail)?\.webp', re.I)


def width(path):
    """Largura de um WebP com transparência, lida do cabeçalho."""
    head = path.read_bytes()[:30]
    return 1 + int.from_bytes(head[24:27], 'little') if head[12:16] == b'VP8X' else 0


def images(folder):
    return [p for p in (ROOT / folder).rglob('*') if p.suffix.lower() in IMAGES]


def url(path):
    return '/' + quote(path.relative_to(ROOT).as_posix(), safe="/ ()")


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()[:16]


def new_photos():
    """Pares (foto, thumb) da pasta "fotos novas". Thumb: "nick thumb.webp"; sem ela, usa a miniatura gerada."""
    files = sorted(images(NEW.name))
    thumbs = {(p.parent, m[1].lower()): p for p in files if (m := THUMB.fullmatch(p.stem))}
    return [(p, thumbs.get((p.parent, p.stem.lower()))) for p in files if not THUMB.fullmatch(p.stem)]


def new_name(path):
    return 'novas/' + path.relative_to(NEW).with_suffix('.webp').as_posix().replace('/', ' - ')


def new_photos_json():
    entries = [{'name': p.stem, 'photo': url(p), 'thumb': url(t or OUT / new_name(p)), 'hash': digest(p), 'thumbHash': digest(t or p)} for p, t in new_photos()]
    return json.dumps({'description': 'Gerado por scripts/build-photo-thumbs.py a partir da pasta "fotos novas".', 'photos': entries}, ensure_ascii=False, indent=1) + '\n'


def catalog():
    """Fotos para escolher no admin-carreiras. A mesma pessoa pode ter várias."""
    def item(path, kind, thumb=None):
        name = re.sub(r'[ _]+', ' ', path.stem if thumb != path else re.sub(r'[ _-]+thumb(?:nail)?$', '', path.stem, flags=re.I))
        entry = {'name': name, 'path': '' if thumb == path else url(path), 'kind': kind}
        if thumb:
            entry['thumb'] = url(thumb)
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
    players += [item(p, 'player', t or OUT / new_name(p)) for p, t in new_photos()]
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
    photos.update({new_name(p): p for p, thumb in new_photos() if not thumb})
    want = {n: digest(p) for n, p in sorted(photos.items())}
    have = json.loads(MANIFEST.read_text()) if MANIFEST.exists() else {}
    by_name = {n[:-5].lower(): n for n in want if '/' not in n}
    sent = {by_name[m[1].lower()]: p for p in sorted(OUT.glob('*.webp')) if p.name not in want
            and (m := SENT.fullmatch(p.name)) and m[1].lower() in by_name}
    stale = [n for n in want if have.get(n) != want[n] or not (OUT / n).exists()]
    # Só apaga miniatura que este script fez e cuja foto saiu do repositório.
    extra = [OUT / n for n in have if n not in want and (OUT / n).exists()]
    if '--check' in sys.argv:
        pending = stale + [p.name for p in [*extra, *sent.values()]]
        if not pending:
            pending = [p.name for p, text in ((CATALOG, catalog()), (NEW_PHOTOS, new_photos_json())) if not p.exists() or p.read_text(encoding='utf-8') != text]
        if pending:
            sys.exit('Rode python3 scripts/build-photo-thumbs.py: ' + ', '.join(pending))
        print(f'{len(want)} miniaturas em dia')
        return
    from PIL import Image
    for folder in ('raiz', 'novas'):
        (OUT / folder).mkdir(parents=True, exist_ok=True)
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
    NEW_PHOTOS.write_text(new_photos_json(), encoding='utf-8')
    print(f'{len(stale)} miniaturas geradas ou conferidas')


main()
