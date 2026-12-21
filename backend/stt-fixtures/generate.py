import os, subprocess, wave, array, math, random, json, gzip, struct, tempfile
from pathlib import Path
out=Path(__file__).resolve().parent
env=dict(os.environ)
exe=os.environ.get('ESPEAK_NG','espeak-ng')
path=os.environ.get('ESPEAK_DATA_PARENT')
flags=['--path='+path] if path else []
def segment(lang, text):
    with tempfile.TemporaryDirectory() as d:
        wav=d+'/part.wav'
        subprocess.run([exe,*flags,'-v',lang+'+m3','-s','165','-w',wav,text],env=env,check=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
        raw=subprocess.check_output(['ffmpeg','-hide_banner','-loglevel','error','-i',wav,'-f','s16le','-ac','1','-ar','16000','-'])
    samples=array.array('h');samples.frombytes(raw)
    active=[i for i,v in enumerate(samples) if abs(v)>180]
    if active: samples=samples[max(0,active[0]-400):min(len(samples),active[-1]+401)]
    return list(samples)
def sentence(parts):
    audio=[]
    for lang,text in parts:
        if audio: audio.extend([0]*960)
        audio.extend(segment(lang,text))
    return [0]*1600+audio+[0]*3200
def encode(samples):
    import io
    buf=io.BytesIO()
    with wave.open(buf,'wb') as w: w.setnchannels(1);w.setsampwidth(2);w.setframerate(16000);w.writeframes(struct.pack('<'+'h'*len(samples),*samples))
    return buf.getvalue()
short=sentence([('ru','Что такое'),('en-us','LEFT JOIN'),('ru','в'),('en-us','SQL')])
mixed=sentence([('ru','Как связать'),('en-us','PostgreSQL'),('ru','с'),('en-us','Python'),('ru','и проверить'),('en-us','REST API'),('ru','в'),('en-us','Docker')])
rng=random.Random(926)
rms=math.sqrt(sum(v*v for v in mixed)/len(mixed))
noise_rms=rms/(10**(15/20))
noisy=[max(-32768,min(32767,round(v+rng.gauss(0,noise_rms)))) for v in mixed]
items=[
 ('short',short,'Что такое LEFT JOIN в SQL',['LEFT JOIN','SQL']),
 ('mixed',mixed,'Как связать PostgreSQL с Python и проверить REST API в Docker',['PostgreSQL','Python','REST API','Docker']),
 ('noisy',noisy,'Как связать PostgreSQL с Python и проверить REST API в Docker',['PostgreSQL','Python','REST API','Docker']),
 ('silence',[0]*19200,'',[])
]
manifest=[]
for name, samples, ref, terms in items:
    wav=encode(samples)
    (out/(name+'.wav.gz')).write_bytes(gzip.compress(wav,mtime=0))
    manifest.append(dict(id=name,file=name+'.wav.gz',reference=ref,terms=terms,seconds=round(len(samples)/16000,3)))
(out/'manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n')
print(json.dumps(manifest,ensure_ascii=False,indent=2))
