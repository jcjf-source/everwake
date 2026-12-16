"""Download the orchestral samples the score is rendered with (CC0 and CC BY 3.0, see README.md).

    python fetch_samples.py <folder>

Only the files the score uses are fetched, from fixed commits, into <folder>, which should
be outside the repository. A file that is already there at the right size is kept.
"""
import concurrent.futures as cf
import json
import os
import re
import sys
import urllib.parse
import urllib.request

RAW = 'https://raw.githubusercontent.com'
API = 'https://api.github.com'
HEADERS = {'User-Agent': 'generic-client'}

# Repository, commit, and the folders (or files, as a pattern on the whole path) wanted from it.
SOURCES = [
    ('nbrosowsky/tonejs-instruments', '622c2f1c32c8cfce4158ddc3eb26e518ddef37e5', [
        r'samples/(cello|guitar-acoustic|guitar-nylon)/[A-G]s?\d\.wav$',
    ]),
    ('sgossner/VSCO-2-CE', '440300901dfe9275fd84e0b7763af1f8443ae62e', [
        r'Brass/F Horn/(stac|sus)/', r'Brass/Tenor Trombone/(stac|sus)/', r'Brass/Trumpet/(stac|sus|susvib)/', r'Brass/Tuba/(stac|sus)/',
        r'Keys/Organ/Loud/', r'Percussion/Glock/', r'Percussion/Timpani/',
        r'Percussion/(Anvil|BrakeDrum|BDrumNew|cymbal-crash|gongHit|susCymb1-(cresc|hit_|bow)|Snare2-(HitSN|rollSN))',
        r'Strings/Cello Section/', r'Strings/Harp/', r'Strings/Solo Contrabass/(Pizz|Spic|SusVib|Trem)/', r'Strings/Solo Violin/Arco Vib/',
        r'Strings/Viola Section/(spic|susvib|trem)/', r'Strings/Violin Section/',
        r'VSCO 1 Percussion/drums/(bass|tenor/.*|snare/drum3_marching|other/ethnic/giant/.*)/',
        r'VSCO 1 Percussion/varMetal/Cymbals/(clash/|susp/susp_hit_softmall)', r'VSCO 1 Percussion/varMetal/Gong/gong_(hit_(f|ff|fff|mf|mp|p|pp)\.|roll_(long|medium)_f\.)',
        r'VSCO 1 Percussion/varMetal/various/brake',
        r'Woodwinds/Bassoon/(vib|sus)/', r'Woodwinds/Clarinet/susLong/', r'Woodwinds/Flute/susvib/', r'Woodwinds/Oboe/Vib/', r'Woodwinds/Piccolo/Sus/',
    ]),
    ('sgossner/VCSL', 'c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e', [
        r'Idiophones/Struck Idiophones/Tubular Bells 1/', r'Membranophones/Struck Membranophones/(Frame Drum|Bass Drum 2|Tom 1/Mallet|Tom 2/Mallet)/',
        r'Aerophones/Edge-blown Aerophones/Baroque Alto Recorder/SusVib/', r'Idiophones/Struck Idiophones/Vibraphone/Bowed/',
    ]),
]


def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=HEADERS), timeout=120) as r:
        return r.read()


def main(root):
    jobs = []
    for repo, commit, patterns in SOURCES:
        tree = json.loads(get(f'{API}/repos/{repo}/git/trees/{commit}?recursive=1'))
        print(repo, 'tree', tree['sha'])
        wanted = re.compile('^(' + '|'.join(patterns) + ')')
        for x in tree['tree']:
            path = x['path']
            if x['type'] == 'blob' and path.lower().endswith('.wav') and wanted.match(path):
                jobs.append((f'{RAW}/{repo}/{commit}/{urllib.parse.quote(path)}', os.path.join(root, repo.split('/')[1], path), x['size']))
    print(len(jobs), 'files,', round(sum(j[2] for j in jobs) / 1e6), 'MB')

    def fetch(job):
        url, out, size = job
        if os.path.exists(out) and os.path.getsize(out) == size:
            return None
        os.makedirs(os.path.dirname(out), exist_ok=True)
        error = None
        for _ in range(4):
            try:
                data = get(url)
                if len(data) != size:
                    raise IOError(f'{len(data)} bytes, not {size}')
                with open(out, 'wb') as f:
                    f.write(data)
                return None
            except OSError as e:
                error = e
        return f'{out}: {error}'

    with cf.ThreadPoolExecutor(8) as ex:
        failed = [r for r in ex.map(fetch, jobs) if r]
    print('\n'.join(failed) if failed else 'all fetched')
    return 1 if failed else 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1]))
