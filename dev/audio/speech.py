"""Record 'samples' or 'remaining' with stock voices only. One clip per unique performance."""
import json, subprocess, sys
from eleven import ROOT, WORK, api, balance, generate

# Speaker, stock first name, stability, speed. Use the same actor for a spirit's nicknames.
cast = {
    'The Lantern Strait': ('George',.65,.93),
    'Kavi’s lamp': ('George',.65,.93),
    'Arun': ('Harry',.60,.96),
    'Mira': ('Laura',.47,1.01),
    'Nao': ('Will',.46,1.03),
    'Tomoe': ('Matilda',.64,.95),
    'Kurogane': ('Brian',.71,.81),
    'Kavi': ('Liam',.54,.99),
    'Fumi': ('Bella',.5,.97),
    'Emi': ('Jessica',.54,.96),
    'Fishmonger': ('Bill',.49,.98),
    'Deckhand': ('Chris',.5,1.03),
    'Both crews': ('Adam',.64,.91),
    'Emi’s aunt': ('Sarah',.61,.94),
    'Child': ('River',.49,1.01)
}
cast.update({'Cricket':cast['Kavi'],'Auntie Pickle':cast['Fumi'],'Girl with a shell clip':cast['Emi']})
samples = ['opening-00','twoKnocks-03','twoKnocks-02','bellRings-03','arrival-04','oneMinute-02','summit-00','summit-01','summit-02']

def lines():
    return json.loads(subprocess.check_output(['node',ROOT/'dev/audio/lines.cjs']))

def record(batch):
    balance()
    names = api('v2/voices?category=premade&page_size=100').json()['voices']
    stock = {v['name'].split(' - ')[0]:v['voice_id'] for v in names if v['category']=='premade'}
    script = {l['id']:l for l in lines() if l['clip']==l['id']}
    assert all(cast[r['speaker']][0] in stock for r in script.values())
    ids = samples if batch=='samples' else list(script)
    for i,idx in enumerate(ids):
        line = script[idx]
        actor,stability,speed = cast[line['speaker']]
        vid = stock[actor]
        settings = dict(stability=stability, similarity_boost=.79,style=.08,speed=speed,use_speaker_boost=True)
        body = dict(text=line['text'],model_id='eleven_multilingual_v2',voice_settings=settings,language_code='en')
        spec = dict(voiceId=vid,stockName=actor,model=body['model_id'],settings=settings,textHash=line['textHash'])
        dest = WORK/(idx+'.json')
        if dest.exists():
            prev = json.loads(dest.read_text())
            if all(prev.get(k)==v for k,v in spec.items()) and (WORK/prev['source']).exists():
                continue
        source = generate(idx,'v1/text-to-speech/'+vid,body,'mp3_44100_192')
        dest.write_text(json.dumps(dict(spec,source=source.name),indent=2))
        if i%25==24: balance()
    balance()

if __name__=='__main__':
    if sys.argv[1] not in ('samples','remaining'):
        raise SystemExit('Choose samples or remaining.')
    record(sys.argv[1])
