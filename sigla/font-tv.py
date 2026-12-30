"""Bedstead del sito allargato per le celle 4:3 della sigla: un carattere riempie una cella 36x43,2 (orizzontale)
o 45x54 (verticale). Kinetograph scala i livelli solo in modo uniforme, quindi l'allargamento sta nel font.
Il woff2 di Bedstead è CFF: si ricostruisce come TrueType con le curve convertite (cu2qu).
Uso: .venv/bin/python font-tv.py   (vuole fonttools e brotli; scrive public/bedstead-tv.ttf, famiglia BedsteadTV)
"""
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.cu2quPen import Cu2QuPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont

src = TTFont('../public/fonts/bedstead.woff2')
S = 36 / (1080 / 25 * 0.6)   # da 0,6 em a 0,833 em di avanzamento
gs = src.getGlyphSet()
order = src.getGlyphOrder()
glyphs, metrics = {}, {}
for name in order:
    pen = TTGlyphPen(None)
    gs[name].draw(TransformPen(Cu2QuPen(pen, 1.0, reverse_direction=True), (S, 0, 0, 1, 0, 0)))
    glyphs[name] = pen.glyph()
    adv, lsb = src['hmtx'][name]
    metrics[name] = (round(adv * S), round(lsb * S))
fb = FontBuilder(1000, isTTF=True)
fb.setupGlyphOrder(order)
fb.setupCharacterMap(src.getBestCmap())
fb.setupGlyf(glyphs)
fb.setupHorizontalMetrics(metrics)
fb.setupHorizontalHeader(ascent=src['hhea'].ascent, descent=src['hhea'].descent)
fb.setupNameTable({'familyName': 'BedsteadTV', 'styleName': 'Regular'})
fb.setupOS2(sTypoAscender=800, sTypoDescender=-200, usWinAscent=800, usWinDescent=200)
fb.setupPost()
fb.save('public/bedstead-tv.ttf')
print('scritto public/bedstead-tv.ttf, avanzamento', metrics['A'][0])
