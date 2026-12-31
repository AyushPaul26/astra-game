"""Run the complete hardware suite serially in a development copy."""
from bench import *
def run(file,*args):
    subprocess.run([sys.executable,'-Bu',str(HERE/file),*args],cwd=ROOT,check=True)
if __name__=='__main__':
    # No video, other WebGL pages or CPU stress tests during the timed series.
    run('regress.py')
    run('census.py')
    pick=json.loads((BASE/'later-census.json').read_bytes())['pick']
    runs=[]
    for level in ['arrival',pick]:
        runs.append(bench('control',level,'high','full'))
        runs.append(bench('timed',level,'performance','full'))
    runs.append(bench('timed','arrival','native','full'))
    runs.append(bench('primed','arrival','native','full'))
    run('report.py',*runs)
    run('verify.py')
    for f in ['lab.py','shaft.py','startup.py','restore.py','views.py','inspector.py','archive.py','review.py']:run(f)
