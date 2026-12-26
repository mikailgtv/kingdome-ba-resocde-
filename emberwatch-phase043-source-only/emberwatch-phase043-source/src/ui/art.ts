import { PixelBuffer, rgb } from "../game/core/pixel";

/** A nine-slice version of the carved wood plaque. Only flat pixels between
 * the rivets stretch. The stepped corners, highlights and nails stay at 2x. */
function frame(raised: boolean) {
  const b = new PixelBuffer(23, 23);
  const edge = ["#170f19", "#4f2922", "#8d5130", "#cd8b4f", "#f6c478", "#ffe8a0"].map(c => rgb(c));
  const base = rgb(raised ? "#563036" : "#261b25", 248);
  const inner = rgb(raised ? "#784128" : "#3c2730");
  for (let y = 0; y < b.h; y++) {
    for (let x = 0; x < b.w; x++) {
      const dx = Math.min(x, b.w - 1 - x);
      const dy = Math.min(y, b.h - 1 - y);
      const d = Math.min(dx, dy, Math.floor((dx + dy - 3) / 2));
      if (d < 0) continue;
      const lit = y <= 3 ? 3 : y >= 19 ? 1 : 2;
      let tone = base;
      if (d === 0) tone = edge[0];
      if (d === 1) tone = edge[lit + (raised ? 1 : 0)];
      if (d === 2) tone = edge[raised ? 3 : y < 5 ? 2 : 1];
      if (d === 3) tone = edge[0];
      if (d === 4 && y > 5) tone = inner;
      if (dx + dy === 5 && dx && dy) tone = edge[3];
      if (dx >= 2 && dy >= 2 && dx + dy <= 7) tone = edge[dx + dy === 5 ? 5 : 3];
      b.set(x, y, tone);
    }
  }
  return `url(${b.toSurface().toDataURL()})`;
}

export function installBezel() {
  const root = document.documentElement.style;
  if (root.getPropertyValue("--oak")) return;
  root.setProperty("--oak", frame(false));
  root.setProperty("--oak-lit", frame(true));
}

export const COLOURS: Record<string, string> = {
  k: "#130f21", a: "#45231f", b: "#784124", c: "#ba661b", d: "#f49e24", g: "#ffd449",
  l: "#fff59e", w: "#fffcec", h: "#d0e5f1", s: "#98aecb", m: "#64779c", n: "#364160",
  B: "#202962", C: "#314996", D: "#4770d0", E: "#679cf2", F: "#77e5fb", H: "#c5ffff",
  r: "#96233a", R: "#e34a3a", P: "#ff9572", u: "#996a56", v: "#cf9e70", x: "#ecd3a1",
  f: "#4c8f3a", F2: "#79bd4e",
};

// Hand-plotted icons. '#' is tinted by the control state.
export const ICONS = {
  left: ["......##", ".....###", "....###", "...###", "..###", ".###", "..###", "...###", "....###", ".....###", "......##"],
  right: [".##", ".###", "..###", "...###", "....###", ".....###", "....###", "...###", "..###", ".###", ".##"],
  minus: ["#########", "#########"],
  plus: ["...##", "...##", "...##", "########", "########", "...##", "...##", "...##"],
  castle: [
    ".....gRRr", ".....xRr", ".....x", ".#.#.#.#.#.", ".###.#.###.", ".#########.",
    ".u#u###u#u.", ".x#x###x#x.", ".x##aaa##x.", ".x##a.a##x.", "x###a.a###x",
  ],
  knight: [
    "..DEEEE", ".DCCDDD#", "DC..g###s", "C..#whhhsn", "...whhhssn", "..ggggggggg",
    "..#smkkkkk", "..#sm#hh##", "..hsm#n#n#", "...snhssss", "...mn.hhsm", "....n..nm",
  ],
  follow: ["####...####", "####...####", "##.......##", "##.......##", "....###", "....###", "....###", "##.......##", "##.......##", "####...####", "####...####"],
  camera: ["...####", "..##..##", ".#########", "##.......##", "#...###...#", "#..#...#..#", "#..#...#..#", "#...###...#", "##.......##", ".#########"],
  pause: ["###..###", "###..###", "###..###", "###..###", "###..###", "###..###", "###..###", "###..###"],
  play: ["##", "####", "######", "########", "########", "######", "####", "##"],
  sound: [".....#...#", "....##....#", "...###..#..#", "######...#..#", "######...#..#", "######...#..#", "######...#..#", "######...#..#", "...###..#..#", "....##....#", ".....#...#"],
  muted: [".....#", "....##", "...###", "######..RR.RR", "######...RRR", "######....R", "######...RRR", "######..RR.RR", "...###", "....##", ".....#"],
  help: ["..#####", ".#######", "##.....##", "##.....##", "......###", "....####", "...###", "...##", "", "...##", "...##"],
  down: ["##.....##", ".##...##", "..##.##", "...###", "....#"],
  close: ["##.....##", "###...###", ".###.###", "..#####", "...###", "..#####", ".###.###", "###...###", "##.....##"],
  dawn: ["", "....s", "", ".h.....h", "....h", "..hhhhh", "sssssssss", "", ".sssssss"],
  sunrise: ["....g", "...gdg", "....g", ".d..g..d", "...lll", "..ggggg", "ggggggggg", "", "ddddddddd"],
  morning: ["....g", ".g.....g", "...ggg", "..glllg", "g.glllg.g", "..ggggg", "...ggg", ".g.....g", "....g"],
  afternoon: ["d...g...d", ".d.ggg.d", "..ggggg", ".gglllgg", "g.glll.d", ".dgggggd", "..ddddd", ".d.ddd.d", "d...d...d"],
  sunset: ["", "", "...PPP", "..PdddP", ".PRRRRRP", "RRRRRRRRR", "", ".ddddddd", "...ggg"],
  night: ["..hhh", ".hhh...w", "hhh", "whh", "whh.....w", "whhh...hh", ".whhhhhh", "..whhhh"],
  money: [
    ".....aaaaaa", "...aaggggggaa", "..agllllllggda", ".agllgggggggdda", ".algddccccddgda",
    "aglgdclgggcdgdda", "algdcgglggdcdgda", "algdcggllgdcdgda", "aggdcgdgggdcdgca", "agddcdggggdcdgca",
    ".agdcdggggccdca", ".agddccccccdcca", "..agddggggddca", "...aacddddcaa", ".....aaaaaa",
  ],
  tower: [
    ".......gRRRr", ".......vRRrr", ".......v", "......Emm", ".....EDCmm", "....EDDDCCm", "..khnnnnnnnnk",
    "...whhsmhhss", "...xhhgaahsv", "...xhsllgssv", "g..xsssnnssu..g", "s.xwwhhhhhsss.s", "hxhxhhssxsssvvv", "smsx##aaassusmu", "hsuxha...asshsv", "svuxsa...amussu", "uvvvva...auuuuu",
  ],
  hammer: [
    "....kkk", "...kwwhkk", "..khhhhhskk", ".khssshhhssk", "..kmnkmhssmk", "...k..kgmmk", ".....kdcbk", "....kgdbk", "...kgdbk", "..kgdbk", ".kdcbk", "kdbbk", ".kkk",
  ],
  up: ["....g", "...glg", "..glllg", ".ggg.ggg", "ggg...ggg", "....g", "...ggg", "..ggggg", ".ggg.ggg", "ddd...ddd"],
  wood: [
    "....kkkkk", "...kbbcbvk", "..kbcbbvvvk", ".kbbcbvllvk", "kbbcbvvllvk", "kbcbbvvddvk",
    "kbbcbvvddk", "kacbbvvck", ".kabbvck", "..kaakk",
  ],
  stone: [
    "...kkkkk", "..kwwhhsk", ".kwwhhhsmk", "kwhhhssmnk", "khhsssmmnk", "khssmmnnnk",
    "kssmmnnnnk", ".ksmnnnnk", "..kkkkkk",
  ],
  food: [
    ".....kkk", "....kgllk", "...kggldk", "..kgglddk", ".kgglddk", "..kggdk",
    ".kffgdk", "kffggk", ".kffk", "..kk",
  ],
  pop: [
    "...kkkk", "..kxxxxk", "..kxkkxk", "..kxxxxk", "...kkkk",
    ".kkCCCCkk", "kCCDDDDCCk", "kCDDDDDDCk", "kCCDDDDCCk", ".kkkkkkkk",
  ],
  heart: [
    ".kkk.kkk", "kPRRkRRrk", "kPPRRRRRk", "kPRRRRRrk", "kRRRRRRrk",
    ".kRRRRrk", "..kRRrk", "...krk", "....k",
  ],
  skull: [
    "..kkkkkk", ".kwwhhssk", "kwwhhhsssk", "kwkhhhkssk", "kwhhhhsssk",
    ".khhkhhsk", "..kskskk", "..kkkkkk",
  ],
  wall: [
    "kk..kk..kk", "khk.khk.khk", "khhskhhskhk", "ksssssssssk", "ksmhssmhssk",
    "kssmmssmmnk", "ksmhssmhssk", "ksssssssssk", "kkkkkkkkkkk",
  ],
  bow: [
    "..kkk", ".kdcsk", "kdb.sk", "kdb..sk", "kdb..sk", "kdb..sk",
    "kdb.sk", ".kdcsk", "..kkk",
  ],
  guard: [
    ".......kkkkk", ".....kkwlllhkk", "...kkwggggggggkk", ".kkwlgggdddgddggkk", "kwlggdddBBBcccddggk",
    "klgdDEDDDgDCCBBbdgk", "kggDEDDDlgDDCCBBdgk", "kggEDDDglggCCCBBdgk", "kggDDDglgggdCCBBdgk",
    "kggDlllgggggggbBdgk", "khgDdddgdddccbBBcgk", "kggDDCCggdCBBBBBcck", ".kgdCCCggdCBBBBcck",
    ".kggdCCggdCBBBcdgk", "..kgdCCggdBBBbcdk", "...kgdCggdBBbcdk", "....kgdgddBccdk", ".....kgddbccdk", "......kgggddk", ".......kgdck", "........kkk",
  ],
  attack: [
    ".................kkk", "................khwk", "...............khwsk", "..............khwsmk", ".............khwsmk",
    "............khwsmk", "...........khwsmk", "..........khwsmk", ".........khwsmk", "..kkk...khwsmk", "..klgkkkhwsmk",
    "..kgggggwsmk", "...kcdglgmk", "....kkgDgdk", ".....kcdggdk", "....kRbkccgk", "...kRbk..kgk", ".kkRbk....k", "kggbk", "kgdk", ".kk",
  ],
  royal: [
    ".........w", "....H...FgH...F", "........FlF", "...E...FhlgF....H", ".......Fwlgh", ".F...D.FhlgFD....F", "...D.CEFhlgFEC.D",
    "..ECBEFhwlgFFECBE", "..DFDECFhlgFCEFD", "..CDHFCFhlgFCFHD..E", "E.CDFHCFhlgFCFFD..C", ".CDgFHDhwlgFDHFgDC",
    "..DdgFDhlgghDFgdD", "..ECgggglwgggggdE", "...FgdgggRgggddgF", "..F...ccgggcc..F", "...H....gdg....H", ".......FgdgF", ".....F..lgd..F", ".......FCgCF", ".........F",
  ],
  bolt: [
    "....ggg", "...ggggk", "..gggk", ".gggllk", "gggllk", "glllk",
    ".gllk", "..glk", "..ggk", ".ggk", ".gk", "gk", "k",
  ],
  heavy: [
    "........kkkkk", ".......kwwllwk", "......kwwllwk", ".....kwwllwk", "....kwwllwk",
    "...kwwllwk", "..kwwllwk", ".kwwllwk", "kwwllwk", "kwllwk", ".kgggk",
    "..kgdk", "...kgdk", "..kggddk", ".kgdggdk", "kddddddk", ".kkkkkk",
  ],
  dodge: [
    ".......kkk", "....kkkFFHk", "..kkFHHFk", ".kFHFk", "kFFk.....kkk", "kFk...kkFHHFk",
    ".k..kFHHFk", "...kFHFk", "....kkkFHHFk", ".......kkFFHk", "..........kkk",
  ],
};
export type IconName = keyof typeof ICONS;