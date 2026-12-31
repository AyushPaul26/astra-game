"""Original, nonmusical contact and environmental sounds for ASTRA.
Run from the game root with Python 3 and numpy. Writes signed mono PCM16LE
embedded in a classic script so the sounds load offline under file URLs.
"""
import base64, json
from pathlib import Path
import numpy as np

rate=16000
rng=np.random.default_rng(4302)
bank={}
def event(name,length,layers):
    t=np.arange(round(rate*length))/rate
    y=np.zeros_like(t)
    for start,attack,decay,gain,hz,width,sweep in layers:
        x=(t-start).clip(0)
        a=(1-np.exp(-x/attack))*np.exp(-x/decay)
        if width:
            f=np.fft.rfftfreq(len(t),1/rate)
            filt=np.exp(-.5*((f-hz)/width)**2)
            wave=np.fft.irfft(np.fft.rfft(rng.normal(size=len(t)))*filt,n=len(t))
            wave/=3*wave.std()
        else:
            wave=np.sin(2*np.pi*(hz*x+sweep*x*x*.5))
        y+=wave*gain*a
    y*=np.minimum(1,(length-t)/.024)
    raw=np.round(y/max(abs(y))*30000).astype('<i2').tobytes()
    bank[name]=base64.b64encode(raw).decode('ascii')

def thud(name,body,friction,pitch):
    event(name,.31,[(0,.002,.046,1,body,0,-180),(.006,.004,.025,.51,pitch,55,0),
        (.019,.005,.038,.38,friction,780,0),(.082,.003,.037,.32,body*1.19,26,0)])
thud('stepWood',114,1070,342)
thud('stepStone',218,3270,740)
event('stepWater',.42,[(0,.002,.059,1,146,77,0),(.01,.014,.087,.84,2150,1240,0)]+
      [(i*.016,.001,.021,.16,rng.uniform(600,2360),0,7200) for i in range(1,13)])
event('bow',.37,[(0,.001,.03,.8,3200,1660,0),(.006,.001,.05,.82,205,0,-140),
    (.003,.0006,.067,.38,545,0,-520),(.022,.009,.068,.31,890,380,0)])
event('knock',.32,[(0,.001,.02,.8,1100,640,0),(.001,.001,.06,.75,197,0,-70),
    (.002,.001,.052,.43,520,0,20),(.004,.001,.065,.27,722,0,0)])
event('scrape',.64,[(i*.079,.022,.043,.72-i*.045,2950-i*280,710,0) for i in range(7)]+
      [(0,.014,.24,.38,792,104,0),(.49,.001,.045,.34,614,0,-75)])
for name,freqs,decay in [('guard',[305,765,1027],.075),('hit',[221,1296,2835],.12),
                        ('parry',[632,1782,3202,4180],.24),('bell',[119,267,381,578,811,1082],.96)]:
    event(name,decay*4,[(0,.001,.031,.85,1850,1400,0)]+
      [(.003,.002,decay/(1+.17*i),1/(1+i*.6),hz,0,0) for i,hz in enumerate(freqs)])
event('surf',3.4,[(0,.46,1.15,1,160,117,0),(.4,.28,.76,.61,1460,950,0),
                 (1.35,.19,.48,.25,2760,1200,0)])
event('boat',1.14,[(0,.041,.37,1,151,21,0),(.028,.07,.31,.39,324,0,-120),
                  (.14,.035,.27,.55,882,97,0),(.51,.018,.12,.47,254,63,0)])
event('cloth',.42,[(0,.028,.105,1,616,351,0),(.095,.021,.087,.72,1720,560,0)])
event('ui',.086,[(0,.001,.013,1,901,311,0),(.001,.001,.017,.45,489,0,-145)])
out=Path('assets/audio/strait.js')
out.parent.mkdir(exist_ok=True,parents=True)
out.write_text('// ASTRA original effects. Source in art/source/strait-audio.py\nwindow.AstraFoley='+
               json.dumps(dict(rate=rate,clips=bank),separators=(',',':'))+';\n',encoding='ascii')
print(len(bank),'effects,',out.stat().st_size,'bytes')
