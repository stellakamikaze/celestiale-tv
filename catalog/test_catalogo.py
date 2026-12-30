"""Uso: python3 -m unittest catalog/test_catalogo.py (dalla radice del progetto).

Le garanzie del catalogo che la revisione del 17/10/2026 ha trovato senza test: scrittura atomica,
uscita 2 di check.py quando la rete non risponde, fermata di fetch_meta al limite di sessione di YouTube,
correzione degli anni."""

import json
import shutil
import sys
import tempfile
import types
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).parent))
import sources as S  # noqa: E402

# fetch_meta importa yt_dlp come libreria: nei test basta un finto modulo, la rete non serve.
sys.modules.setdefault("yt_dlp", types.SimpleNamespace(YoutubeDL=None))
import build as B  # noqa: E402
import catalogo as K  # noqa: E402
import check as C  # noqa: E402
import fetch_meta as F  # noqa: E402


class Temp(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())

    def tearDown(self):
        shutil.rmtree(self.tmp, ignore_errors=True)


class Atomic(Temp):
    def test_scrive_tutto(self):
        p = self.tmp / "canale.json"
        S.atomic(p).write_text('{"a": 1}')
        self.assertEqual(p.read_text(), '{"a": 1}')
        self.assertEqual([f.name for f in self.tmp.iterdir()], ["canale.json"], "niente .tmp lasciati")

    def test_interruzione_lascia_il_file_di_prima(self):
        p = self.tmp / "canale.json"
        p.write_text("vecchio")
        with mock.patch.object(S.os, "replace", side_effect=KeyboardInterrupt), self.assertRaises(KeyboardInterrupt):
            S.atomic(p).write_text("nuovo a metà")
        self.assertEqual(p.read_text(), "vecchio")


class Check(Temp):
    def setUp(self):
        super().setUp()
        items = [{"key": f"yt:v{i}", "src": "youtube", "ref": f"v{i}", "durS": 60} for i in range(100)]
        (self.tmp / "teatro.json").write_text(json.dumps({"id": "teatro", "items": items}))
        (self.tmp / "index.json").write_text(json.dumps([{"id": "teatro", "count": 100, "hours": 1.7}]))
        self.patches = [mock.patch.object(C, "OUT", self.tmp), mock.patch.object(C, "DEAD", self.tmp / "morti.json")]
        for p in self.patches:
            p.start()

    def tearDown(self):
        for p in self.patches:
            p.stop()
        super().tearDown()

    def run_with(self, bad: dict[int, str], *args):
        with mock.patch.object(C, "status", side_effect=lambda it: bad.get(int(it["ref"][1:]))), \
                mock.patch("builtins.print"):
            return C.main(list(args))

    def test_troppa_rete_instabile_esce_2(self):
        self.assertEqual(self.run_with({i: "rete: timeout" for i in range(6)}), 2)

    def test_poca_rete_instabile_passa(self):
        self.assertEqual(self.run_with({i: "rete: timeout" for i in range(5)}), 0)

    def test_morti_tolti_e_registrati(self):
        self.assertEqual(self.run_with({3: "rimosso"}, "--prune"), 0)
        ch = json.loads((self.tmp / "teatro.json").read_text())
        self.assertEqual(len(ch["items"]), 99)
        self.assertIn("yt:v3", json.loads((self.tmp / "morti.json").read_text()))
        self.assertEqual(json.loads((self.tmp / "index.json").read_text())[0]["count"], 99)

    def test_morti_senza_prune_esce_1(self):
        self.assertEqual(self.run_with({3: "rimosso"}), 1)


class FetchMeta(Temp):
    def setUp(self):
        super().setUp()
        self.channels = self.tmp / "channels"
        self.channels.mkdir()
        items = [{"src": "youtube", "ref": f"v{i}"} for i in range(10)]
        (self.channels / "teatro.json").write_text(json.dumps({"items": items}))
        (self.channels / "index.json").write_text(json.dumps([{"id": "teatro"}]))
        self.out = self.tmp / "yt-meta"

    def run_with(self, answer):
        class Fake:
            def __init__(self, _opts):
                pass

            def extract_info(self, url, **_kw):
                return answer(url.rsplit("=", 1)[1])

        argv = ["fetch_meta.py", "--pausa", "0"]
        with mock.patch.object(F, "CHANNELS", self.channels), mock.patch.object(F, "OUT", self.out), \
                mock.patch.object(F, "YoutubeDL", Fake), mock.patch.object(sys, "argv", argv), \
                mock.patch("builtins.print"):
            return F.main()

    def test_cinque_non_disponibili_di_fila_fermano_senza_cache(self):
        def answer(vid):
            raise RuntimeError("ERROR: [youtube] " + vid + ": Video unavailable")
        self.assertEqual(self.run_with(answer), 3)
        self.assertEqual(list(self.out.iterdir()), [], "i falsi «non disponibile» non entrano in cache")

    def test_un_video_buono_azzera_il_conto(self):
        def answer(vid):
            if vid in ("v4", "v9"):
                return {"id": vid, "title": "t"}
            raise RuntimeError("Video unavailable")
        self.assertEqual(self.run_with(answer), 0)
        self.assertEqual(sorted(p.stem for p in self.out.iterdir()), ["v4", "v9"])

    def test_muro_anti_bot_ferma_subito(self):
        def answer(vid):
            raise RuntimeError("Sign in to confirm you're not a bot")
        self.assertEqual(self.run_with(answer), 3)


class Anni(unittest.TestCase):
    def test_anno_corretto_dalla_tabella(self):
        key = "ia:ScioperoFameRom/sciopero fame rom.mp4"
        self.assertEqual(B.fixed_year({"key": key, "year": 2011})["year"], B.YEAR_FIX[key])

    def test_voce_fuori_tabella_resta(self):
        item = {"key": "yt:nessuno", "year": 1987}
        self.assertIs(B.fixed_year(item), item)

    def test_none_toglie_l_anno(self):
        key = next((k for k, v in B.YEAR_FIX.items() if v is None), None)
        if key is None:
            self.skipTest("YEAR_FIX non ha voci a None")
        self.assertIsNone(B.fixed_year({"key": key, "year": 1999})["year"])


class Prova(Temp):
    """I controlli di catalogo.py su un catalogo finto."""

    def catalogo(self, root: Path, n=3, desc=3, count=None):
        (root / "channels").mkdir(parents=True)
        (root / "related").mkdir()
        it = [{"key": f"yt:v{i}", "src": "youtube", "ref": f"v{i}", "durS": 3600, **({"desc": "d"} if i < desc else {})}
              for i in range(n)]
        (root / "channels" / "teatro.json").write_text(json.dumps({"id": "teatro", "items": it}))
        (root / "channels" / "index.json").write_text(json.dumps([{"id": "teatro", "count": count or n, "hours": float(n)}]))
        (root / "related" / "teatro.json").write_text(json.dumps({"yt:v0": [["yt:v1", "teatro"]]}))
        return root

    def test_catalogo_sano(self):
        self.assertEqual(K.verifica(self.catalogo(self.tmp / "a")), [])

    def test_conti_sbagliati_e_doppioni(self):
        root = self.catalogo(self.tmp / "a", count=5)
        self.assertTrue(any("l'indice dice 5" in p for p in K.verifica(root)))
        fp = root / "channels" / "teatro.json"
        d = json.loads(fp.read_text())
        d["items"].append(dict(d["items"][0]))
        fp.write_text(json.dumps(d))
        self.assertTrue(any("chiavi doppie" in p for p in K.verifica(root)))

    def test_consigliato_fuori_onda(self):
        root = self.catalogo(self.tmp / "a")
        (root / "related" / "teatro.json").write_text(json.dumps({"yt:v0": [["yt:sparito", "teatro"]]}))
        self.assertTrue(any("non sono in onda" in p for p in K.verifica(root)))

    def test_descrizioni_in_calo_fermano(self):
        prima = K.conta(self.catalogo(self.tmp / "a", n=100, desc=90))
        dopo = K.conta(self.catalogo(self.tmp / "b", n=100, desc=10))
        self.assertEqual(K.confronta(prima, dopo, 0.02), ["teatro: desc da 90 a 10"])
        self.assertEqual(K.confronta(prima, prima, 0.02), [])


if __name__ == "__main__":
    unittest.main()
