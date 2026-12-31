"""Build-time client only. Supply ELEVENLABS_API_KEY in the environment.
Requests are explicit, never retried automatically. Keep masters out of releases.
"""
import hashlib, json, os, sys
from pathlib import Path
import requests

ROOT = Path(__file__).resolve().parents[2]
WORK = ROOT / 'tmp' / 'audio-masters'
WORK.mkdir(parents=True, exist_ok=True)

def digest(data):
    return hashlib.sha256(data).hexdigest()

def api(path, body=None, fmt=None):
    key = os.environ.get('ELEVENLABS_API_KEY')
    if not key:
        raise SystemExit('Missing ELEVENLABS_API_KEY')
    try:
        r = requests.request('GET' if body is None else 'POST',
            'https://api.elevenlabs.io/' + path, headers={'xi-api-key':key},
            params={'output_format':fmt} if fmt else None, json=body,
            timeout=(20,360), allow_redirects=False)
    except requests.RequestException as err:
        raise SystemExit(type(err).__name__ + ': check usage before retrying') from None
    if r.status_code != 200:
        # Never dump request, exception or response contents.
        causes = ['missing_permissions','invalid_api_key','quota_exceeded','concurrent_limit_exceeded',
                  'model_not_found','invalid_output_format','rate_limit_exceeded','insufficient_credits',
                  'invalid_model_id','model_not_available','invalid_voice_settings','unauthorized',
                  'model_access_denied','permission_denied','subscription_required','bad_prompt']
        reason = next((s for s in causes if s in r.text), 'request rejected')
        raise SystemExit(f'HTTP {r.status_code} {reason} on {path.split("/")[1]}')
    return r

def balance():
    b = api('v1/user/subscription').json()
    left = b['character_limit'] - b['character_count']
    print(b['tier'], b['status'], 'used', b['character_count'], 'remaining', left, flush=True)
    if b['tier'] != 'creator' or b['status'] != 'active' or left < 25000:
        raise SystemExit('Check plan and balance before generating.')
    return left

def generate(name, route, body, fmt):
    signature = digest(json.dumps([route,body,fmt],sort_keys=True).encode())
    target = WORK / f'{name}-{signature[:16]}.mp3'
    if not target.exists():
        r = api(route,body,fmt)
        if not r.headers.get('Content-Type','').startswith('audio/') or len(r.content)<1000:
            raise SystemExit(f'{name}: no usable audio, check usage before retrying')
        with target.open('xb') as out:
            out.write(r.content)
        cost = r.headers.get('character-cost','')
        print(name, len(r.content), 'bytes', int(cost) if cost.isdigit() else '-', 'credits',flush=True)
    return target

if __name__=='__main__':
    balance()
