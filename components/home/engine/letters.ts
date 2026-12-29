/**
 * The letters of the name, as outlines of Poppins ExtraBold, the site's own font: 1000 units to the em, each starting at 0,0. The page needs
 * no font for its first view this way, and the HTML, the canvas and the melting name all draw the same shapes.
 * `x` is the room left of the shape, `adv` how far the next letter starts, `top` how far the shape rises over the baseline.
 */
export const LETTERS: Record<string, { w: number; h: number; x: number; top: number; adv: number; d: string }> = {
  T: { w: 570, h: 705, x: 17, top: 705, adv: 604, d: "M570 0V156H382V705H186V156H0V0Z" },
  A: { w: 739, h: 705, x: 8, top: 705, adv: 755, d: "M494 590H244L206 705H0L257 0H483L739 705H532ZM445 440 369 212 294 440Z" },
  N: { w: 653, h: 705, x: 56, top: 705, adv: 765, d: "M653 705H457L196 311V705H0V0H196L457 399V0H653Z" },
  I: { w: 196, h: 705, x: 56, top: 705, adv: 308, d: "M196 0V705H0V0Z" },
  S: { w: 550, h: 723, x: 35, top: 716, adv: 620, d: "M0 497H209Q212 534 231 551Q250 568 280 568Q307 568 324 554Q342 541 342 517Q342 486 313 469Q284 452 219 431Q150 408 108 386Q65 365 34 324Q2 282 2 215Q2 147 36 98Q70 50 130 25Q190 0 266 0Q389 0 462 58Q536 115 541 219H328Q327 187 308 171Q290 155 261 155Q239 155 225 168Q211 181 211 205Q211 225 226 240Q242 254 265 264Q288 275 333 291Q400 314 444 336Q487 359 518 400Q550 440 550 502Q550 565 518 615Q487 665 428 694Q368 723 287 723Q164 723 85 664Q6 606 0 497Z" },
  H: { w: 631, h: 705, x: 56, top: 705, adv: 743, d: "M631 0V705H435V422H196V705H0V0H196V265H435V0Z" },
  M: { w: 823, h: 705, x: 56, top: 705, adv: 935, d: "M823 0V705H627V316L494 705H330L196 313V705H0V0H237L414 458L587 0Z" },
  R: { w: 576, h: 705, x: 56, top: 705, adv: 661, d: "M357 705 217 445H196V705H0V0H309Q394 0 453 30Q512 59 542 110Q572 162 572 226Q572 298 532 352Q493 407 417 430L576 705ZM196 311H293Q333 311 353 292Q373 273 373 237Q373 203 352 184Q332 164 293 164H196Z" },
};
/** Both rows of the name, as they stand on the page. */
export const NAME = ["TANISH", "MISRA"] as const;
/** Extra room between two letters, in font units: enough that they can drift without touching. */
export const TRACK = 40;
