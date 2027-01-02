// Real in-game pictures for the /play/<id> pages. A game without an entry simply shows none.
// Files: public/games/<id>/shots/*.webp, 1600x900.
export type GameShot = { src: string; alt: string; caption: string };

export const gameShots: Record<string, GameShot[]> = {
  stillwater: [
    { src: "/games/stillwater/shots/sunrise.webp", caption: "Casting at sunrise", alt: "A fishing line in the water at sunrise, with fish shadows below and a cabin across the lake" },
    { src: "/games/stillwater/shots/catch.webp", caption: "Keep it or sell it?", alt: "A big fish just caught, with buttons to put it in your lake or sell it" },
    { src: "/games/stillwater/shots/mylake.webp", caption: "A lake of your own", alt: "A finished personal lake with visitors fishing from its docks" },
    { src: "/games/stillwater/shots/quarry.webp", caption: "Bluestone Quarry", alt: "Fishing the deep blue water of a flooded stone quarry" },
    { src: "/games/stillwater/shots/night.webp", caption: "Night fishing", alt: "Fishing at night, with moonlight on the water and a lit cabin" },
  ],
};
