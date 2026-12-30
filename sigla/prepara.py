"""Porta ogni spezzone a 25 fps, toglie le bande nere (cropdetect), taglia al centro in 4:5 e scala a 864x1080.
Uso: python3 prepara.py k1 k2 ...   (scrive public/clip/<k>.mp4)
"""
import re, subprocess, sys

for k in sys.argv[1:]:
    src = f'clip/raw/{k}.mp4'
    det = subprocess.run(['ffmpeg', '-i', src, '-vf', 'cropdetect=24:2:0', '-f', 'null', '-'],
                         capture_output=True, text=True).stderr
    w, h, x, y = map(int, re.findall(r'crop=(\d+):(\d+):(\d+):(\d+)', det)[-1])
    # dentro l'area utile, il taglio 4:5 più grande al centro
    if w / h > 0.8:
        cw, ch = int(h * 0.8) // 2 * 2, h // 2 * 2
    else:
        cw, ch = w // 2 * 2, int(w / 0.8) // 2 * 2
    cx, cy = x + (w - cw) // 2, y + (h - ch) // 2
    vf = f'yadif=deint=interlaced,crop={cw}:{ch}:{cx}:{cy},fps=25,scale=864:1080:flags=lanczos,setsar=1'
    r = subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', src, '-vf', vf, '-an', '-c:v', 'libx264', '-crf', '16',
                        '-pix_fmt', 'yuv420p', '-g', '1', f'public/clip/{k}.mp4'], capture_output=True, text=True)
    print(k, f'utile {w}x{h}+{x}+{y} -> taglio {cw}x{ch}', 'ok' if r.returncode == 0 else r.stderr[-200:])
