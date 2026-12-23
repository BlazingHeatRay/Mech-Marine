/*
 * palettes.js — colour data ("texture data") shared by several drawing files.
 *
 *   G      the green terminal colours used by menus, text and the HUD
 *   BAYER  a 4x4 pattern used to fade the ground into darkness in neat pixel steps ("dithering")
 *   GC     the colours of the ground: rock, cave walls, grass, the lit and shaded edges...
 *          Each colour is [red, green, blue] from 0 to 255.
 *   RK     the colours of the loose rocks lying on the ground, darkest to lightest
 *
 * Other things (the marine, trees, the jungle backdrop) keep their colours next to the code that
 * draws them, because those colours are only used there.
 */

const G = { bright: "#7dff8f", mid: "#3fcf5e", dim: "#1f8a3c", deep: "#0c2a15", panel: "#07140c" };
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const GC = {
  ground: [
    [88, 96, 102],
    [84, 92, 98],
  ],
  cave: [
    [40, 44, 50],
    [37, 41, 47],
  ],
  grass: [
    [72, 112, 96],
    [67, 105, 90],
  ],
  rim: [44, 74, 63],
  grassHi: [98, 142, 120],
  moss: [58, 86, 74],
  lit: [104, 112, 118],
  shade: [64, 70, 76],
  ceil: [66, 72, 78],
  ceil2: [46, 50, 56],
  speckL: [100, 108, 114],
  speckD: [70, 78, 84],
};
// mountain rock colours: outline, front shadow, front, front light, top edge, top, top light, speck
const RK = ["#121416", "#202326", "#2a2e31", "#34383b", "#3f4346", "#4b5053", "#5d6265", "#6f7477"];
