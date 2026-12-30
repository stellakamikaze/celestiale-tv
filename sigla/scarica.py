"""Scarica uno spezzone di 4 s per ogni video scelto (clip-scelti.json), senza audio, al massimo 480p.
Uso: python3 scarica.py [chiave=secondo ...]  (senza secondo: al 30% della durata)
"""
import json, subprocess, sys
from pathlib import Path

scelti = json.load(open('clip-scelti.json'))
forza = dict(a.split('=') for a in sys.argv[1:])
for k, v in scelti.items():
    if forza and k not in forza:
        continue
    t0 = float(forza.get(k, v['durS'] * 0.3))
    out = Path(f'clip/raw/{k}.mp4')
    if v['src'] == 'youtube':
        cmd = ['yt-dlp', '-q', '--no-warnings', '-f', 'bv*[height<=480][ext=mp4]/bv*[height<=480]',
               '--download-sections', f'*{t0:.1f}-{t0 + 4:.1f}', '--force-keyframes-at-cuts',
               '-o', str(out), '--force-overwrites', f'https://www.youtube.com/watch?v={v["ref"]}']
    else:
        cmd = ['ffmpeg', '-v', 'error', '-y', '-ss', f'{t0:.1f}', '-i', v['ref'], '-t', '4', '-an',
               '-vf', 'scale=-2:480', '-c:v', 'libx264', '-crf', '18', str(out)]
    r = subprocess.run(cmd, capture_output=True, text=True, timeout=300)
    print(k, t0, 'ok' if r.returncode == 0 and out.exists() else 'ERRORE ' + r.stderr[-300:])
