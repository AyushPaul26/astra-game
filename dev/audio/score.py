"""Generate selected originals once. Run python dev/audio/score.py explore, then 'remaining'."""
from eleven import generate, balance, WORK
import sys
palette = """Original instrumental underscoring for a hand-painted adventure on a lantern-lit strait.
Japanese and Indian coastal chamber ensemble performing together, acoustic and intimate.
D minor pentatonic, open fifths. Shared call: two short repeated D notes followed by one
long sliding flute note rising from D to F and hanging in the sea air. Answer the call
in a lower register later. Keep it a subtle gesture. Leave space in the midrange for dialogue.
An uninterrupted cycle of steady pulse, same harmony and instrumentation at the beginning
and end, lead straight into the first bar. No intro, ending, climax, silence or fade.
No singing, speech, chants, choir, sound effects, synths or pop production."""
moods = {
    'explore': '65 BPM. Calm tide. Gentle sparse koto harmonics and airy shakuhachi answered by warm bansuri over a very soft, breathing tanpura drone. Wide space like salt air. No percussion.',
    'tension': '60 BPM. Unsettled and close, low bowed strings, tanpura and a slow heartbeat on a damped taiko. A breath of shakuhachi, widely spaced, two koto taps, suspense in the rests.',
    'combat': '116 BPM in 4/4. Relentless precise interlocking tabla and taiko with a low spiccato string pulse. Short resonant koto accents, fleeting bansuri slides. Agile, bright, controlled danger.',
    'boss': '128 BPM in seven, accents grouped 3+2+2. Heavy low taiko strokes, dark bowed string ostinato, tabla and the occasional distant bronze gong. Monumental and ominous under a low shakuhachi call.',
    'reunion': '58 BPM. Hope shaded with grief, tender legato bansuri and shakuhachi in close conversation over koto arpeggios, tanpura, a single warm cello. Fragile and restrained, no percussion.'
}
if __name__=='__main__':
    selection = sys.argv[1]
    balance()
    for name in (list(moods)[1:] if selection=='remaining' else [selection]):
        master = generate(name,'v1/music',dict(model_id='music_v2_5',music_length_ms=75000,
            force_instrumental=True,prompt=palette+'\n'+moods[name]),'mp3_44100_128')
        (WORK/(name+'.source')).write_text(master.name)
        balance()
