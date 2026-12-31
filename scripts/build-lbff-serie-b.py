#!/usr/bin/env python3
"""Compila as edições da Série B da LBFF a partir do código da Liquipedia salvo em
imports/lbff-serie-b/sources. Sem rede. Pessoas e equipes só são ligadas a perfis
quando constam em manifest.json; nada é ligado por semelhança de nome.
Uso: python3 scripts/build-lbff-serie-b.py [--check]"""
import hashlib, importlib.util, json, re, sys, unicodedata
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];BASE=ROOT/'imports/lbff-serie-b'
spec=importlib.util.spec_from_file_location('wiki',ROOT/'scripts/import-liquipedia-worlds.py');wiki=importlib.util.module_from_spec(spec);sys.modules['wiki']=wiki;spec.loader.exec_module(wiki)
first,templates,clean,integer,date=wiki.first,wiki.templates,wiki.clean,wiki.integer,wiki.date
MAPS={'Purgatory':'Purgatório','Nexterra':'Nova Terra'}
def key(v):
    v=str(v).upper().replace('Λ','A')
    return re.sub('[^A-Z0-9]','',unicodedata.normalize('NFD',v).encode('ascii','ignore').decode())
def packed(d):return json.dumps(d,ensure_ascii=False,separators=(',',':'))+'\n'

def compile_event(cfg):
    raw=re.sub(r'<!--.*?-->','',(BASE/'sources'/cfg['file']).read_text(),flags=re.S)
    ts=templates(raw);info=next(t for t in ts if t.name.lower()=='infobox league').args
    renames={key(k):v for k,v in cfg['teams'].items()};names={};items=[];people=dict(cfg['people'])
    profiles=json.loads((ROOT/'player-data/routes.json').read_text())['routes']
    staff={p['id'] for p in json.loads((ROOT/'functions/career-staff-history.json').read_text())['people']}  # quem jogou e hoje tem perfil de comissão
    for t in ts:
        if t.name.lower()!='teamcard':continue
        p=t.args;source=clean(p['team']);name=renames.get(key(source),source.upper().replace('Λ','A'))
        assert key(name) not in names,('Equipe repetida',name)
        names[key(source)]=names[key(name)]=name
        team=dict(id=key(name).lower(),o=source,n=name,q=clean(p.get('qualifier','')),p=[],s=[])
        if name in cfg['teamProfiles']:team['profile']=True
        for n in range(1,13):
            nick=clean(p.get(f'p{n}',''))
            if not nick:continue
            row=dict(n=nick,f=clean(p.get(f'p{n}flag','')),r='',t='player',l=clean(p.get(f'p{n}link','')))
            person=people.pop(name+'|'+nick,None)
            if person:
                assert person in profiles or person in staff,('Perfil inexistente',person)
                row['personId']=person
            team['p'].append(row)
        coach=clean(p.get('c',''))
        if coach:team['s'].append(dict(n=coach,f=clean(p.get('cflag','')),r='coach',t='staff',l=clean(p.get('clink',''))))
        items.append(team)
    assert not people,('Ligação sem jogador correspondente',people)
    assert len(items)==integer(info['team_number']),'Quantidade de equipes diferente da informada'
    def resolve(v):
        k=key(clean(v));name=names.get(k) or names.get(key(renames.get(k,'')))
        assert name,('Equipe sem elenco na fonte',v);return name
    if cfg.get('qualifier'):tables=[];final,order=league_table(ts,resolve)
    else:tables,final,order=bracket_tables(cfg,ts,resolve)
    return finish(cfg,info,items,tables,final,order)

def league_table(ts,resolve):
    """Modelo antigo da fonte: uma tabela só, com os pontos de cada queda (Acesso)."""
    start=next(t for t in ts if t.name=='league standings start').args;maps=[]
    for n in range(1,int(start['rounds'])+1):
        q=first(start[f'details{n}'],'MatchSummary').args;label=clean(q['map']);maps.append([n,MAPS.get(label,label),date(q['date']),clean(q.get('vod',''))])
    rows=[]
    for t in (t for t in ts if t.name=='league standings slot'):
        points=[[int(n),int(v)] for n,v in re.findall(r'R(\d+)-(\d+)',t.args['results'])];name=resolve(t.args['team'])
        assert [n for n,_ in points]==[m[0] for m in maps],('Queda sem pontuação',name)
        rows.append([None,name,name,sum(v for _,v in points),points])
    assert all(a[3]>=b[3] for a,b in zip(rows,rows[1:])),'Fonte fora de ordem'
    for i,r in enumerate(rows,1):r[0]=i
    order=[resolve(t.args['1']) for t in sorted((t for t in ts if t.name=='prize pool slot team'),key=lambda t:int(t.args['place']))]
    return dict(type='final',source='liquipedia-text',format='bracket',title='Acesso',stageId='final',finished=True,preservePositions=True,drops=len(maps),mapCols=['n','map','date','vod'],maps=maps,
        cols=['pos','teamOriginal','team','total','matches'],matchCols=['match','total'],rows=rows),order

def bracket_tables(cfg,ts,resolve):
    matches={}
    for b in (t for t in ts if t.name=='Bracket'):
        for field,value in b.args.items():
            if re.fullmatch(r'R\d+M\d+',field):matches[clean(b.args.get(field+'header',''))]=first(value,'Match').args
    assert set(matches)=={s['header'] for s in cfg['stages']},('Fases não mapeadas',set(matches))
    tables=[];previous={}
    for stage in cfg['stages']:
        m=matches[stage['header']];maps=[]
        for n in range(1,1+sum(bool(re.fullmatch(r'map\d+',k)) for k in m)):
            q=first(m[f'map{n}'],'Map').args;label=clean(q.get('map',''));maps.append([n,MAPS.get(label,label),date(q.get('date','')),clean(q.get('vod',''))])
        out={}
        for team_names,drops in zip(stage.get('groups',[]),stage.get('sitsOut',[])):
            for team in team_names:out[resolve(team)]=set(drops)
        rows=[];official=stage['id']=='final'
        for n in range(1,1+sum(bool(re.fullmatch(r'opponent\d+',k)) for k in m)):
            q=first(m[f'opponent{n}'],'TeamOpponent').args;team=resolve(q['1']);start=integer(q.get('startingpoints','0'));points=[]
            for number,*_ in maps:
                value=integer(first(q[f'm{number}'],'MS').args['p']);assert value is not None,('Pontuação ausente',team,number)
                if number in out.get(team,()):
                    assert value==0,('Equipe de fora com pontos',team,number);value=None
                points.append(value)
            total=start+sum(v or 0 for v in points)
            if stage.get('carries'):assert previous[stage['carries']][team]==start,('Pontos mantidos divergem',team)
            rows.append([None,team,start,total,points])
        if out:
            assert set(out)=={r[1] for r in rows} and all(sum(r[4][i] is not None for r in rows)==12 for i in range(len(maps))),'Grupos da fase inconsistentes'
        # A fonte já traz os desempates: a ordem dela vale, desde que respeite os pontos.
        assert all(a[3]>=b[3] for a,b in zip(rows,rows[1:])),('Fonte fora de ordem',stage['id'])
        previous.setdefault(stage['id'].split('-')[0],{}).update({r[1]:r[3] for r in rows})
        base=dict(type='final' if official else 'standings',source='liquipedia-text',format='bracket',title=stage['title'],stageId=stage['id'],finished=True,preservePositions=True)
        if stage['unit']=='day':
            tables.append({**base,'drops':stage['drops'],'rounds':[f'Dia {x[0]}' for x in maps],'cols':['pos','teamOriginal','team',*(['headstart'] if stage.get('carries') else []),'total','results'],
                'rows':[[i,t,t,*([s] if stage.get('carries') else []),total,pts] for i,(_,t,s,total,pts) in enumerate(rows,1)]})
        else:
            tables.append({**base,'drops':len(maps),'mapCols':['n','map','date','vod'],'maps':maps,'cols':['pos','teamOriginal','team','headstart','finalPts','total','matches'],'matchCols':['match','total'],
                'rows':[[i,t,t,s,total-s,total,[[n,v] for n,v in enumerate(pts,1) if v is not None]] for i,(_,t,s,total,pts) in enumerate(rows,1)]})
    final=tables.pop();assert final['stageId']=='final'
    pool=next(t for t in ts if t.name=='TeamPrizePool');order=[]
    for k,v in pool.args.items():
        if k.isdigit():order+=[resolve(first(x,'Opponent').args['1']) for n,x in first(v,'Slot').args.items() if n.isdigit()]
    return tables,final,order

def finish(cfg,info,items,tables,final,order):
    assert order[:len(final['rows'])]==[r[2] for r in final['rows']] and len(set(order))==len(items),'Final diverge da colocação oficial'
    sdate=info.get('sdate') or info['date']
    rank={n:i for i,n in enumerate(order)};items.sort(key=lambda t:rank[t['n']])
    for a in cfg['awards']:assert any(t['n']==a['team'] and any(p['n']==a['player'] for p in t['p']) for t in items),('Premiado fora do elenco',a)
    return dict(schema=1,id=cfg['id'],name=cfg['name'],edition=cfg['edition'],year=sdate[:4],startDate=date(sdate),endDate=date(info.get('edate') or sdate),tier='B',region='BRASIL',status='OFICIAL',family='LBFF_SERIE_B',
        organizer=clean(info['organizer']),logo='lbff-serie-b/lbff-serie-b.webp',format=cfg['format'],sourceNotes=cfg['notes']+['Fonte: Liquipedia Free Fire (CC BY-SA 3.0).'],slotRules=cfg['slotRules'],
        confirmedLinksOnly=True,**({'qualifier':True} if cfg.get('qualifier') else {}),standings=tables,final=final,awards=cfg['awards'],teams=dict(type='teams',source='liquipedia-text',items=items))

def build():
    index=json.loads((ROOT/'novos-torneios/index.json').read_text());files={};entries=[]
    for cfg in json.loads((BASE/'manifest.json').read_text())['events']:
        d=compile_event(cfg);text=packed(d);file=d['id']+'.json';files['novos-torneios/'+file]=text
        entries.append({**{k:d[k] for k in ['id','name','year','edition','startDate','endDate','tier','region','status','logo','organizer','family']},'version':hashlib.sha256(text.encode()).hexdigest()[:12],
            'teamNames':[t['n'] for t in d['teams']['items']],'detailsFile':file,'summary':True,'champion':d['final']['rows'][0][2],'mvp':d['awards'][0]['player'] if d['awards'] else '','teamCount':len(d['teams']['items']),'awardCount':len(d['awards'])})
    index['serieBEntries']=entries;files['novos-torneios/index.json']=packed(index)
    files['player-data/titles-local.json']=json.dumps(titles([json.loads(v) for k,v in files.items() if k!='novos-torneios/index.json']),ensure_ascii=False,indent=2)+'\n';return files

def titles(events):
    """Título coletivo e MVP só de quem tem o perfil confirmado. As outras conquistas do arquivo ficam como estão."""
    data=json.loads((ROOT/'player-data/titles-local.json').read_text())
    for kind in ['collective','individual']:data[kind]=[x for x in data[kind] if not x['source'].startswith('lbff-serie-b-')]
    for d in events:
        if d.get('qualifier'):continue  # Vencer o Acesso dá vaga, não título.
        base=dict(event=d['name'],date=d['endDate'],source=d['id']+'.json');champion=d['final']['rows'][0][2]
        linked=lambda team:[p for t in d['teams']['items'] if t['n']==team for p in t['p'] if p.get('personId')]
        won=linked(champion)
        if won:data['collective'].append({**base,'type':'Campeão','team':champion,'players':[p['n'] for p in won],'playerIds':[p['personId'] for p in won]})
        for a in d['awards']:
            for p in linked(a['team']):
                if p['n']==a['player']:data['individual'].append({**base,'type':a['award'].split(' (')[0],'team':a['team'],'player':p['n'],'playerId':p['personId'],'playerAliases':[p['n']],'note':''})
    return data
if __name__=='__main__':
    for path,text in build().items():
        dest=ROOT/path
        if '--check' in sys.argv:
            if not dest.exists() or dest.read_text()!=text:raise SystemExit('Desatualizado: '+path)
        else:dest.write_text(text)
    print('Série B da LBFF em dia')
