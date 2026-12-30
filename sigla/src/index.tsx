// Sigla verticale di Celestiale (1080x1920, 15 s): il racconto del progetto con il suo materiale vero.
// Spezzoni dai canali entrano come mosaico Televideo e si mettono a fuoco sul tempo; poi spariscono
// ("video non disponibile") e Celestiale li rimette in onda. Voce da archivista: chi, dove, quando.
// 100 bpm a 25 fps: un battito = 15 fotogrammi, una battuta = 60. La traccia (traccia.py) ha la stessa struttura:
//   0  la notte: la cassetta dei CCCP si mette a fuoco piano, "da qualche parte un video sta sparendo"
//   1-2  l'archivio: un video per battito, ognuno col suo credito
//   3  il muro: 2x2 poi 3x3, a fuoco una casella per ottavo
//   4  le caselle si spengono una alla volta; la pagina non arriva, il contatore cerca
//   5  la pagina arriva: CELESTIALE, i video tornano uno a uno, il motto
// Il fotogramma 0 è la copertina (gotcha Instagram).
import {
  AbsoluteFill, Audio, Composition, Layer, Rect, Sequence, Text, Video, chromaticAberration, grain, registerFont,
  registerRoot, shader, staticFile, useCurrentFrame,
} from 'remotion';

registerFont({ family: 'BedsteadTV', path: staticFile('bedstead-tv.ttf') });

const FPS = 25;
const BEAT = 15;
const BAR = 60;
const W = 1080;
const CH = 54;                   // cella Televideo: 45x54, 24 colonne
const CW = 45;
const Y0 = 15;                   // 35 righe da 54 = 1890: 15 px di margine sopra e sotto
const ZONA = { x: 0, y: Y0 + 3 * CH, w: 1080, h: 1350 };   // dove vanno i video, 4:5

const C = {
  black: '#000000', white: '#ffffff', yellow: '#ffff00', cyan: '#00ffff',
  green: '#00ff00', magenta: '#ff00ff', red: '#ff0000', blue: '#0000ff',
};

const pad = (s: string, n: number) => (s.length >= n ? s.slice(0, n) : s + ' '.repeat(n - s.length));
const tra = (a: number, b: number, x: number) => Math.max(0, Math.min(1, (x - a) / (b - a)));

// Testo su celle intere della griglia verticale.
const T = ({ col, row, text, color = C.white, bg }: {
  col: number; row: number; text: string; color?: string; bg?: string;
}) => (
  <>
    {bg ? <Rect x={col * CW} y={Y0 + row * CH} width={text.length * CW} height={CH} fill={bg} /> : null}
    <Text font="BedsteadTV" size={CH} color={color} x={col * CW} y={Y0 + row * CH}>{text}</Text>
  </>
);
const centro = (s: string) => Math.floor((24 - s.length) / 2);

// ------------------------------------------------------------------ il mosaico
// Shader WGSL: divide il video in sestanti (sx x sy pixel), porta ognuno agli otto colori del teletext
// (nero sotto la soglia di buio, tinta normalizzata sul canale più forte) e lascia una fessura tra i blocchi come la grafica separata.
// real = 1 è il video vero, con l'aspetto da VHS: canali sfasati di 2 px e righe di scansione.
const MOSAICO = `
fn tele(c: vec3<f32>) -> vec3<f32> {
  let s = pow(max(c, vec3<f32>(0.0)), vec3<f32>(1.0 / 2.2));
  let m = max(max(s.r, s.g), s.b);
  if (m < u.buio) { return vec3<f32>(0.0); }
  // la tinta conta più della luce: si normalizza sul canale più forte, così il materiale scuro resta a colori
  return step(vec3<f32>(u.soglia), s / m);
}
fn effect(px: vec2<f32>) -> vec4<f32> {
  let r = layer(px + vec2<f32>(2.0, 0.0));
  let g = layer(px);
  let b = layer(px - vec2<f32>(2.0, 0.0));
  let riga = 0.82 + 0.18 * step(0.5, fract(px.y / 4.0));
  let vhs = vec4<f32>(vec3<f32>(r.r, g.g, b.b) * riga, g.a);
  if (u.sx < 1.0) { return vhs; }
  let o = vec2<f32>(u.ox, u.oy);
  let s = vec2<f32>(u.sx, u.sy);
  let q = px - o;
  let src = layer((floor(q / s) + 0.5) * s + o);
  let a = max(src.a, 0.0001);
  let f = fract(q / s);
  let fessura = step(u.gap / u.sx, f.x) * step(u.gap / u.sy, f.y);
  let m = vec4<f32>(tele(src.rgb / a) * fessura * src.a, src.a);
  return mix(m, vhs, u.real);
}`;

// Un video nella sua casella. colonne = sestanti in larghezza (0 = video vero); real sfuma verso il vero.
let COPERTINA = false;   // il fotogramma 0 disegna la pagina finita: i video devono partire subito

const Clip = ({ k, x, y, w, h, colonne, real, from, trim = 10 }: {
  k: string; x: number; y: number; w: number; h: number; colonne: number; real: number; from: number; trim?: number;
}) => {
  const sx = colonne > 0 ? w / colonne : 0;
  return (
    <Sequence from={COPERTINA ? 0 : from} durationInFrames={400}>
      <Layer x={x} y={y} clip={{ kind: 'polygon', points: [[0, 0], [w, 0], [w, h], [0, h]] }}
             effects={[
               shader({
                 code: MOSAICO,
                 uniforms: { sx, sy: sx * 0.8, ox: x, oy: y, real, gap: colonne > 30 ? 1.5 : 0, soglia: 0.72, buio: 0.16 },
               }),
               grain(0.08, { seed: 7, size: 2 }),
             ]}>
        <Video src={staticFile(`clip/${k}.mp4`)} width={w} height={h} fit="cover" trimBefore={trim} />
      </Layer>
    </Sequence>
  );
};

// La messa a fuoco dentro un battito: blocchi grossi, poi la griglia del teletext, poi il video vero.
const fuoco = (p: number) => {
  if (p < 2) return { colonne: 8, real: 0 };
  if (p < 3) return { colonne: 16, real: 0 };
  if (p < 5) return { colonne: 48, real: 0 };
  return { colonne: 48, real: tra(4, 7, p) };
};

// ------------------------------------------------------------------ pezzi di pagina
const Header = ({ page, cerca = 0 }: { page: number; cerca?: number }) => (
  <>
    <Rect x={0} y={0} width={W} height={Y0 + CH} fill={C.black} />
    <T col={0} row={0} text={`P${page}`} />
    <T col={5} row={0} text={pad(String(cerca || page), 3)} color={cerca ? C.green : C.white} />
    <T col={9} row={0} text="CELESTIALE" color={C.yellow} />
    <T col={19} row={0} text="03:47" color={C.cyan} />
  </>
);

const Striscia = ({ row, shift = 0 }: { row: number; shift?: number }) => (
  <>
    {[C.red, C.yellow, C.green, C.cyan, C.blue, C.magenta].map((_, i, a) => (
      <Rect key={i} x={i * 4 * CW} y={Y0 + row * CH + CH / 3} width={4 * CW} height={CH / 3} fill={a[(i + shift) % 6]} />
    ))}
  </>
);

// Credito da archivista sotto il video, scritto un carattere per fotogramma.
const Credito = ({ righe, p }: { righe: [string, string, string]; p: number }) => (
  <>
    <T col={centro(righe[0])} row={29} text={righe[0].slice(0, Math.max(0, p * 3))} color={C.yellow} />
    <T col={centro(righe[1])} row={30} text={righe[1].slice(0, Math.max(0, p * 3 - 4))} color={C.white} />
    <T col={centro(righe[2])} row={32} text={righe[2].slice(0, Math.max(0, p * 3 - 8))} color={C.cyan} />
  </>
);

// Lettere a mosaico 5x7 del titolo, in due righe: CELES / TIALE.
const GLYPHS: Record<string, string[]> = {
  C: ['.###.', '#...#', '#....', '#....', '#....', '#...#', '.###.'],
  E: ['#####', '#....', '#....', '####.', '#....', '#....', '#####'],
  L: ['#....', '#....', '#....', '#....', '#....', '#....', '#####'],
  S: ['.####', '#....', '#....', '.###.', '....#', '....#', '####.'],
  T: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
  I: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '#####'],
  A: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
};
const TITLE_COLORS = [C.red, C.yellow, C.green, C.cyan, C.magenta, C.white, C.yellow, C.cyan, C.green, C.red];
const PX = 27;
const PY = 21.6;

const Titolo = ({ y0, quante }: { y0: number; quante: number }) => {
  const rects: JSX.Element[] = [];
  'CELESTIALE'.split('').forEach((ch, i) => {
    if (i >= quante) return;
    const x0 = (W - (5 * 5 + 4 * 2) * PX) / 2 + (i % 5) * 7 * PX;
    const yl = y0 + Math.floor(i / 5) * (7 * PY + 36);
    GLYPHS[ch].forEach((line, r) => line.split('').forEach((dot, c) => {
      if (dot !== '#') return;
      const x = Math.round(x0 + c * PX), y = Math.round(yl + r * PY);
      rects.push(<Rect key={`${i}-${r}-${c}`} x={x} y={y} width={Math.round(x0 + (c + 1) * PX) - x}
                       height={Math.round(yl + (r + 1) * PY) - y} fill={TITLE_COLORS[i]} />);
    }));
  });
  return <>{rects}</>;
};

// ------------------------------------------------------------------ il materiale
type Voce = { k: string; page: number; righe: [string, string, string]; trim?: number };
const ARCHIVIO: Voce[] = [
  { k: 'bologna91', page: 104, righe: ['QUESTA BOLOGNA NON SOGNA', 'BOLOGNA, 1991', '104 MOVIMENTI'] },
  { k: 'riccardo', page: 103, righe: ['CARMELO BENE', 'RICCARDO III, RAI 1977', '103 TEATRO'] },
  { k: 'lou', page: 109, righe: ['LOU X', 'SARROCH, 1993', '109 HIP HOP'] },
  { k: 'genova', page: 104, righe: ['SUPERVIDEO G8', 'GENOVA, 2001', '104 MOVIMENTI'] },
  { k: 'fo', page: 103, righe: ['DARIO FO', 'MISTERO BUFFO, RAI 1977', '103 TEATRO'] },
  { k: 'cccpdoc', page: 106, righe: ['CCCP FEDELI ALLA LINEA', 'DOC, RAIDUE 1988', '106 TV REGISTRATA'] },
  { k: 'breaking', page: 109, righe: ['BREAKING JAM', 'LEONCAVALLO, 1998', '109 HIP HOP'], trim: 0 },
  { k: 'litfiba', page: 105, righe: ['LITFIBA', 'TEATRO TENDA, 1987', '105 POSSE E PUNK'] },
];
const MURO = ['genova', 'riccardo', 'lou', 'fugazi', 'fo', 'bologna91', 'cccpdoc', 'firenze99', 'antenna3'];

// Caselle del muro: n per lato dentro la zona dei video.
const caselle = (n: number) => {
  const w = W / n, h = ZONA.h / n;
  return Array.from({ length: n * n }, (_, i) => ({ x: (i % n) * w, y: ZONA.y + Math.floor(i / n) * h, w, h }));
};

// ------------------------------------------------------------------ le scene
const Notte = ({ f }: { f: number }) => {
  const r1 = 'DA QUALCHE PARTE', r2 = 'UN VIDEO STA SPARENDO.';
  const scritte = Math.max(0, f - 4);
  // la cassetta entra sul terzo battito e si mette a fuoco piano, fino alla fine della battuta
  const colonne = f < 34 ? 8 : f < 38 ? 16 : f < 42 ? 32 : 48;
  return (
    <>
      <Header page={105} />
      {f >= 30 ? <Clip k="cccp" {...ZONA} from={30} colonne={colonne} real={tra(42, 50, f)} trim={20} /> : null}
      <T col={centro(r1)} row={29} text={r1.slice(0, scritte)} color={C.white} />
      <T col={centro(r2)} row={30} text={r2.slice(0, Math.max(0, scritte - r1.length))} color={C.white} />
      {f >= 48 ? <T col={centro('CASSETTA TDK D90, 1986')} row={32} text="CASSETTA TDK D90, 1986" color={C.cyan} /> : null}
      {/* l'accensione del televisore: una riga bianca che si apre */}
      {f < 4 ? <Rect x={0} y={960 - f * 60} width={W} height={2 + f * 120} fill={C.white} opacity={1 - f * 0.22} /> : null}
    </>
  );
};

const Archivio = ({ f }: { f: number }) => {
  const i = Math.floor((f - BAR) / BEAT), p = (f - BAR) % BEAT;
  const v = ARCHIVIO[i];
  const { colonne, real } = fuoco(p);
  return (
    <>
      <Header page={v.page} />
      <Striscia row={1} shift={i} />
      <Clip k={v.k} {...ZONA} from={BAR + i * BEAT} colonne={colonne} real={real} trim={v.trim ?? 10} />
      <Credito righe={v.righe} p={p} />
    </>
  );
};

const Muro = ({ f }: { f: number }) => {
  const u = f - 3 * BAR;
  const n = u < 2 * BEAT ? 2 : 3;
  const ottavo = Math.floor(u / 7.5);
  const tiles = caselle(n);
  return (
    <>
      <Header page={100} />
      <Striscia row={1} shift={ottavo} />
      {tiles.map((t, j) => {
        const accesa = ottavo % tiles.length === j;
        return <Clip key={`${n}-${j}`} k={MURO[(j + (n === 3 ? 0 : 4)) % 9]} {...t} from={3 * BAR + (n === 3 ? 2 * BEAT : 0)}
                     colonne={accesa ? 0 : n === 2 ? 40 : 28} real={accesa ? 1 : 0} />;
      })}
      <T col={centro('101-110  IN ONDA ADESSO')} row={30} text="101-110  IN ONDA ADESSO" color={C.green} />
    </>
  );
};

const Spariscono = ({ f }: { f: number }) => {
  const u = f - 4 * BAR;
  const tiles = caselle(3);
  const vuoto = u >= 48;
  // la pagina non arriva: il contatore cerca e non trova
  const cerca = 100 + ((u * 13) % 99) + 1;
  return (
    <>
      <Header page={100} cerca={u >= 20 ? cerca : 0} />
      {!vuoto ? tiles.map((t, j) => {
        if (u >= j * 6) {
          return (
            <Layer key={j}>
              <Rect x={t.x + 2} y={t.y + 2} width={t.w - 4} height={t.h - 4} fill={C.black} />
              <Text font="BedsteadTV" size={36} color={C.white} x={t.x + t.w / 2 - 4.5 * 30} y={t.y + t.h / 2 - 40}>VIDEO NON</Text>
              <Text font="BedsteadTV" size={36} color={C.white} x={t.x + t.w / 2 - 5.5 * 30} y={t.y + t.h / 2 + 4}>DISPONIBILE</Text>
            </Layer>
          );
        }
        return <Clip key={j} k={MURO[j]} {...t} from={3 * BAR + 2 * BEAT} colonne={28} real={0} />;
      }) : (
        <>
          <T col={centro('VIDEO NON')} row={15} text="VIDEO NON" />
          <T col={centro('DISPONIBILE')} row={16} text="DISPONIBILE" />
        </>
      )}
    </>
  );
};

const InOnda = ({ f }: { f: number }) => {
  const u = f - 5 * BAR;
  const tiles = caselle(3).map((t) => ({ x: t.x, y: 560 + (t.y - ZONA.y) * (1080 / 1350), w: t.w, h: t.h * (1080 / 1350) }));
  const motto = "TV D'ARCHIVIO";
  const motto2 = 'SEMPRE ACCESA';
  return (
    <>
      <Header page={100} />
      <Titolo y0={Y0 + 1.5 * CH} quante={Math.min(10, u + 1)} />
      {tiles.map((t, j) => {
        const da = j * 5;
        if (u < da) return null;
        const p = u - da;
        return <Clip key={j} k={MURO[j]} {...t} from={5 * BAR + da} colonne={p < 2 ? 6 : p < 4 ? 16 : 32} real={tra(5, 9, p)} />;
      })}
      <Striscia row={30} shift={Math.floor(u / 7.5)} />
      {u >= 40 ? <T col={centro(motto)} row={31} text={motto.slice(0, (u - 40) * 2)} color={C.yellow} /> : null}
      {u >= 44 ? <T col={centro(motto2)} row={32} text={motto2.slice(0, (u - 44) * 2)} color={C.yellow} /> : null}
      {u >= 52 ? <T col={centro('celestiale.org')} row={34} text="celestiale.org" color={C.white} /> : null}
    </>
  );
};

// ------------------------------------------------------------------ la regia
const Sigla = () => {
  const frame = useCurrentFrame();
  const f = frame === 0 ? 370 : frame;   // il fotogramma 0 è la copertina: la pagina finita
  COPERTINA = frame === 0;
  let scena: JSX.Element;
  if (f < BAR) scena = <Notte f={f} />;
  else if (f < 3 * BAR) scena = <Archivio f={f} />;
  else if (f < 4 * BAR) scena = <Muro f={f} />;
  else if (f < 5 * BAR) scena = <Spariscono f={f} />;
  else scena = <InOnda f={f} />;

  // sulla ripartenza un lampo e i canali che si separano, poi si ricompongono
  const dalDrop = f - 5 * BAR;
  const ab = frame !== 0 && dalDrop >= 0 && dalDrop < 8 ? 24 * (1 - dalDrop / 8) : 0;
  return (
    <AbsoluteFill style={{ backgroundColor: C.black }}>
      <Audio src={staticFile('traccia.wav')} />
      <Layer effects={ab > 0 ? [chromaticAberration(ab)] : []}>{scena}</Layer>
      {frame !== 0 && dalDrop >= 0 && dalDrop < 2 ? <Rect x={0} y={0} width={W} height={1920} fill={C.white} opacity={0.8 - dalDrop * 0.4} /> : null}
    </AbsoluteFill>
  );
};

registerRoot(() => (
  <Composition id="Sigla" component={Sigla} durationInFrames={375} fps={FPS} width={W} height={1920}
               background="#000000" />
));
