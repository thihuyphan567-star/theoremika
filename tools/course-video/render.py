"""Render Russian micro-lessons, subtitles, poster frames and a single offline catalog."""
from stories import *
from plots import *
from functools import lru_cache
import wave,os,sys,subprocess,io,textwrap,math,time
from concurrent.futures import ProcessPoolExecutor
def cues_for(text,start,end):
    # Split long utterances at visible clause or word boundaries while preserving every word.
    n=math.ceil(len(text)/69)
    words=text.split();units=[]
    for j in range(n-1):
        wanted=len(' '.join(words))/(n-j)
        c=min(range(1,len(words)),key=lambda x:abs(len(' '.join(words[:x]))-wanted)-(8 if words[x-1].endswith((',', '.',':','?')) else 0))
        units.append(' '.join(words[:c]));words=words[c:]
    units.append(' '.join(words));size=sum(len(s) for s in units);part=0
    for s in units:
        b=start+(end-start)*part/size;part+=len(s)
        e=start+(end-start)*part/size
        yield b,e,'\n'.join(textwrap.wrap(s,38,break_long_words=False,break_on_hyphens=False))
def timecode(t):
    ms=round(t*1000);sec,ms=divmod(ms,1000);m,sec=divmod(sec,60)
    return '00:%02d:%02d.%03d'%(m,sec,ms)
def write_vtt(meta,path):
    lines=['WEBVTT','']
    for part in meta['cues']:
        for b,e,s in cues_for(part['text'],part['start'],part['end']):
            lines += [timecode(b)+' --> '+timecode(e),s,'']
    path.write_text('\n'.join(lines)+'\n',encoding='utf-8')
def jpeg(im):
    stream=io.BytesIO();im.save(stream,'JPEG',quality=96,subsampling=0);return stream.getvalue()
def layout(film,i,amount=1):
    return frame(board(film,i),diagram(film.slug,i,amount).finish(),i,amount)
def write_film(arg):
    film,stash=arg
    tick=time.monotonic();slug=film.slug; stem=film.id
    meta=json.loads((stash/(stem+'.json')).read_text(encoding='utf-8'))
    wavpath=stash/(stem+'.wav')
    target=STORE/(stem+'.mp4')
    tmp=stash/(stem+'.part.mp4')
    chap=meta['chapters'];starts=[s['frame'] for s in chap]+[meta['total']]
    cmd=['ffmpeg','-hide_banner','-loglevel','error','-y','-threads','1','-f','image2pipe','-c:v','mjpeg','-framerate',str(FPS),'-i','pipe:0','-i',str(wavpath),'-filter_threads','1','-map','0:v:0','-map','1:a:0','-c:v','libx264','-preset','veryfast','-threads','2','-crf','19','-vf','scale=out_color_matrix=bt709:out_range=tv,format=yuv420p','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-c:a','aac','-af','highpass=f=60,loudnorm=I=-17:LRA=8:TP=-2','-b:a','64k','-ar','24000','-ac','1','-metadata','title='+film.title,'-metadata','artist=Теоремика','-metadata:s:a:0','language=rus','-movflags','+faststart',str(tmp)]
    try:
        proc=subprocess.Popen(cmd,stdin=subprocess.PIPE)
        for i in range(6):
            b=board(film,i);n=starts[i+1]-starts[i]
            last=-1;im=None
            for j in range(n):
                f=j/n
                motion=ease((f-.065)/.49)
                if motion!=last:
                    last=motion;im=frame(b,diagram(slug,i,motion).finish(),i,f)
                elif j%5==0:
                    x=51+i*198;ImageDraw.Draw(im).rounded_rectangle((x,160,x+round(186*f),166),3,INK)
                else:
                    proc.stdin.write(raw);continue
                raw=jpeg(im);proc.stdin.write(raw)
            if i==3:im.save(str(STORE/(stem+'.jpg')),quality=91,subsampling=0,optimize=True)
        proc.stdin.close();err=proc.wait()
        if err:raise RuntimeError('ffmpeg failed '+stem)
        import shutil;shutil.copyfile(tmp,target);tmp.unlink()
        write_vtt(meta,STORE/(stem+'.vtt'))
        print(stem,round(time.monotonic()-tick,2),round(target.stat().st_size/1024),'KiB',flush=True)
    finally:
        if 'proc' in locals() and proc.poll() is None:proc.kill();proc.wait()
def manifest(stash):
    entries=[]
    checks={}
    for line in (Path(__file__).with_name('checks.txt')).read_text(encoding='utf-8').splitlines():
        slug,q,a,e=line.split('|')
        assert slug not in checks
        checks[slug]={'question':q,'answer':a,'explanation':e}
    assert set(checks)=={film.slug for film in get()}
    for film in get():
        id=film.id
        if not (STORE/(id+'.mp4')).exists():continue
        meta=json.loads((stash/(id+'.json')).read_text(encoding='utf-8'))
        p='/course-media/'+id
        entries.append(dict(id=id,courseId=film.course,lessonId=film.lesson,title=film.title,check=checks[film.slug],duration=round(meta['total']/FPS,3),src=p+'.mp4',poster=p+'.jpg',captions=p+'.vtt',transcript=film.transcript,chapters=[{'start':round(t['start'],3),'title':stage.title} for t,stage in zip(meta['chapters'],film.stages)]))
    p=STORE/'manifest.json'
    p.write_text(json.dumps({'version':1,'items':entries},ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    print('Manifest:',len(entries),'films,',round(sum(e['duration'] for e in entries),2),'seconds')
def contact(films,stash):
    for f in films:
        overview=Image.new('RGB',(1408,1194),'#E3E9F1')
        for i in range(6):
            im=layout(f,i)
            overview.paste(im.resize((696,391),Image.Resampling.LANCZOS),(i%2*704,i//2*398))
        overview.save(stash/(f.slug+'.jpg'),quality=92)
if __name__=='__main__':
    action=sys.argv[1]
    stash=Path(sys.argv[2]).absolute();stash.mkdir(exist_ok=True,parents=True)
    select=sys.argv[3:];films=[f for f in get() if not select or f.slug in select]
    if action=='render':
        with ProcessPoolExecutor(max_workers=int(os.environ.get('RENDER_JOBS','2'))) as pool:
            list(pool.map(write_film,[(f,stash) for f in films]))
        manifest(stash)
    elif action=='preview':contact(films,stash)
    elif action=='manifest':manifest(stash)
    else:raise ValueError(action)
