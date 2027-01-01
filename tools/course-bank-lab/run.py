"""Проверка или восстановление учебного резерва. Python >= 3.10, стандартная библиотека."""
from core import *
import importlib, argparse, tempfile, subprocess, sys, shutil, math

if not __debug__:
    raise RuntimeError("Проверки требуют Python без -O и PYTHONOPTIMIZE.")

def compare(c,partial=False):
    name=c['id']
    qa=importlib.import_module('check_'+name)
    unique=set()
    by_id={x['id']:x for x in c['tasks']}
    refs=Counter(t for s in c['sets']for t in s['taskIds'])
    seen=Counter()
    families=defaultdict(set)
    keys=defaultdict(set)
    variants=defaultdict(set)
    unique_ids=set() 
    skills={s['id'] for s in c['skills']}
    for q in c['tasks']:
        text=norm(q['prompt'])
        assert text not in unique,(name,q['id'],text)
        unique.add(text)
        if not q['id'].startswith('x41-'):continue
        assert refs[q['id']]==1
        assert q['familyId'].startswith('x-')
        assert len(q['skillIds'])==1 and q['skillIds'][0] in skills
        assert q['id']=='x41-'+sha256((name+'@'+text).encode('utf-8')).hexdigest()[:16]
        assert q['id'] not in unique_ids
        unique_ids.add(q['id'])
        families[q['skillIds'][0]].add(q['familyId'])
        variants[q['familyId']].add(q['id'])
        if q.get('answers'):keys[q['familyId']].add(q['answers'][0])
        for k in ('prompt','hint','solution'):
            assert q[k].count('$')%2==0 and not re.search(r'[\x00-\x08\x0b\x0c\x0e-\x1f]',q[k]),(q['id'],q[k])
        f=q['familyId'][2:]
        nums=[int(x)for x in re.findall('[0-9]+',q['prompt'])]
        try:
            if q['type']=='written':
                assert not q.get('answers') and [e['points']for e in q['rubric']]==list(range(q['points']+1))
                qa.proof(f,nums,q)
            else:
                x=qa.key(f,nums,q)
                y=q['answers'][0] if q['type']=='digits' else F(q['answers'][0])
                assert (math.isclose(x,y,rel_tol=0,abs_tol=1e-8) if isinstance(x,float)else x==y), (x,y)
        except Exception:
            print(name,f,nums,q)
            raise
        seen[q['type']]+=1
    assert len(by_id)==len(c['tasks']) and set(refs)==set(by_id)
    if not partial:assert set(families)==skills,(name,skills.difference(families))
    for sid,methods in families.items():assert len(methods)>=2,(sid,methods)
    for f,items in variants.items():assert len(items)>=6,(f,len(items))
    for f,answers in keys.items():assert len(answers)>=3,(f,answers)
    assert len({s['id'] for s in c['sets']})==len(c['sets'])
    first={}
    for s in c['sets']:
        if s['id'].startswith('bank-x-') and s['id'].endswith('-1'):
            first[by_id[s['taskIds'][0]]['skillIds'][0]]=s['week']
    assert set(first)==set(families)
    linked=Counter(s for w in c['weeks']for s in w['setIds'])
    lessons={s for w in c['weeks'] for l in w['lessons'] for s in l['setIds']}
    tracks=defaultdict(list)
    mocks=[]
    common={}
    for s in c['sets']:
        ident=s['id']
        managed=ident.startswith(('bank-x-','route-x-'))
        if not s.get('replaces'):assert all((tid in unique_ids)==managed for tid in s['taskIds']),ident
        if managed:
            assert linked[ident]==1 and ident in c['weeks'][s['week']-1]['setIds']
            assert ident not in lessons
            assert all(first[by_id[tid]['skillIds'][0]]<=s['week'] for tid in s['taskIds'] if tid in unique_ids),ident
        if s.get('track'):
            assert s['role']=='optional'
            tracks[s['week']].append(s['track'])
        if s['kind']=='homework' and s['role']=='required':
            common[s['week']]=s['estimated_min']
        if s['kind']=='mock':
            assert s['role']=='required' and s['variant_group']=='exam-2027'
            mocks.append(s.get('variant'))
        if s['id'].startswith('bank-x-'):
            assert s['role']=='optional' and s['kind']=='practice' and s['usage']=='reserve'
            assert len({by_id[t]['familyId'] for t in s['taskIds']})>=2
        if s['id'].startswith('route-x-'):
            assert s['role']=='optional' and s['track'] in {'basic','regular','more'}
            new=[by_id[k] for k in s['taskIds'] if k in unique_ids]
            assert s['kind']=='homework' and 2<=len(new)<=3 and 0<sum(map(weight,new))<=30
            if s.get('replaces'):
                core=next(base for base in c['sets'] if base['id']==s['replaces'])
                assert core['week']==s['week'] and core['role']=='required' and core['kind']=='homework'
                assert s['estimated_min']==core['durationMinutes']
                orig=set(core['taskIds']);current=set(s['taskIds'])
                assert {k for k in orig if by_id[k]['type']=='written'}<=current
                assert {sid for k in orig for sid in by_id[k]['skillIds']}<={sid for k in current for sid in by_id[k]['skillIds']}
                assert current-unique_ids<=orig
                assert sum(weight(by_id[k]) for k in current)<=s['estimated_min']
                assert sum(map(weight,new))*sum(weight(by_id[k]) for k in orig)<=core['durationMinutes']*sum(weight(by_id[k]) for k in orig-current)
        assert s['role'] in {'required','optional'} and isinstance(s['estimated_min'],int) and s['estimated_min']>=1
    assert sorted(mocks)==['A','C','D']
    assert set(tracks)==set(common).difference({1} if name!='profile' else set())
    assert all(sorted(v)==['basic','more','regular'] for v in tracks.values())
    for s in c['sets']:
        if s['id'].startswith('route-x-'):
            assert s['estimated_min']<=common[s['week']]
    print(name,'Всего:',len(c['tasks']),'условий,',len(c['sets']),'наборов;',len(set(t['familyId'] for t in c['tasks'])),'семейств. Новый резерв:',dict(seen),flush=True)

def extend(c):
    name=c['id']
    v=Vault(reset(c))
    lesson=importlib.import_module(name+'_lab')
    lesson.populate(v)
    if name=='profile':importlib.import_module('profile_advanced').build(v)
    return v.package(getattr(lesson,'WHEN',{}))

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--course',choices=tuple(BASELINE),action='append')
    parser.add_argument('--write',action='store_true',help='Заново сформировать дополнительную часть поверх текущих материалов')
    parser.add_argument('--rebuild',action='store_true',help='Временная пересборка курсов 4.0 с их исходными проверками и сравнением итогового JSON')
    arg=parser.parse_args()
    for name in (arg.course or BASELINE):
        folder=ROOT/'content'/name
        c=json.loads((folder/'course.json').read_text(encoding='utf8'))
        rebuilt=extend(json.loads(json.dumps(c)))
        if arg.write:
            compare(rebuilt)
            c=rebuilt
        else:
            assert rebuilt==c,('Обновите расширение командой с --write или проверьте расхождение',name)
            compare(c)
        if arg.rebuild:
            with tempfile.TemporaryDirectory() as work:
                tmp=Path(work)/name
                shutil.copytree(folder,tmp,ignore=shutil.ignore_patterns('*.json','*.pyc','__pycache__'))
                check=['qa.py'] if name=='base' else ['verify.py']+(['verify_geometry.py'] if name=='profile' else [])
                for script in ['build.py',*check]:
                    subprocess.run([sys.executable,'-B',script],cwd=tmp,check=True)
                baseline=json.loads((tmp/'course.json').read_text(encoding='utf8'))
                assert (len(baseline['tasks']),len(baseline['sets']))==BASELINE[name]
                expected=extend(baseline)
                assert c==expected,(name,'Различие с полной пересборкой. Исходные модули 4.0 или данные были изменены.')
                print(name, 'Оригинал 4.0 проверен; полная пересборка совпадает.')
        if arg.write:store(c)
if __name__=='__main__':main()

