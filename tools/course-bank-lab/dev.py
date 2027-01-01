"""Проверка одной дисциплины или половины профиля без перезаписи course.json."""
from run import *
p=argparse.ArgumentParser()
p.add_argument('course',choices=tuple(BASELINE)); p.add_argument('--side',choices=['1','2'])
p.add_argument('--check',action='store_true')
args=p.parse_args()
name=args.course
c=reset(json.loads((ROOT/'content'/name/'course.json').read_text(encoding='utf8')))
v=Vault(c)
if args.side:
    assert name=='profile'
    subset=list(v.skills)[:14] if args.side=='1' else list(v.skills)[14:]
    v.skills={s:v.skills[s] for s in subset}
if args.side!='2': importlib.import_module(name+'_lab').populate(v)
if name=='profile' and args.side!='1':importlib.import_module('profile_advanced').build(v)
print(name, len(v.new),'new questions',len(v.refs),'skills') 
bykey={}
for t in v.new:
    if t['familyId'] in bykey:continue
    bykey[t['familyId']]=t['prompt']
    print(t['familyId'][2:], ' '.join(re.findall(r'[0-9]+',t['prompt'])))
v.package()
print('Total tasks:', len(c['tasks']), 'sets:',len(c['sets']))
if args.check:compare(c,partial=bool(args.side))

