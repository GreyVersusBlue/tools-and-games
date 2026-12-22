"""The Wobbling: town waltz for The Glutmas Audit. python3 tools/compose.py [cue ...]
Needs fluidsynth, the FluidR3 GM soundfont, ffmpeg and python3-mido. Writes ../music/<cue>.mp3 and js/cues.js.
Each loop file carries PAD seconds of itself before and after, so the loop points
land on matching audio whatever delay an mp3 decoder adds.
Original tune. Each loop is played three times and the middle pass is kept, so tails and early notes wrap."""
import sys, random, subprocess, pathlib, json, re, os
import mido, wave, array, math
SF="/usr/share/sounds/sf2/FluidR3_GM.sf2"; TPB=480; HERE=pathlib.Path(__file__).parent; GAME=HERE.parent; PAD=0.25; TMP=pathlib.Path(os.environ.get('TMPDIR','/tmp'))/'glutmas-music'
N={'C':0,'D':2,'E':4,'F':5,'G':7,'A':9,'B':11}
def p(s):
    m=re.fullmatch(r"([A-G])([#b]?)(\d)",s); return N[m[1]]+{'#':1,'b':-1,'':0}[m[2]]+12*(int(m[3])+1)
CH={'G':[7,11,2],'E7':[4,8,11,2],'Am':[9,0,4],'D7':[2,6,9,0],'Cm':[0,3,7],'C':[0,4,7],'A7':[9,1,4,7],'Bm':[11,2,6],
 'G7':[7,11,2,5],'C7':[0,4,7,10],'F':[5,9,0],'Fm':[5,8,0],
 'Gm':[7,10,2],'Ebmaj7':[3,7,10,2],'Am7b5':[9,0,3,7],'Bb':[10,2,5],'Cm7':[0,3,7,10]}
MINOR={'G':'Gm','E7':'Ebmaj7','Am':'Am7b5','C':'Cm','Bm':'Bb','C7':'Cm7','F':'Fm'}
# one string per bar: pitch:beats, r = rest
A1=[('G','D5:1 C#5:1 D5:1'),('G','B5:2 G5:1'),('E7','E5:1 D#5:1 E5:1'),('E7','D6:2 B5:1'),('Am','C6:1 B5:1 A5:1'),('D7','F#5:2 A5:1'),('G','G5:1 B5:1 r:1'),('D7','A5:1 F#5:1 D5:1')]
A2=A1[:4]+[('Am','C6:1 B5:1 A5:1'),('Cm','G5:2 Eb5:1'),('D7','A5:1 B5:.5 A5:.5 F#5:1'),('G','G5:2 r:1')]
B=[('C','E5:2 G5:1'),('Cm','G5:1 C6:2'),('G','B5:2 G5:1'),('E7','G#5:2 E5:1'),('A7','A5:1 C#6:1 E6:1'),('A7','G6:2 E6:1'),('D7','D6:1 C6:1 A5:1'),('D7','F#5:3'),
   ('C','E5:2 G5:1'),('Cm','G5:1 C6:2'),('Bm','D6:2 B5:1'),('E7','G#5:1 B5:1 D6:1'),('A7','C#6:2 A5:1'),('D7','C6:1 A5:1 F#5:1'),('G','G5:3'),('D7','r:1 A5:1 F#5:1')]
TR=[('C','C3:1 E3:1 G3:1'),('C','C4:2 G3:1'),('G7','B2:1 D3:1 F3:1'),('G7','A3:2 G3:1'),('G7','F3:1 E3:1 D3:1'),('G7','B2:2 D3:1'),('C','E3:1 r:1 G3:1'),('C','C3:3'),
    ('C','C3:1 E3:1 G3:1'),('C7','C4:2 Bb3:1'),('F','A3:1 C4:1 A3:1'),('Fm','Ab3:2 F3:1'),('C','G3:1 E3:1 C3:1'),('G7','D3:1 B2:1 G2:1'),('C','C3:2 r:1'),('D7','D3:1 F#3:1 A3:1')]
def tune(x): return [tuple(b.strip().split('|')) for b in x.strip().split('/')]
# ally themes: 16 bars each, then the ally's band takes over the town waltz
TH={
'exchange':tune('G|D5:.5 E5:.5 G5:1 B5:1/G|D6:2 B5:1/C|E5:.5 G5:.5 C6:1 E6:1/C|G6:2 E6:1/D7|F#5:1 A5:1 C6:1/D7|D6:1 F#6:1 A6:1/G|G6:1 D6:1 B5:1/D7|A5:3/G|D5:.5 E5:.5 G5:1 B5:1/G|D6:2 B5:1/C|E5:.5 G5:.5 C6:1 E6:1/C|G6:2 E6:1/Cm|Eb6:1 C6:1 G5:1/G|D6:2 B5:1/D7|A5:1 F#5:1 D5:1/G|G5:3'),
'guild':tune('G|D5:2 D5:1/G|G5:2 A5:1/G|B5:2 A5:1/C|G5:3/Am|A5:2 A5:1/D7|C6:2 A5:1/G|B5:1 A5:1 G5:1/D7|A5:3/G|D5:2 D5:1/G|G5:2 B5:1/C|E6:2 D6:1/C|C6:3/G|B5:2 G5:1/D7|A5:2 F#5:1/G|G5:3/G|G5:2 r:1'),
'bank':tune('G|B5:3/D7|A5:2 F#5:1/G|G5:3/Cm|Eb5:3/Am|C6:2 A5:1/D7|F#5:3/G|B5:2 G5:1/D7|A5:3/C|C6:3/Cm|G5:3/G|B5:3/E7|G#5:3/Am|A5:2 C6:1/D7|F#5:2 A5:1/G|G5:3/G|G5:2 r:1'),
'council':tune('G|G5:1 G5:1 G5:1/G|B5:1 B5:1 B5:1/D7|A5:1 A5:1 A5:1/D7|C6:1 C6:1 C6:1/G|B5:1 A5:1 G5:1/D7|F#5:1 E5:1 D5:1/G|G5:1 B5:1 D6:1/G|G5:2 r:1/G|G5:1 G5:1 G5:1/G|B5:1 B5:1 B5:1/D7|A5:1 A5:1 A5:1/D7|C6:1 C6:1 C6:1/E7|D6:1 B5:1 G#5:1/Am|C6:1 A5:1 E5:1/D7|D5:1 F#5:1 A5:1/G|G5:2 r:1'),
'wick':tune('G|D6:1.5 C#6:.5 D6:1/G|B5:2 G5:1/Cm|Eb6:1.5 D6:.5 C6:1/Cm|G5:3/D7|F#5:1 A5:1 C6:1/D7|D6:1.5 C#6:.5 D6:1/G|B5:1 A5:1 G5:1/D7|F#5:3/G|D6:1.5 C#6:.5 D6:1/G|B5:2 G5:1/Cm|Eb6:1.5 D6:.5 C6:1/Cm|G5:3/A7|C#6:1 E6:1 G6:1/D7|F#6:2 D6:1/D7|C6:1 A5:1 F#5:1/G|G5:3'),
'commune':tune('G|D5:1 E5:1 G5:1/G|B5:2 A5:1/C|G5:1 E5:1 G5:1/G|D5:3/G|D5:1 E5:1 G5:1/C|E6:2 D6:1/G|B5:1 A5:1 G5:1/D7|A5:3/C|E6:1 D6:1 C6:1/G|B5:2 G5:1/C|E6:1 D6:1 C6:1/G|D6:3/G|B5:1 G5:1 E5:1/Am|A5:1 C6:1 A5:1/D7|F#5:2 A5:1/G|G5:3'),
}
SECT={'A':A1+A2,'B':B,'T':TR,**{'@'+k:v for k,v in TH.items()}}
def bar(chord,mel,minor):
    c=MINOR.get(chord,chord) if minor else chord; out=[];t=0
    for tok in mel.split():
        n,d=tok.split(':');d=float(d)
        if n!='r':
            q=p(n)
            if minor:
                pc=q%12
                if chord=='E7': q-= pc in(4,3,8,11)
                elif chord in('F','Fm'): q-= pc==9
                elif chord not in('A7','D7','G7'): q-= pc in(11,4)
            out.append((t,d,q))
        t+=d
    assert t==3,(chord,mel); return c,out
def voicing(ch,prev,lo=55,hi=72):
    pcs=CH[ch]; pcs=pcs if len(pcs)==3 else [pcs[1],pcs[3],pcs[0]] if ch!='Ebmaj7' else pcs[:3]
    best=None
    for base in range(lo,hi-9):
        v=sorted(base+((pc-base)%12) for pc in pcs)
        cost=sum(abs(a-b) for a,b in zip(v,prev)) if prev else abs(sum(v)/3-62)
        if v[-1]<=hi and (best is None or cost<best[0]): best=(cost,v)
    return best[1]
def guide(ch,prev):
    pcs=CH[ch][1:]; c=[q for q in range(58,75) if q%12 in pcs]; return min(c,key=lambda q:(abs(q-prev),q))
# instruments: program, volume, pan, cents
CUES={
'square_bright':dict(bpm=164,form='ABAT',mel=[(8,104,50,0),(71,82,74,0)],comp=(45,84,84,0),bass=(58,88,58,0),ctr=(73,96,36,0),bells=True),
'square_uneasy':dict(bpm=138,form='ABAT',minor=True,mel=[(71,88,70,0),(8,100,48,6)],comp=(45,72,84,0),bass=(58,82,58,-5),ctr=(44,100,36,0)),
'square_crisis':dict(bpm=116,form='ABAT',minor=True,crisis=True,mel=[(8,100,48,24),(71,74,74,-22)],comp=(45,70,86,14),bass=(58,92,58,-28),ctr=(44,100,34,-10)),
'pub':dict(bpm=142,form='ABAT',swing=True,mel=[(21,100,54,0)],comp=(3,82,84,0),bass=(32,104,60,0),ctr=(40,92,36,0),stomp=True),
'exchange':dict(bpm=204,form='ABAT',bubble=True,mel=[(13,127,54,0),(72,80,80,0)],comp=(45,60,84,0),bass=(58,66,58,0),ctr=(68,84,36,0),ticker=True),
'secret_ending':dict(bpm=92,form='ABA',piano=True,loop=False,mel=[(0,100,64,0)],comp=(0,100,64,0),bass=(0,100,64,0)),
}
def cue(bpm,mel,comp,bass,ctr,**k): return dict(bpm=bpm,form=k.pop('form','ABAT'),mel=mel,comp=comp,bass=bass,ctr=ctr,**k)
CUES.update({
'candleworks':cue(124,[(6,112,54,0)],(45,66,84,0),(42,84,58,0),(52,92,40,0),minor=True),
'mistletoe':cue(106,[(59,104,56,0)],(26,84,84,0),(32,104,60,0),(66,74,36,0),swing=True,oct=[-12],brush=True),
'sleighs':cue(176,[(105,112,54,0)],(25,64,84,0),(58,84,58,0),(57,72,36,0),jingle=True),
'bank':cue(96,[(19,84,64,0)],(48,64,84,0),(43,92,58,0),(60,92,36,0),sustain=True,oct=[-12]),
'toyworks':cue(152,[(10,120,54,0),(45,96,80,0)],(9,66,84,0),(70,84,58,0),(71,80,36,0),ticker=True),
'planning':cue(122,[(70,112,56,0)],(71,80,84,0),(58,84,58,0),(60,84,36,0),oct=[-12],snare=True),
'enough':cue(98,[(74,100,64,0)],(24,84,84,0),(32,80,60,0),(108,127,36,0),ctrv=100),
'returns':cue(158,[(12,120,54,0),(73,66,80,0)],(45,70,84,0),(32,96,58,0),(71,80,36,0),oct=[-12,0]),
'common':cue(116,[(68,100,56,0)],(21,84,84,0),(32,100,60,0),(40,84,36,0),honk=True),
'baths':cue(102,[(73,96,58,0)],(46,92,84,0),(42,80,58,0),(48,84,36,0),arp=True),
'hearing':cue(100,[(48,108,56,0)],(45,80,84,0),(43,100,58,0),(60,88,36,0),minor=True,timp=True,oct=[-12]),
'ally_exchange':cue(188,[(56,100,54,0),(13,110,80,0)],(45,70,84,0),(58,84,58,0),(57,76,36,0),form=['@exchange','A'],snare=True),
'ally_guild':cue(122,[(21,96,54,0),(57,92,78,0)],(3,92,84,0),(58,92,58,0),(52,100,36,0),form=['@guild','A'],stomp=True,oct=[0,-12]),
'ally_bank':cue(88,[(19,88,64,0)],(48,64,84,0),(43,92,58,0),(60,92,36,0),form=['@bank','A'],minor=True,sustain=True,oct=[-12],timp=True),
'ally_council':cue(130,[(71,82,54,0),(70,92,78,0)],(60,80,84,0),(58,94,58,0),(56,104,36,0),form=['@council','A'],snare=True,oct=[0,0]),
'ally_wick':cue(114,[(6,112,54,0),(40,70,80,0)],(45,70,84,0),(42,84,58,0),(52,90,36,0),form=['@wick','A'],minor=True),
'ally_commune':cue(104,[(74,96,60,0)],(24,84,84,0),(32,80,60,0),(108,127,36,0),ctrv=100,form=['@commune','A']),
})
def build(name):
    k=CUES[name]; R=random.Random(name); minor=k.get('minor',False); ev=[]; loop=k.get('loop',True)
    song=[(s,i,*bar(*b,minor)) for s in k['form'] for i,b in enumerate(SECT[s])]
    nb=len(song); passes=3 if loop else 1; ch={}
    def prog(c,inst):
        pr,vol,pan,cents=inst; ev.append((0,0,mido.Message('program_change',channel=c,program=pr)))
        for cc,v in((7,vol),(10,pan),(91,58)): ev.append((0,0,mido.Message('control_change',channel=c,control=cc,value=v)))
        ev.append((0,0,mido.Message('pitchwheel',channel=c,pitch=round(cents/200*8191))))
    for i,m in enumerate(k['mel']): prog(i,m)
    prog(3,k['comp']);prog(4,k['bass']); 
    if 'ctr' in k: prog(5,k['ctr'])
    prog(7,(111,88,96,0) if k.get('honk') else (47,96,64,0))
    prog(6,(9 if k.get('bells') else 8,96,90,0))
    def note(c,t,d,q,v,hum=.012):
        t=max(0,t+R.uniform(-hum,hum)); v=max(1,min(127,round(v+R.uniform(-5,5))))
        a=round(t*TPB);b=max(a+20,round((t+d)*TPB))
        ev.append((a,2,mido.Message('note_on',channel=c,note=q,velocity=v)));ev.append((b,1,mido.Message('note_off',channel=c,note=q)))
    def drum(t,n,v): note(9,t,.2,n,v,.004)
    for ps in range(passes):
        R.seed(name); prev=None;g=66
        for bi,(s,i,c,mel) in enumerate(song):
            t0=(ps*nb+bi)*3; up=(bi//16) if k.get('bubble') else 0; sec=bi//16
            v=voicing(c,prev); prev=v; g=guide(c,g); root=CH[c][0]; low=36+((root-36)%12)
            if low>43: low-=12
            if k.get('piano'):
                note(4,t0,2.9,low+12 if low<31 else low,58,.02)
                for j,q in enumerate(v): note(3,t0+1+j*(.5 if i%2 else .04),1.9-j*.4,q,40,.02)
                for j,(t,d,q) in enumerate(mel):
                    note(0,t0+t,d*1.02,q,74+(8 if q>=84 else 0)-(8 if sec==0 else 0),.025)
                    if sec==2 and t==0 and d>=2: note(0,t0+t,d,q-12,52,.02)
                if bi==nb-1:
                    for j,q in enumerate((43,50,59,62,67,71,79)): note(3,t0+2+j*.16,6,q,46)
                continue
            tuba=s=='T'; late=.09 if k.get('crisis') else 0
            if tuba:
                for t,d,q in mel: note(4,t0+t+late,d*.8,q+up,98)
                # upstairs answers the tuba in the held bars
                if i%2:
                    tones=[q for q in range(76,97) if q%12 in CH[c]][:4]
                    for j,q in enumerate(tones[:3]+[tones[1]]): note(0,t0+1+j*.5,.45,q+up,66)
            else:
                b=low if i%2==0 or CH[c]!=CH[song[bi-1][2]] else low+7
                note(4,t0+late,.75,b+up,88)
                for li in range(len(k['mel'])):
                    if li==1 and sec==0 and name=='square_bright': continue  # clarinet joins at B
                    for t,d,q in mel:
                        if k.get('crisis') and li==0 and R.random()<.13: continue
                        if k.get('crisis') and li==1 and R.random()<.05: q-=1
                        tt=t
                        qq=q+up+(12 if li==0 and k['mel'][0][0]==8 else 0)-(12 if li==1 and k['mel'][1][0]==71 else 0)
                        qq+=(k.get('oct',[])+[0,0])[li]
                        if k.get('bubble') and li==0 and d>=1:
                            for r in range(int(d*2)): note(0,t0+tt+r*.5,.3,qq,94 if r==0 else 68,.004)
                        elif k.get('swing') and d==1 and R.random()<.3:
                            note(li,t0+tt,.6,qq,90);note(li,t0+tt+.67,.3,qq+(2 if (qq+2)%12 in CH[c] else 0),70)
                        else: note(li,t0+tt,d*.92,qq,90 if t==0 else 80)
            if k.get('sustain'):
                for q in v: note(3,t0,2.9,q,62)
            if k.get('arp'):
                ar=v+[v[0]+12,v[1]+12,v[0]+12]
                for j,q in enumerate(ar): note(3,t0+j*.5,1.2,q,70-j*3)
            if k.get('brush'):
                drum(t0,35,50); drum(t0+1,40,30); drum(t0+2,40,30); drum(t0+2.67,42,26); drum(t0,51,34)
            if k.get('jingle'):
                for e in range(3): drum(t0+e,83,72 if e==0 else 54)
            if k.get('snare'):
                drum(t0,36,60)
                for e,vv in((1,48),(2,44),(2.5,34)): drum(t0+e,38,vv)
            if k.get('timp') and i%4==0: prog_t=low+12 if low<38 else low; note(7,t0,2,prog_t,76)
            if k.get('honk') and i%8==6: note(7,t0+2,.35,66,88); note(7,t0+2.5,.3,65,74)
            for bt in (() if k.get('sustain') or k.get('arp') else (1,2)):
                if k.get('crisis') and R.random()<.12: continue
                for q in v: note(3,t0+bt,.4,q+up,72 if bt==1 else 64)
            if 'ctr' in k and (sec!=0): note(5,t0,2.85,g+up,k.get('ctrv',62))
            if k.get('bells') and sec>=1 and not tuba and i%4==3: note(6,t0+2,1,84+((CH[c][0])%12),58)
            if k.get('bells') and sec>=2:
                for bt in (0,1,2): drum(t0+bt,83,44 if bt else 60)
            if k.get('stomp'):
                drum(t0,36,74)
                for bt in(1,2): drum(t0+bt,39 if sec==2 and bt==1 else 54,46)
            if k.get('ticker'):
                for e in range(6): drum(t0+e*.5,76 if e%3==0 else 77,58 if e==0 else 34)
                if bi==nb-1: drum(t0+2,49,96)
                if bi==nb-2:
                    for e in range(12): drum(t0+e*.5,38,38+e*5)
            if k.get('crisis') and i%8==7: drum(t0+2,81,40)
    mid=mido.MidiFile(ticks_per_beat=TPB);tr=mido.MidiTrack();mid.tracks.append(tr)
    # tempo map; identical in each pass so the loop length is exact
    tm=[]; secs=0; total=nb*3
    for ps in range(passes):
        for b in range(total):
            f=1.0; bi=b//3
            if k.get('crisis'): f=1+.05*((bi%8)-3.5)/3.5*-1
            if k.get('piano'):
                f=[.97,1.03,1.02,1.02,1,1,.95,.88][bi%8]
                if bi>=nb-3: f*=.8
            us=round(6e7/(k['bpm']*f)); tm.append(((ps*total+b)*TPB,0,mido.MetaMessage('set_tempo',tempo=us)))
            if ps==0: secs+=us/1e6
    allev=sorted(ev+tm,key=lambda e:(e[0],e[1])); last=0
    for t,_,m in allev: tr.append(m.copy(time=t-last)); last=t
    tr.append(mido.MetaMessage('end_of_track',time=TPB*6))
    out=TMP; out.mkdir(exist_ok=True,parents=True); mf=out/f'{name}.mid'; mid.save(mf); return mf,secs,loop
def run(*a): 
    r=subprocess.run(a,capture_output=True,text=True)
    if r.returncode: sys.exit(r.stderr[-2000:])
    return r.stderr
def seam(raw,wav,n,g,x=1323):
    """Blend the last 30 ms into the audio that led up to the loop start."""
    w=wave.open(str(raw)); a=array.array('h',w.readframes(w.getnframes())); w.close()
    o=array.array('h',(round(v*g) for v in a[2*n:4*n]))
    for i in range(x):
        f=(i+1)/x
        for c in(0,1):
            j=2*(n-x+i)+c; o[j]=round(o[j]*(1-f)+a[2*(n-x+i)+c]*g*f)
    w=wave.open(str(wav),'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(44100); w.writeframes(o.tobytes()); w.close()
def render(name):
    mf,secs,loop=build(name); raw=mf.with_suffix('.raw.wav'); wav=mf.with_suffix('.wav')
    run('fluidsynth','-ni','-q','-g','0.6','-F',str(raw),'-r','44100',SF,str(mf))
    n=round(secs*44100); trim=f'atrim=start_sample={n}:end_sample={2*n},asetpts=PTS-STARTPTS' if loop else f'atrim=end={secs+5},afade=t=out:st={secs+1.5}:d=3.5'
    e=run('ffmpeg','-hide_banner','-nostats','-i',str(raw),'-af',trim+',ebur128=peak=true','-f','null','-')
    s=e[e.rindex('Summary'):]; I=float(re.search(r'I:\s+(-?[\d.]+)',s)[1]); pk=float(re.search(r'Peak:\s+(-?[\d.]+)',s)[1])
    gain=min(-18-I,-1.5-pk)
    run('ffmpeg','-y','-i',str(raw),'-af',f'{trim},volume={gain}dB',str(wav))
    if loop: seam(raw,wav,n,10**(gain/20))
    if loop: pad(wav)
    run('ffmpeg','-y','-i',str(wav),'-c:a','libmp3lame','-b:a','96k','-map_metadata','-1',str(GAME/'music'/f'{name}.mp3'))
    raw.unlink(); wav.unlink(); print(f'{name}: {secs:.1f}s loop={loop} loud={I+gain:.1f} LUFS peak={pk+gain:.1f}')
    return [round(n/44100,5) if loop else round(secs+5,2), loop]
def pad(wav):
    w=wave.open(str(wav)); a=array.array('h',w.readframes(w.getnframes())); w.close(); k=2*round(PAD*44100)
    a=a[-k:]+a+a[:k]; w=wave.open(str(wav),'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(44100); w.writeframes(a.tobytes()); w.close()
if __name__=='__main__':
    f=GAME/'js'/'cues.js'; old=json.loads(f.read_text().split('=',1)[1].rstrip().rstrip(';')) if f.exists() else {}
    for c in sys.argv[1:] or CUES: old[c]=render(c)
    f.write_text('// Generated by tools/compose.py: cue -> [length in seconds, loops].\nexport const CUES = '+json.dumps(old,indent=1)+';\n')
