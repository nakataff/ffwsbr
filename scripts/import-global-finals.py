#!/usr/bin/env python3
"""Import Garena Last Chance + Final, checking totals and Champion Rush before writing."""
import argparse
import collections
import hashlib
import importlib.util
import json
from pathlib import Path
import re
import subprocess
from types import SimpleNamespace

spec = importlib.util.spec_from_file_location('garena', Path(__file__).with_name('import-global-garena.py'))
g = importlib.util.module_from_spec(spec)
spec.loader.exec_module(g)


def close_round(events, key):
    code = """const fs=require('node:fs'),C=require('./js/global-camp-core.js'),meta=require('./ffws-global-2026/camp-model.json');
const {events,key}=JSON.parse(fs.readFileSync(0,'utf8'));
const ids=C.entrants(key,{},meta),byName=new Map(meta.teams.map(t=>[t.name,t.id]));
const drops=events.map(e=>{const d=C.emptyDrop(ids);d.map=e.map;d.date=e.date;for(const r of e.results){const id=byName.get(r.team);d.points[id]=r.points;d.kills[id]=r.kills;d.placements[id]=r.position;if(r.position===1)d.booyah=id;}return d;});
const record=C.validate({key,participants:ids,drops,players:[]},meta);
const final=key==='final-1';process.stdout.write(JSON.stringify({complete:record.complete,winner:final?C.champion(record,110):null,rows:C.rank([record],meta,final)}));"""
    result = subprocess.check_output(['node', '-e', code], input=json.dumps(dict(events=events, key=key)).encode(), cwd=g.BASE.parent)
    return json.loads(result)


def import_book(file, write=False):
    from openpyxl import load_workbook
    data = {k: g.read(k) for k in ('players', 'stages', 'dates', 'teams', 'groups', 'player-identities')}
    players, stages = data['players'], data['stages']
    roster = {p['id']: p for p in players['players'] if p.get('type') != 'staff' and not p.get('left')}
    identities = {p['id']: p for p in data['player-identities']['players']}
    digest = hashlib.sha256(Path(file).read_bytes()).hexdigest()
    imports, all_entries = [], []
    workbook = load_workbook(file, read_only=True, data_only=True)
    try:
        for stage, title in [('lastChance', 'Repescagem'), ('final', 'Grande Final')]:
            rows = [row for row in workbook[title].values if any(v is not None for v in row)]
            markers = [row[0] for row in rows if row and re.fullmatch(r'R\d+', str(row[0])) and not row[7]]
            if len(markers) != len(set(markers)) or not markers:
                raise ValueError('Quedas ausentes ou duplicadas: ' + title)
            fixture = next(r for r in data['dates']['rounds'] if r['stage'] == stage)
            matches = len(markers)
            if fixture['matches'] and fixture['matches'] != matches:
                raise ValueError('Número de quedas diferente do calendário')
            fixture = dict(fixture, matches=matches)
            ids = json.loads(subprocess.check_output(['node', '-e', "const C=require('./js/global-camp-core.js'),m=require('./ffws-global-2026/camp-model.json');process.stdout.write(JSON.stringify(C.entrants(process.argv[1],{},m)))", fixture['key']], cwd=g.BASE.parent))
            entries, events = g.import_sheet(SimpleNamespace(title=title, values=rows), [fixture], data['groups']['groups'], data['teams']['teams'], roster, identities, stage=stage, expected_teams=ids)
            for event in events:
                if event['map'] == 'Nova Terra':
                    event['map'] = 'Nexterra'
                for row in event['results']:
                    if row['placementPoints'] != [12,9,8,7,6,5,4,3,2,1,0,0][row['position']-1]:
                        raise ValueError('Pontos de colocação inválidos: ' + title)
            for entry in entries:
                if entry['map'] == 'Nova Terra':
                    entry['map'] = 'Nexterra'
            closed = close_round(events, fixture['key'])
            if not closed['complete']:
                raise ValueError('Etapa não concluída: ' + title)
            standings = [dict(team=row['name'],position=i+1,day=1,points=row['points'],kills=row['kills'],booyahs=row['booyahs'],matches=row['matches'],placementPoints=row['points']-row['kills']) for i,row in enumerate(closed['rows'])]
            if stage == 'lastChance':
                fields = ('team','position','points','kills','booyahs','matches')
                if stages[stage].get('rows') and [tuple(r[k] for k in fields) for r in standings] != [tuple(r[k] for k in fields) for r in stages[stage]['rows']]:
                    raise ValueError('Totais da repescagem diferentes do fechamento publicado')
            else:
                if closed['winner'] != 'fx':
                    raise ValueError('A planilha não confirma o Fluxo campeão por Champion Rush')
                stages[stage]['championTeamId'] = closed['winner']
                stages[stage]['mvp'] = dict(playerId='fx-bops', name=roster['fx-bops']['name'], teamId='fx', label='MVP da Grande Final', source='Informado pelo administrador')
            stages[stage].update(finished=True,rounds=events,rows=standings,day=1,date=fixture['date'],coverage=dict(collective='drops',drops=True,individual=True),source=dict(type='garena-workbook',sheet=title,sha256=digest))
            imports.append(dict(stage=stage,day=1,date=fixture['date'],sheet=title,rows=len(entries),missingMetrics=[],sha256=digest))
            all_entries.extend(entries)
            totals = collections.Counter()
            for e in entries:
                totals[e['name']] += e['kills']
            print(f'{title}: {matches} quedas, {len(entries)} participações, {len(totals)} jogadores; campeão: {closed["winner"]}')
            print('Abates: '+str(totals.most_common(6)))
    finally:
        workbook.close()
    players['entries'] = [e for e in players['entries'] if e['stage'] not in ('lastChance','final')] + all_entries
    players['entries'].sort(key=lambda e:(e.get('date',''),e.get('drop',0)))
    players['updatedAt'] = stages['updatedAt'] = '2026-11-28'
    players['individualImports'] = [i for i in players.get('individualImports',[]) if i['stage'] not in ('lastChance','final')] + imports
    stages['finished'] = True
    if write:
        g.write('players',players)
        g.write('stages',stages)
    return players, stages


if __name__ == '__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('workbook')
    parser.add_argument('--write',action='store_true')
    args=parser.parse_args()
    import_book(args.workbook,args.write)
