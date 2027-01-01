"""Авторские сценарии. В отдельном поле строки — две реплики диктора, разделены ~."""
from pathlib import Path
from dataclasses import dataclass
import re, json
ROOT=Path(__file__).resolve().parents[2]
STORE=ROOT/'public'/'course-media'
FPS=24
RATE=22050
@dataclass
class Stage:
    title:str
    equation:str
    note:str
    says:list[str]
@dataclass
class Film:
    course:str
    lesson:str
    slug:str
    title:str
    stages:list[Stage]
    @property
    def id(self):return self.course+'-'+self.slug
    @property
    def transcript(self):return '\n\n'.join(' '.join(t.says) for t in self.stages)
def get():
    films=[]
    lessons={c:{l['id'] for w in json.loads((ROOT/'content'/c/'course.json').read_text(encoding='utf-8'))['weeks'] for l in w['lessons']} for c in ('oge','base','profile')}
    for block in (Path(__file__).with_name('stories.txt')).read_text(encoding='utf-8').strip().split('\n\n'):
        rec,*rows=block.strip().splitlines();course,lesson,slug,title=rec[1:].split('|')
        assert lesson in lessons[course],(course,lesson)
        assert len(rows)==6 and re.fullmatch('[a-z0-9-]+',slug)
        stages=[]
        for row in rows:
            h,formula,note,says=row.split('|');speeches=says.split('~');assert len(speeches)==2
            stages.append(Stage(h,formula,note,speeches))
        films.append(Film(course,lesson,slug,title,stages))
    assert len(set(m.id for m in films))==len(films)
    return films
