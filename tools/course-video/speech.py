"""Local speech synthesis. Requires piper-tts, the CC0-dataset dmitri-medium model and .json alongside it."""
from stories import *
from piper_tts import PiperVoice, SynthesisConfig
import hashlib, sys, wave, os, math
def key(text):
    return hashlib.sha256(text.encode()).hexdigest()[:20]
def synth(folder,model,select):
    v=PiperVoice.load(model)
    config=SynthesisConfig(length_scale=1.145,noise_scale=.40,noise_w_scale=.29,volume=.87,sentence_silence=.15)
    for film in get():
        if select and film.slug not in select: continue
        chunks=[];markers=[];subs=[]
        def position():return sum(len(b) for b in chunks)//2
        def pad(s):chunks.append(b'\x00\x00'*int(s*RATE))
        for i,stage in enumerate(film.stages):
            start=math.ceil(position()*FPS/RATE)
            markers.append({'start':start/FPS,'title':stage.title,'frame':start})
            pad(.3)
            for x in stage.says:
                cache=folder/(key(x)+'.raw')
                if not cache.exists():
                    glyphs=list(v.synthesize(x,syn_config=config))
                    assert all(g.sample_rate==RATE and g.sample_width==2 and g.sample_channels==1 for g in glyphs)
                    cache.write_bytes(b''.join(g.audio_int16_bytes for g in glyphs))
                segment=cache.read_bytes()
                if len(segment)<RATE*.8:raise ValueError(x)
                s=position()/RATE
                chunks.append(segment)
                e=position()/RATE
                subs.append({'text':x,'start':s,'end':e})
                pad(.2)
            pad(1.65 if i==4 else .6)
        total=math.ceil(position()*FPS/RATE)
        chunks.append(b'\x00\x00'*max(0,round(total*RATE/FPS)-position()))
        with wave.open(str(folder/(film.id+'.wav')),'wb') as w:
            w.setparams((1,2,RATE,0,'NONE','not compressed'));w.writeframes(b''.join(chunks))
        (folder/(film.id+'.json')).write_text(json.dumps({'total':total,'cues':subs,'chapters':markers},ensure_ascii=False),encoding='utf-8')
        print(film.id,round(total/FPS,2),'seconds',flush=True)
if __name__=='__main__':
    folder=Path(sys.argv[1]);folder.mkdir(exist_ok=True,parents=True)
    synth(folder,sys.argv[2],sys.argv[3:])
