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
MANIFEST=json.loads((BASE/'manifest.json').read_text())
PLACEMENT=[12,9,8,7,6,5,4,3,2,1,0,0]  # LBFF: pontos do 1º ao 12º; cada abate vale 1.
DETAILED=['match','placement','kills','placementPts','killPts','total']
MAPS={'Purgatory':'Purgatório','Nexterra':'Nova Terra'}
def key(v):
    v=str(v).upper().replace('Λ','A')
    return re.sub('[^A-Z0-9]','',unicodedata.normalize('NFD',v).encode('ascii','ignore').decode())
def packed(d):return json.dumps(d,ensure_ascii=False,separators=(',',':'))+'\n'

def staff_people():
    return {p['id'] for p in json.loads((ROOT/'functions/career-staff-history.json').read_text())['people']}

def compile_event(cfg):
    raw=re.sub(r'<!--.*?-->','',(BASE/'sources'/cfg['file']).read_text(),flags=re.S)
    ts=templates(raw);info=next(t for t in ts if t.name.lower()=='infobox league').args
    renames={key(k):v for k,v in {**MANIFEST['teamNames'],**cfg['teams']}.items()};names={};items=[];unused=set(cfg['people'])
    profiles=json.loads((ROOT/'player-data/routes.json').read_text())['routes']
    staff=staff_people()  # quem jogou e hoje tem perfil de comissão
    def link(who):  # a mesma pessoa pode constar como jogador e na comissão
        unused.discard(who);return cfg['people'].get(who)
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
            person=link(name+'|'+nick)
            if person:
                assert person in profiles or person in staff,('Perfil inexistente',person)
                row['personId']=person
            team['p'].append(row)
        for field in ['c','c2','t2c1']:
            nick=clean(p.get(field,''))
            if not nick:continue
            role='analyst' if 'Analyst' in str(p.get(field+'pos','')) else 'coach'
            row=dict(n=nick,f=clean(p.get(field+'flag','')),r=role,t='staff',l=clean(p.get(field+'link','')))
            person=link(name+'|'+nick)
            if person:
                assert person in profiles or person in staff,('Perfil inexistente',person)
                row['personId']=person
            team['s'].append(row)
        items.append(team)
    assert not unused,('Ligação sem jogador correspondente',unused)
    assert len(items)==integer(info['team_number']),'Quantidade de equipes diferente da informada'
    def resolve(v):
        k=key(clean(v));short=key(re.sub(r'\(.*?\)','',clean(v)))
        name=next((n for x in [k,short] for n in [names.get(x) or names.get(key(renames.get(x,'')))] if n),None)
        assert name,('Equipe sem elenco na fonte',v);return name
    if cfg.get('qualifier') and not cfg.get('stages'):tables=[];final,order=league_table(ts,resolve)
    else:tables,final,order=bracket_tables(cfg,ts,resolve)
    return finish(cfg,info,items,tables,final,order)

def league_table(ts,resolve):
    """Modelo antigo da fonte: uma tabela só, com os pontos de cada queda (Acesso)."""
    start=next(t for t in ts if t.name=='league standings start').args;maps=[]
    for n in range(1,int(start['rounds'])+1):
        q=first(start[f'details{n}'],'MatchSummary').args;label=clean(q.get('map',''));maps.append([n,MAPS.get(label,label),date(q['date']),clean(q.get('vod',''))])
    rows=[]
    for t in (t for t in ts if t.name in ['league standings slot','league standings slot2']):
        points=[[int(n or i),int(v)] for i,(n,v) in enumerate(re.findall(r'(?:R(\d+)|P)-(\d+)',t.args['results']),1)];name=resolve(t.args['team'])
        assert [n for n,_ in points]==[m[0] for m in maps],('Queda sem pontuação',name)
        rows.append([None,name,name,sum(v for _,v in points),points])
    order=official_order(ts,resolve);rows.sort(key=lambda r:order.index(r[1]))
    assert all(a[3]>=b[3] for a,b in zip(rows,rows[1:])),'Fonte fora de ordem'
    for i,r in enumerate(rows,1):r[0]=i
    if len(maps)==1:  # A fonte guarda só o total do dia, sem quedas.
        return dict(type='final',source='liquipedia-text',format='standings',title='Acesso',stageId='final',finished=True,preservePositions=True,
            cols=['pos','teamOriginal','team','total'],rows=[r[:4] for r in rows]),order
    return dict(type='final',source='liquipedia-text',format='bracket',title='Acesso',stageId='final',finished=True,preservePositions=True,drops=len(maps),mapCols=['n','map','date','vod'],maps=maps,
        cols=['pos','teamOriginal','team','total','matches'],matchCols=['match','total'],rows=rows),order

def official_order(ts,resolve):
    slots=[t for t in ts if t.name=='prize pool slot team']
    if slots:return [resolve(t.args['1']) for t in sorted(slots,key=lambda t:int(t.args['place']))]
    pool=next(t for t in ts if t.name=='TeamPrizePool');order=[]
    for k,v in pool.args.items():
        if k.isdigit():order+=[resolve(first(x,'Opponent').args['1']) for n,x in first(v,'Slot').args.items() if n.isdigit()]
    return order

def standings_table(stage,table,resolve,order):
    """FfaStandings: pontos por dia, ou colocação e abates somados, conforme stage['rounds']."""
    head=[resolve(t) for t in stage.get('headstart',[])];rows=[];official=stage['id']=='final'
    for v in (v for k,v in table.args.items() if k.isdigit()):
        q=first(v,'TeamOpponent').args;team=resolve(q['1']);points=[integer(q[f'r{n}']) for n in range(1,1+sum(bool(re.fullmatch(r'r\d+',k)) for k in q))]
        start=PLACEMENT[head.index(team)] if team in head else 0
        rows.append([team,start,sum(points),points])
    if stage.get('headstart'):assert set(head)<={r[0] for r in rows}
    if stage.get('daysPerTeam'):  # zero é dia em que o grupo não jogou
        for r in rows:
            r[3]=[p or None for p in r[3]]
            assert sum(p is not None for p in r[3])==(0 if r[0] in stage.get('disqualified',[]) else stage['daysPerTeam']),('Dias jogados não conferem',r[0])
    if official:rows.sort(key=lambda r:order.index(r[0]))
    else:rows.sort(key=lambda r:-r[2])
    assert all(a[2]>=b[2] for a,b in zip(rows,rows[1:])),('Fonte fora de ordem',stage['id'])
    if stage.get('headstartInPlacement'):
        for r in rows:r[3][0]-=r[1];assert r[3][0]>=0
        assert sum(r[3][0] for r in rows)==sum(PLACEMENT)*stage['drops'],'Pontos de colocação não fecham com as quedas'
    names=stage.get('rounds') or [];names=[f'Dia {n}' for n in range(1,len(rows[0][3])+1)] if names=='days' else names
    cols=['pos','teamOriginal','team',*(['headstart'] if head else []),'total',*(['results'] if names else [])]
    return dict(type='final' if official else 'standings',source='liquipedia-text',format='standings',title=stage['title'],stageId=stage['id'],finished=True,preservePositions=True,
        **({'drops':stage['drops']} if stage.get('drops') else {}),**({'rounds':names} if names else {}),cols=cols,
        rows=[[i,t,t,*([s] if head else []),total,*([pts] if names else [])] for i,(t,s,total,pts) in enumerate(rows,1)])

def bracket_tables(cfg,ts,resolve):
    order=official_order(ts,resolve);ffa={clean(t.args['title']):t for t in ts if t.name=='FfaStandings'};matches={}
    for b in (t for t in ts if t.name=='Bracket'):
        for field,value in b.args.items():
            if re.fullmatch(r'R\d+M\d+',field):matches[clean(b.args.get(field+'header','')) or 'Final']=first(value,'Match').args
    assert {*matches,*ffa}=={s['header'] for s in cfg['stages']},('Fases não mapeadas',{*matches,*ffa})
    tables=[];previous={}
    for stage in cfg['stages']:
        if stage['header'] in ffa:tables.append(standings_table(stage,ffa[stage['header']],resolve,order));continue
        m=matches[stage['header']];maps=[]
        for n in range(1,1+sum(bool(re.fullmatch(r'map\d+',k)) for k in m)):
            q=first(m[f'map{n}'],'Map').args;label=clean(q.get('map',''));maps.append([n,MAPS.get(label,label),date(q.get('date','')),clean(q.get('vod',''))])
        out={}
        for team_names,drops in zip(stage.get('groups',[]),stage.get('sitsOut',[])):
            for team in team_names:out[resolve(team)]=set(drops)
        rows=[];official=stage['id']=='final';detailed={}
        if m.get('p1'):assert [integer(m[f'p{n}']) for n in range(1,13)]==PLACEMENT and integer(m['p_kill'])==1,'Pontuação por colocação diferente'
        for n in range(1,1+sum(bool(re.fullmatch(r'opponent\d+',k)) for k in m)):
            q=first(m[f'opponent{n}'],'TeamOpponent').args;team=resolve(q['1']);start=integer(q.get('startingpoints') or q.get('p1changes') or '0');points=[]
            for number,*_ in maps:
                ms=first(q[f'm{number}'],'MS').args
                if 'p' in ms:value=integer(ms['p'])
                else:
                    place,kills=integer(ms['1']),integer(ms['2']);value=PLACEMENT[place-1]+kills
                    detailed.setdefault(team,[]).append([number,place,kills,PLACEMENT[place-1],kills,value])
                assert value is not None,('Pontuação ausente',team,number)
                if number in out.get(team,()):
                    assert value==0,('Equipe de fora com pontos',team,number);value=None
                points.append(value)
            total=start+sum(v or 0 for v in points)
            if stage.get('carries'):assert previous[stage['carries']][team]==start,('Pontos mantidos divergem',team)
            rows.append([None,team,start,total,points])
        if stage.get('daysPerTeam'):  # zero é dia em que o grupo não jogou
            for r in rows:
                r[4]=[p or None for p in r[4]];assert sum(p is not None for p in r[4])==stage['daysPerTeam'],('Dias jogados não conferem',r[1])
        if detailed:
            assert all(sorted(x[i][1] for x in detailed.values())==list(range(1,13)) for i in range(len(maps))),'Colocações repetidas numa queda'
            if official:rows.sort(key=lambda r:order.index(r[1]))
        if out:
            assert set(out)=={r[1] for r in rows} and all(sum(r[4][i] is not None for r in rows)==12 for i in range(len(maps))),'Grupos da fase inconsistentes'
        # A fonte já traz os desempates: a ordem dela vale, desde que respeite os pontos.
        assert all(a[3]>=b[3] for a,b in zip(rows,rows[1:])),('Fonte fora de ordem',stage['id'])
        previous.setdefault(stage['id'].split('-')[0],{}).update({r[1]:r[3] for r in rows})
        base=dict(type='final' if official else 'standings',source='liquipedia-text',format='bracket',title=stage['title'],stageId=stage['id'],finished=True,preservePositions=True)
        if stage['unit']=='day':
            tables.append({**base,'drops':stage['drops'],'rounds':[f'Dia {x[0]}' for x in maps],'cols':['pos','teamOriginal','team',*(['headstart'] if stage.get('carries') else []),'total','results'],
                'rows':[[i,t,t,*([s] if stage.get('carries') else []),total,pts] for i,(_,t,s,total,pts) in enumerate(rows,1)]})
        elif detailed:
            sums=lambda t,i:sum(x[i] for x in detailed[t])
            tables.append({**base,'drops':len(maps),'killPoint':1,'placementPoints':{str(n):p for n,p in enumerate(PLACEMENT,1)},'mapCols':['n','map','date','vod'],'maps':maps,
                'cols':['pos','teamOriginal','team','headstart','kills','placementPts','killPts','finalPts','total','matches'],'matchCols':DETAILED,
                'rows':[[i,t,t,s,sums(t,2),sums(t,3),sums(t,4),total-s,total,detailed[t]] for i,(_,t,s,total,pts) in enumerate(rows,1)]})
        else:
            tables.append({**base,'drops':len(maps),'mapCols':['n','map','date','vod'],'maps':maps,'cols':['pos','teamOriginal','team','headstart','finalPts','total','matches'],'matchCols':['match','total'],
                'rows':[[i,t,t,s,total-s,total,[[n,v] for n,v in enumerate(pts,1) if v is not None]] for i,(_,t,s,total,pts) in enumerate(rows,1)]})
    final=tables.pop();assert final['stageId']=='final'
    return tables,final,order

def finish(cfg,info,items,tables,final,order):
    assert order[:len(final['rows'])]==[r[2] for r in final['rows']] and len(set(order))==len(items),'Final diverge da colocação oficial'
    sdate=info.get('sdate') or info['date']
    rank={n:i for i,n in enumerate(order)};items.sort(key=lambda t:rank[t['n']])
    for a in cfg['awards']:assert any(t['n']==a['team'] and any(p['n']==a['player'] for p in t['p']) for t in items),('Premiado fora do elenco',a)
    return dict(schema=1,id=cfg['id'],name=cfg['name'],edition=cfg['edition'],year=sdate[:4],startDate=date(sdate),endDate=date(info.get('edate') or sdate),tier='B',region='BRASIL',status='OFICIAL',family='LBFF_SERIE_B',
        organizer=clean(info['organizer']),logo='lbff-serie-b/lbff-serie-b.webp',format=cfg['format'],sourceNotes=cfg['notes']+['Fonte: Liquipedia Free Fire (CC BY-SA 3.0).'],slotRules=cfg['slotRules'],
        confirmedLinksOnly=True,**({'qualifier':True} if cfg.get('qualifier') else {}),standings=tables,final=final,awards=cfg['awards'],**({'disqualifiedTeams':cfg['disqualifiedTeams']} if cfg.get('disqualifiedTeams') else {}),teams=dict(type='teams',source='liquipedia-text',items=items))

def build():
    index=json.loads((ROOT/'novos-torneios/index.json').read_text());files={};entries=[]
    for cfg in MANIFEST['events']:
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
