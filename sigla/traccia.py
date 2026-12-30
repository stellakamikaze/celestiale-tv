"""Traccia della sigla verticale di Celestiale, sintetizzata da zero (niente campioni).

100 bpm: un battito = 0,6 s = 15 fotogrammi a 25 fps; una battuta = 60. Sei battute (14,4 s) e 0,6 s di coda = 15 s.
Re minore, piano elettrico FM, pad, breakbeat con lo swing, crepitio di nastro. La stessa struttura di src/index.tsx:
  0  la notte: il tono del monoscopio, crepitio, pad che sale, un accordo di piano sul terzo battito
  1-2  l'archivio: entra il beat, un video per battito (Dm9 Bbmaj7 | Gm9 A7)
  3  il muro: il ritornello del piano (Dm9 Bbmaj7)
  4  i video spariscono: via la batteria, un clic per ogni "video non disponibile", il nastro rallenta e si ferma,
     poi un battito di solo crepitio
  5  rimessi in onda: ripartenza piena (Dm9 Bbmaj7), accordo finale di Fa maggiore che resta nella coda
.venv/bin/python traccia.py public/traccia.wav
"""
import sys
import wave
import numpy as np
from scipy.signal import butter, sosfilt

SR = 48000
BPM = 100
B = 60 / BPM
BAR = 4 * B
DUR = 15.0
N = int(DUR * SR)
rng = np.random.default_rng(1977)  # seme fisso: la traccia esce sempre uguale


def t_(dur):
    return np.arange(int(dur * SR)) / SR


def filtro(x, tipo, f, ordine=2):
    return sosfilt(butter(ordine, f, btype=tipo, fs=SR, output="sos"), x)


def metti(buf, x, t0, g=1.0):
    i = int(round(t0 * SR))
    if i >= len(buf) or i + len(x) <= 0:
        return
    a = max(0, -i)
    j = min(len(buf), i + len(x))
    buf[max(i, 0):j] += g * x[a: j - i]


def hz(nota):
    return 440 * 2 ** ((nota - 69) / 12)


def coda(x, ms=10):
    n = min(len(x), int(ms / 1000 * SR))
    x[-n:] *= np.linspace(1, 0, n)
    return x


# ------------------------------------------------------------- suoni
def piano(nota, dur, vel=1.0):
    """Piano elettrico FM: portante e modulante 1:1, indice che si spegne, campanella del martelletto, tremolo."""
    t = t_(dur + 0.6)
    f = hz(nota)
    indice = 0.3 + 1.6 * vel * np.exp(-t * 5)
    x = np.sin(2 * np.pi * f * t + indice * np.sin(2 * np.pi * f * t))
    x += 0.12 * vel * np.sin(2 * np.pi * f * 14 * t) * np.exp(-t * 28)
    inv = np.exp(-t * 1.1) * np.minimum(1, t / 0.003)
    rilascio = np.clip((dur + 0.6 - t) / 0.6, 0, 1) ** 2
    x *= inv * rilascio * (1 + 0.18 * np.sin(2 * np.pi * 4.5 * t))
    return coda(x * vel)


def accordo_piano(note, dur, vel=0.8, sfasa=0.012):
    out = np.zeros(int((dur + 0.6 + sfasa * len(note)) * SR))
    for k, n in enumerate(note):
        metti(out, piano(n, dur, vel), k * sfasa)
    return out / np.sqrt(len(note))


def pad(note, dur, attacco=0.8):
    t = t_(dur)
    x = np.zeros_like(t)
    for n in note:
        for d in (-0.006, 0, 0.0055):
            x += 2 * ((hz(n) * (1 + d) * t + rng.uniform()) % 1) - 1
    x = filtro(x / (3 * len(note)), "lowpass", 1100)
    inv = np.minimum(1, t / attacco) * np.clip((dur - t) / 0.5, 0, 1)
    return x * inv


def cassa():
    t = t_(0.45)
    f = 50 + 70 * np.exp(-t * 30)
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 7)
    x[: int(0.003 * SR)] += filtro(rng.uniform(-1, 1, int(0.003 * SR)), "lowpass", 3000) * 0.6
    return coda(np.tanh(x * 1.8))


def rullante(g=1.0):
    t = t_(0.25)
    corpo = np.sin(2 * np.pi * 185 * t) * np.exp(-t * 22)
    rum = filtro(rng.uniform(-1, 1, len(t)), "bandpass", [1200, 6500]) * np.exp(-t * 14)
    return coda(np.tanh((corpo * 0.7 + rum) * 1.4) * g)


def charlie(g=1.0):
    t = t_(0.06)
    return filtro(rng.uniform(-1, 1, len(t)), "highpass", 7500) * np.exp(-t * 70) * g


def sub(nota, dur):
    t = t_(dur)
    x = np.sin(2 * np.pi * hz(nota) * t) + 0.15 * np.sin(4 * np.pi * hz(nota) * t)
    return coda(x * np.minimum(1, t / 0.01) * np.exp(-t * 1.5))


def clic():
    t = t_(0.03)
    return filtro(rng.uniform(-1, 1, len(t)), "bandpass", [1500, 4000]) * np.exp(-t * 200)


def crepitio(dur):
    """Fruscio di nastro e scricchiolii di puntina, sempre sotto."""
    n = int(dur * SR)
    x = filtro(rng.normal(0, 1, n), "bandpass", [400, 6000]) * 0.04
    colpi = rng.random(n) < 7 / SR
    x += filtro(colpi * rng.uniform(-1, 1, n) * 8, "highpass", 1500)
    return x


# ------------------------------------------------------------- armonia (Re minore)
DM9 = [50, 57, 60, 64, 65]       # Re La Do Mi Fa
BBMAJ7 = [46, 57, 62, 65, 69]    # Sib La Re Fa La
GM9 = [43, 58, 62, 65, 69]       # Sol Sib Re Fa La
A7 = [45, 55, 61, 64, 70]        # La Sol Do# Mi Sib
FMAJ9 = [41, 57, 60, 64, 67]     # Fa La Do Mi Sol
# accordi a mezza battuta, dalla battuta 1 alla 5
GIRO = {1: [DM9, BBMAJ7], 2: [GM9, A7], 3: [DM9, BBMAJ7], 5: [DM9, BBMAJ7]}

mix = {k: np.zeros(N) for k in ("batt", "basso", "piano", "pad", "fx")}
SW = 0.58          # lo swing dei sedicesimi
S16 = B / 4


def sedicesimo(k):
    """Posizione del sedicesimo k dentro un battito, con lo swing."""
    coppia, dispari = divmod(k, 2)
    return coppia * 2 * S16 + (SW * 2 * S16 if dispari else 0)


def groove(bar):
    b0 = bar * BAR
    for beat in range(4):
        t = b0 + beat * B
        if beat in (0, 2):
            metti(mix["batt"], cassa(), t)
        if beat in (1, 3):
            metti(mix["batt"], rullante(), t, 0.8)
        if beat == 1:
            metti(mix["batt"], cassa(), t + sedicesimo(3), 0.7)     # la cassa sul "e-a" del 2
        if beat == 3:
            metti(mix["batt"], rullante(0.25), t + sedicesimo(3))   # nota fantasma
        for k in range(4):
            metti(mix["batt"], charlie(0.55 if k % 2 == 0 else 0.3), t + sedicesimo(k))


# battuta 0: la notte
metti(mix["fx"], np.sin(2 * np.pi * 1000 * t_(1.2)) * np.minimum(1, t_(1.2) / 0.02), 0.0, 0.05)  # monoscopio
metti(mix["pad"], pad(DM9, BAR + 0.3, attacco=1.6), 0.0, 0.5)
metti(mix["piano"], accordo_piano(DM9, B * 1.8, 0.6), 2 * B)
metti(mix["basso"], sub(38, B * 1.5), 2 * B, 0.5)

# battute 1-3 e 5: groove, piano a mezza battuta col ritmo spezzato, basso
for bar, accordi in GIRO.items():
    groove(bar)
    for h, acc in enumerate(accordi):
        t = bar * BAR + h * 2 * B
        metti(mix["piano"], accordo_piano(acc, B * 0.9, 0.85), t)
        metti(mix["piano"], accordo_piano(acc, B * 0.5, 0.55), t + B + sedicesimo(1))
        metti(mix["pad"], pad(acc[1:], 2 * B, 0.2), t, 0.35)
        radice = acc[0] - 12 if acc[0] > 40 else acc[0]
        metti(mix["basso"], sub(radice, B * 1.2), t, 0.9)
        metti(mix["basso"], sub(radice, B * 0.5), t + B + sedicesimo(3), 0.6)

# il ritornello del piano, battuta 3 (e la risposta nella 5)
RIT = [(0, 81), (2, 79), (3, 77), (5, 76), (6, 77), (8, 74), (11, 72), (12, 74)]   # in ottavi con swing
for o, n in RIT:
    t = 3 * BAR + (o // 2) * B + (SW * B if o % 2 else 0)
    metti(mix["piano"], piano(n, B * 0.6, 0.9), t, 0.55)
for o, n in [(0, 74), (2, 77), (3, 81), (5, 84), (8, 81)]:
    t = 5 * BAR + (o // 2) * B + (SW * B if o % 2 else 0)
    metti(mix["piano"], piano(n, B * 0.7, 0.9), t, 0.5)

# battuta 4: i video spariscono. Pad di Sol minore, un clic per ogni casella che si spegne (9, ogni 6 fotogrammi)
b4 = 4 * BAR
metti(mix["pad"], pad(GM9, 3 * B, 0.3), b4, 0.55)
metti(mix["piano"], accordo_piano(GM9, B * 2, 0.5), b4, 0.8)
for i in range(9):
    metti(mix["fx"], clic(), b4 + i * 6 / 25, 0.5)
# il nastro rallenta e si ferma sul terzo battito: rilettura a velocità che scende
t_stop0, t_stop1 = b4 + 2 * B, b4 + 3 * B
i0, i1 = int(t_stop0 * SR), int(t_stop1 * SR)
for nome in ("pad", "piano", "basso"):
    seg = mix[nome][i0:i1].copy()
    v = np.linspace(0, 1, i1 - i0)
    pos = (v - v ** 2 / 2) * (i1 - i0)      # la velocità scende da 1 a 0: la posizione è il suo integrale
    mix[nome][i0:i1] = np.interp(pos, np.arange(i1 - i0), seg) * (1 - v) ** 0.5
    mix[nome][i1: int(5 * BAR * SR)] = 0                              # un battito di vuoto

# battuta 5: l'accordo finale di Fa maggiore, che resta nella coda
metti(mix["pad"], pad(FMAJ9[1:], DUR - (5 * BAR + 2 * B), 0.3), 5 * BAR + 2 * B, 0.3)
metti(mix["piano"], accordo_piano(FMAJ9, 1.0, 0.9), 6 * BAR - 0.02, 0.9)
metti(mix["basso"], sub(29, 0.9), 6 * BAR - 0.02, 0.8)
metti(mix["batt"], cassa(), 6 * BAR - 0.02, 0.9)

# ------------------------------------------------------------- mix
GUADAGNI = {"batt": 0.9, "basso": 0.8, "piano": 0.75, "pad": 0.6, "fx": 1.0}
out = sum(GUADAGNI[k] * v for k, v in mix.items())
out += crepitio(DUR) * 0.6
# il colore del nastro: un filo di saturazione e via le altissime
out = filtro(np.tanh(out * 1.2), "lowpass", 11000)
# eco corta a un ottavo col punto, per l'aria
d = int(0.75 * B * SR)
eco = np.zeros_like(out)
eco[d:] = out[:-d] * 0.16
out = out + filtro(eco, "bandpass", [300, 3000])
# Picco del campione regolato dopo la misura con `kinetograph audio analyze`: circa -14 LUFS, picco reale sotto -1 dB.
PICCO_DB = -6.1
out *= 10 ** (PICCO_DB / 20) / np.max(np.abs(out))
out[-int(0.08 * SR):] *= np.linspace(1, 0, int(0.08 * SR))

st = np.stack([out, out], axis=1)
with wave.open(sys.argv[1], "wb") as w:
    w.setnchannels(2)
    w.setsampwidth(2)
    w.setframerate(SR)
    w.writeframes((st * 32767).astype("<i2").tobytes())
print(f"scritto {sys.argv[1]}: {DUR} s, picco {np.max(np.abs(out)):.3f}")
