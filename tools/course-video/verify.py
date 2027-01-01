"""Portable offline QA: validate content and self-check keys, actual tracks, WebVTT and MP4 decoding.
Run with: python3 tools/course-video/verify.py [--full] [--proofs /tmp/video-checks]
"""
import argparse, json, math, os, re, subprocess, sys, struct
from array import array
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from statistics import mean
from stories import *
def verify_answers():
    # Independent calculations for the separate transfer checks attached to the films.
    return {
        'grid':5*2*3**2, 'square':-math.sqrt(64), 'height':42*2/12, 'circle':(360-124)/2,
        'signs':sum(1 for n in range(-100,101) if n!=-2 and (n-4)/(n+2)<=0),
        'hole':-3-3, 'series':sum(80+20*n for n in range(5)), 'discount':2700/(1-.25),
        'mixture':150*12/(150+75), 'slope': (2-5)/(4-(-2)), 'tank': 5*2+2*5*3+2*2*3,
        'tariffs': 90/(11-6), 'volume': 3/2, 'speed': 48/(24/12+24/8),
        'digits':next(k for k in range(10,100) if k%4==0 and k//10+k%10==10),
        'packs':math.ceil(41/8)*390, 'absolute':math.sqrt((3-7)**2)-math.sqrt((2-5)**2),
        'power':sum(n for n in range(-10,11) if 4**n-6*2**n+8==0), 'tangent':(1-7)/(5-1),
        'integral': 8+3-7, 'tree': 4/5*1/4 + 1/5*4/4, 'parameter':min((x+3)**2+2 for x in range(-9,9)),
        'trig':sum(1 for k in range(19) if math.isclose(math.sin(math.pi*k/6),-.5)),
        'loan': 80000*.15 + 40000*.15
    }
def example_checks():
    # Numeric facts referenced by the worked examples; catch sign/scale mistakes.
    assert 4*3*2**2==48 and 4*3*3**2==108
    assert (-5)**2==5**2==25 and math.sqrt(25)==5
    assert (8*5/2,8*3/2)==(20,12)
    assert 100/2==50 and (360-100)/2==130
    assert all(((x-2)/(x+1)>=0)==(x<-1 or x>=2) for x in [-2,0,1,2,3])
    assert (2**2-1)/(2-1)==3 and 1+1==2
    assert sum(100+50*n for n in range(6))==1350
    assert 2400/.8==3000 and 2400*1.25==3000
    assert 200*.15/300==.1 and 200*.15/600==.05
    assert (4-1)/(8-2)==.5
    assert 4*3*5==60 and 4*3+2*5*(4+3)==82
    assert 120+8*20==14*20==280 and 14*30-120-8*30==60
    assert 2**3==8 and 2*2*.25==1
    assert 120/(60/30+60/60)==40 and (60+30)/2==45
    assert [n for n in range(10,100) if n%4==0 and n%10+n//10==11]==[56,92]
    assert math.ceil(26/6)*420==2100 and math.ceil(24/6)==4
    assert all(math.sqrt((x-2)**2)==2-x for x in range(-5,2))
    assert [x for x in range(-9,10) if 4**x-5*2**x+4==0]==[0,2]
    assert ((1+.5)**2-1)/.5==2.5
    assert 5+4*3/2-2*2/2==9
    assert math.isclose(3/5*2/4+2/5*3/4,3/5)
    assert all((n-1)**2-1==3 for n in (-1,3))
    assert [k for k in range(19) if math.isclose(math.sin(math.pi*k/6),.5)]==[1,5,13,17]
    assert 60+55-100==15
def ts(s):
    h,m,q=s.split(':');return float(h)*3600+float(m)*60+float(q)
def normalize(s):return ' '.join(s.split())
def check(f,item,full,proofs):
    assert item['courseId']==f.course and item['lessonId']==f.lesson
    assert item['title']==f.title and item['transcript']==f.transcript
    assert len(item['chapters'])==6 and item['chapters'][0]['start']==0
    assert all(x['title']==y.title for x,y in zip(item['chapters'],f.stages))
    c=item['check']; assert c['question'] and c['explanation'] and math.isclose(float(c['answer'].replace('−','-').replace(',','.')),verify_answers()[f.slug])
    paths={}
    for k,extension in [('src','mp4'),('poster','jpg'),('captions','vtt')]:
        assert item[k]=='/course-media/'+f.id+'.'+extension
        paths[k]=STORE/(f.id+'.'+extension)
        assert paths[k].exists() and paths[k].stat().st_size>=500
    movie=paths['src']
    buf=movie.read_bytes()
    assert 0<buf.index(b'moov')<buf.index(b'mdat')
    report=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_streams','-of','json',str(movie)]))
    v,a=report['streams'];assert v['codec_name']=='h264' and a['codec_name']=='aac'
    assert v['width']==1280 and v['height']==720 and v['pix_fmt']=='yuv420p' and v['avg_frame_rate']=='24/1'
    assert a['channels']==1 and a['tags']['language']=='rus'
    duration=int(v['nb_frames'])/24;assert abs(duration-item['duration'])<=.001 and abs(duration-float(a['duration']))<.14
    text=paths['captions'].read_text(encoding='utf-8')
    assert text.startswith('WEBVTT\n\n')
    captions=[]
    for block in text.strip().split('\n\n')[1:]:
        time,*content=block.splitlines();s,e=map(ts,time.split(' --> '))
        assert content and 0<=s<e<=duration and (not captions or s>=captions[-1][1])
        captions.append((s,e,' '.join(content)))
    assert normalize(' '.join(t[2] for t in captions))==normalize(item['transcript'])
    times=[x['start'] for x in item['chapters']]+[duration]
    for i,stage in enumerate(f.stages):
        assert times[i+1]-times[i]>4
        stage_subtitles=[c[2] for c in captions if times[i]<=c[0]<times[i+1]]
        assert normalize(' '.join(stage_subtitles))==normalize(' '.join(stage.says))
    if full:
        # Decode entire H.264 and AAC tracks, output one late frame per chapter for manual review.
        stamps=[round((times[i]+.73*(times[i+1]-times[i]))*24) for i in range(6)]
        selector='select='+'+'.join('eq(n\\,'+str(q)+')' for q in stamps)+',scale=384:216'
        pics=subprocess.check_output(['ffmpeg','-hide_banner','-xerror','-v','error','-threads','2','-i',str(movie),'-an','-filter_threads','1','-vf',selector,'-fps_mode','passthrough','-pix_fmt','rgb24','-f','rawvideo','-'])
        size=384*216*3;assert len(pics)==size*6
        if proofs:
            from PIL import Image
            story=Image.new('RGB',(3*386,2*218),'#CBD5E1')
            for n in range(6):
                story.paste(Image.frombytes('RGB',(384,216),pics[n*size:(n+1)*size]),((n%3)*386,(n//3)*218))
            story.save(proofs/(f.id+'.jpg'),quality=92)
        audio=subprocess.check_output(['ffmpeg','-hide_banner','-xerror','-v','error','-threads','1','-i',str(movie),'-vn','-ar','8000','-ac','1','-f','s16le','-'])
        samples=array('h',audio)
        if sys.byteorder!='little':samples.byteswap()
        for start,end,_ in captions:
            section=samples[int(8000*start):int(8000*end)]
            assert section and max(map(abs,section))>200, (f.id,start,'caption over silence')
    return duration,len(captions),movie.stat().st_size
def main():
    arg=argparse.ArgumentParser()
    arg.add_argument('--proofs',type=Path);arg.add_argument('--full',action='store_true')
    args=arg.parse_args()
    if args.proofs:args.proofs.mkdir(parents=True,exist_ok=True)
    example_checks()
    manifest=json.loads((STORE/'manifest.json').read_text(encoding='utf-8'))
    assert manifest['version']==1;items=manifest['items'];films=get()
    by_id={x['id']:x for x in items}
    assert len(items)==len(by_id)==len(films) and set(by_id)=={f.id for f in films}
    with ThreadPoolExecutor(max_workers=2) as pool:
        stats=list(pool.map(lambda f:check(f,by_id[f.id],args.full,args.proofs),films))
    print('OK:',len(films),'films,',len(films)*6,'chapters,',sum(s[1] for s in stats),'WebVTT cues,',round(sum(t[0] for t in stats),2),'seconds,',sum(t[2] for t in stats),'MP4 bytes.', 'Full audio and video decode OK.' if args.full else '')
if __name__=='__main__':main()
