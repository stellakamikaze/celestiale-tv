"""Uso: python3 -m unittest catalog/test_sources.py (dalla radice del progetto)."""

import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import sources as S  # noqa: E402


def names(files):
    return [f["name"] for f, _ in S._ia_pick(files)]


class IaPick(unittest.TestCase):
    def test_codifiche_dello_stesso_video(self):
        files = [
            {"name": "apocalypse_wow.ogv", "length": "61.2"},
            {"name": "apocalypse_wow_512kb.mp4", "length": "61.2", "format": "512Kb MPEG4"},
        ]
        self.assertEqual(names(files), ["apocalypse_wow_512kb.mp4"])

    def test_preferenze(self):
        files = [
            {"name": "X.mp4", "length": "60", "format": "MPEG4"},
            {"name": "X_512kb.mp4", "length": "60", "format": "512Kb MPEG4"},
            {"name": "X.ia.mp4", "length": "60", "format": "h.264 IA"},
        ]
        self.assertEqual(names(files), ["X.ia.mp4"])
        self.assertEqual(names(files[:2]), ["X.mp4"])

    def test_ogv_da_solo_resta_fuori(self):
        self.assertEqual(names([{"name": "solo.ogv", "length": "30"}]), [])

    def test_video_diversi_restano_due(self):
        files = [{"name": "parte1.mp4", "length": "10"}, {"name": "parte2.mp4", "length": "10"}]
        self.assertEqual(names(files), ["parte1.mp4", "parte2.mp4"])

    # Dal lavoro del 17/10/2026: i derivati che dichiarano l'originale.
    def test_derivato_512kb_e_originale_ogv_sono_un_video_solo(self):
        files = [
            {"name": "corteo.ogv", "source": "original", "format": "Ogg Video", "length": "600"},
            {"name": "corteo_512kb.mp4", "source": "derivative", "original": "corteo.ogv",
             "format": "h.264", "length": "600"},
        ]
        self.assertEqual(names(files), ["corteo_512kb.mp4"])

    def test_due_video_e_un_derivato(self):
        files = [
            {"name": "a.mp4", "source": "original", "length": "60"},
            {"name": "b.mp4", "source": "original", "length": "60"},
            {"name": "a.ia.mp4", "source": "derivative", "original": "a.mp4", "format": "h.264", "length": "60"},
        ]
        self.assertEqual(sorted(names(files)), ["a.ia.mp4", "b.mp4"])


class Mojibake(unittest.TestCase):
    """UTF-8 letto come Latin-1 o cp1252 dalla fonte: si ripara, il testo buono non si tocca."""

    def test_riparati(self):
        for rotto, giusto in (
            ("L'informazione \u00c3\u00a8 sovrumana", "L'informazione è sovrumana"),
            ("RobaVideo \u00c3\u0083\u00c2\u00a8 un progetto", "RobaVideo è un progetto"),
            ("RobaVideo \u00c3\u00c2\u00a8 un progetto", "RobaVideo è un progetto"),
            ("qualit\u00c3 streaming", "qualità streaming"),
            ("sacralit\u00c3", "sacralità"),
            ("\u00e2\u0080\u009cIl teleschermo", "\u201cIl teleschermo"),
            ("d\u00e2\u20ac\u2122intrepidi", "d\u2019intrepidi"),
            ("Cos\u00c3\u00ac\u2026", "Cos\u00ec\u2026"),
            ("say \u00e2No!\u00e2 to", "say \u201cNo!\u201d to"),
            ("un \u00e2sporco\u00e2, dice", "un \u201csporco\u201d, dice"),
        ):
            self.assertEqual(S.fix_mojibake(rotto), giusto, rotto)

    def test_testo_buono_resta(self):
        for buono in ("perché è così", "São Paulo", "Ça va", "Città del Capo", "", "â«x", "Hélène Châtelain", "théâtrale"):
            self.assertEqual(S.fix_mojibake(buono), buono)


if __name__ == "__main__":
    unittest.main()
