"""Small offline snapshot for optional yearly Hall competitions. No database access."""
from pathlib import Path
import argparse,json,unicodedata
ROOT=Path(__file__).resolve().parents[1]
def read(p):return json.loads((ROOT/p).read_text())
def norm(s):return ''.join(c for c in unicodedata.normalize('NFD',s).upper().replace('0','O') if c.isascii() and c.isalnum())
# Confirmed renames: joined by the old key, shown with the current nickname.
RENAMED={'xGuto7','Pollux23','R7xy'}
def build():
    copa=read('novos-torneios/copa-ff-2026.json');ranking=copa['playerRanking'];at={k:i for i,k in enumerate(ranking['cols'])}
    historic=read('lbffData.json');known={norm(n):n for n in historic}
    for p in read('ffws-br-2026-s2/hall-player-stats.json')['players'].values():known[norm(p['name'])]=p['name']
    rows=[];keys=set()
    for r in ranking['rows']:
        name=r[at['player']];canonical=copa.get('playerLinks',{}).get(name,name);key=norm(canonical)
        # Existing Brazilian identities may be joined by their exact canonical key.
        # New participants stay scoped to this event rather than fuzzy-matching an older nickname.
        if key not in known:key='copa2026:'+key
        assert key not in keys,('Ambiguous identity',name);keys.add(key)
        rows.append([key,name if name in RENAMED else known.get(norm(canonical),canonical),r[at['team']],r[at['kills']],r[at['matches']]])
    events=[dict(id='copa-ff-2026',family='copa',name='Copa FF 2026',year=2026,coverage=ranking['coverage'],note=ranking['note'],url='index.html?torneio=copa-ff-2026#outros-torneios',rows=rows)]
    # Confirmed Brazilian players/teams in the EWC roster; international homonyms stay separate.
    links={('Trap','LOUD'):'TRAP',('Rigby245','MIBR LOS'):'Rigby245',('MT7','Fluxo w7m'):'MT7',('Yago','MIBR LOS'):'Yago',('Butzin','Fluxo w7m'):'BuTziN',('bzp10','LOUD'):'BZP',('Giuh','Fluxo w7m'):'Giuh',('Nickz7','LOUD'):'NICKZ',('GUAXA7','LOUD'):'GUAXA',('Raone7','MIBR LOS'):'Raone7',('Bops','Fluxo w7m'):'Bops',('General','MIBR LOS'):'General',('mtsexy','MIBR LOS'):'mtsexy'}
    ewc=read('ewc 2026/abates.json');rows=[];seen=set()
    for p in ewc['players']:
        assert p.get('id') and isinstance(p.get('kills'),int) and isinstance(p.get('matches'),int)
        canonical=links.get((p['name'],p['team']));key=norm(canonical) if canonical else 'ewc:'+p['id']
        assert key not in seen;seen.add(key)
        if canonical:assert key in known,('Unmapped league identity',canonical)
        rows.append([key,known.get(key,p['name']),p['team'],p['kills'],p['matches']])
    events.append(dict(id='ewc-2026',family='ewc',name='EWC 2026',year=2026,coverage='available',note='Dados individuais de grupos, repescagem e final consolidados na base local.',url='index.html#ewc-mvp',rows=rows))
    world=read('ffws-global-2026/stats/raio-x/resumo.json')
    brazil={"loud-nickz7":"NICKZ","loud-bzp10":"BZP","loud-trap":"TRAP","loud-guaxa7":"GUAXA","loud-hak":"HAK","los-general":"GENERAL","los-raone7":"RAONE7","los-yago":"YAGO","los-rigby":"RIGBY245","los-mtsexy":"MTSEXY","fx-bops":"BOPS","fx-butzin":"BUTZIN","fx-mt7":"MT7","fx-giuh":"GIUH","fx-proxx7":"PROXX7"}
    totals={}
    games=0
    for phase in world['phases'].values():
        for rnd in phase['rounds']:
            games+=len(rnd['drops'])
            for pid,entries in rnd['players'].items():
                a=totals.setdefault(pid,[0,0])
                for entry in entries:
                    assert isinstance(entry[1],int) and entry[1]>=0
                    a[0]+=entry[1]
                    a[1]+=1
    world_rows=[];seen=set()
    for pid,(kills,matches) in sorted(totals.items()):
        if not matches:continue
        p=world['players'][pid];team=world['teams'][p['teamId']]['name']
        # Exact nickname and same organization only; ambiguous international identities stay separate.
        candidates=[r for r in rows if r[0].startswith('ewc:') and norm(r[1])==norm(p['name']) and norm(r[2])==norm(team)]
        key=brazil.get(pid,candidates[0][0] if len(candidates)==1 else 'global:'+pid)
        assert key not in seen,('Ambiguous world identity',pid,key)
        seen.add(key)
        world_rows.append([key,p['name'],team,kills,matches])
    assert sum(r[4] for r in world_rows)==games*48
    events.append(dict(id='ffws-global-2026',family='global',name='FFWS Global Finals 2026',year=2026,coverage='complete',note=f'Dados individuais de todas as {games} quedas: Fase 1, Fase 2, Repescagem e Grande Final.',url='/ffws-global-2026/stats/raio-x/',rows=world_rows))
    data=dict(schema=1,updatedAt='2026-12-02',cols=['key','name','team','kills','matches'],note='Somente competições com estatísticas individuais cadastradas. Elencos e prêmios de MVP, sozinhos, não entram na soma.',events=events)
    return json.dumps(data,ensure_ascii=False,separators=(',',':'))+'\n'
if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('--check',action='store_true');args=parser.parse_args();content=build();dest=ROOT/'ranking-data/hall-extra-events.json'
    if args.check:assert dest.exists() and dest.read_text()==content,'Resumo do Hall desatualizado'
    else:dest.write_text(content)
    print('Hall: extras estáticos',len(content.encode()),'bytes')
