// Original alpine panorama, drawn from deterministic shapes.
export function panorama(chapter) {
  let seed = 127 * chapter;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const repeat = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join("");
  const forest = (y, color, size) =>
    repeat(156, (i) => {
      const x = i * 8,
        h = (8 + rand() * size) * (1 + Math.abs(x - 600) / 1000);
      return (
        '<use href="#fir" fill="' +
        color +
        '" transform="translate(' +
        x +
        " " +
        (y + Math.sin(x / 112) * 13 + rand() * 12) +
        ") scale(" +
        h / 60 +
        ')"/>'
      );
    });
  return `<svg class="land" viewBox="0 0 1200 440" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
 <defs>
 <linearGradient id="sky" x2=".15" y2="1"><stop stop-color="#101737"/><stop offset=".34" stop-color="#293579"/><stop offset=".56" stop-color="#9c87ef"/><stop offset="1" stop-color="#142646"/></linearGradient>
 <linearGradient id="glow"><stop stop-color="#9452ff" stop-opacity=".1"/><stop offset=".32" stop-color="#a983ff"/><stop offset=".65" stop-color="#22ede6"/><stop offset="1" stop-color="#58c7ff" stop-opacity="0"/></linearGradient>
 <linearGradient id="lake" x2="0" y2="1"><stop stop-color="#86b8ee"/><stop offset=".4" stop-color="#465aae"/><stop offset="1" stop-color="#142352"/></linearGradient>
 <filter id="fog" x="-50%" width="200%" y="-80%" height="260%"><feGaussianBlur stdDeviation="16"/></filter>
 <path id="fir" d="M0 -60l-8 23 4 -2 -9 19 6 -3 -10 23h34l-10 -23 6 3 -9 -19 4 2Z"/>
 </defs>
 <path fill="url(#sky)" d="M0 0H1200V440H0z"/>
 <g class="veil" filter="url(#fog)" fill="url(#glow)"><path d="M-80 -70 Q130 178 380 58T760 40T1320 -80V-20Q910 182 745 82T383 112T-80 4Z"/><path opacity=".65" d="M240 210Q560 20 760 114T1300 -90Q1060 223 760 138T240 210"/></g>
 ${repeat(130, (i) => '<circle class="' + (i % 4 ? "" : "twinkle") + '" cx="' + rand() * 1200 + '" cy="' + rand() * 180 + '" r="' + (rand() * 1.2 + 0.25) + '" fill="white" opacity=".7"/>')}
 <circle cx="968" cy="73" r="44" fill="#8cefff" filter="url(#fog)" opacity=".6"/><circle cx="968" cy="73" r="28" fill="#e0faff"/>
 <path fill="#666bcb" d="M0 215L130 94 218 181 333 134 432 182 579 68 648 130 690 118 784 181 880 123 960 170 1070 90 1200 193V280H0Z"/>
 <path fill="#b9c8ff" d="M473 150L579 68 648 130 610 108 616 125 578 94 553 125 557 107ZM839 152L880 123 915 145 881 134Z"/>
 <path fill="#374b9c" d="M0 190L169 75 241 154 300 126 460 232 563 168 610 201 740 108 864 199 920 164 1003 218 1158 77 1200 88V282H0Z"/>
 <path fill="#749adc" d="M0 190L169 75 136 127 119 128 80 195ZM610 201L740 108 714 153 695 148 651 211ZM1003 218L1158 77 1116 157 1097 150Z"/>
 <path fill="#263979" d="M0 139L230 197 344 164 500 243 646 207 777 242 1004 134 1200 197V310H0Z"/>
 <path fill="#182e63" d="M0 167Q340 206 489 253L716 250 1200 145V440H0Z"/>
 ${forest(258, "#192e62", 27)}
 <path fill="url(#lake)" d="M290 252H1010L801 282 1190 440H72L607 311Z"/>
 ${repeat(80, (i) => '<rect x="' + (510 + rand() * 290) + '" y="' + (255 + rand() * 150) + '" width="' + rand() * 72 + '" height="1.6" fill="#cdefff" opacity=".3"/>')}
 <path fill="#122453" d="M0 224Q330 235 595 314L332 378 0 357ZM1200 183Q970 207 732 284L1200 346Z"/>
 ${forest(375, "#102047", 65)}
 <path fill="#101d40" d="M0 280Q254 293 612 376Q835 340 1200 278V440H0Z"/>
 ${forest(427, "#091532", 75)}
 <path fill="#091532" d="M0 391Q555 468 1200 384V450H0Z"/>
 ${[20, 63, 1153, 1190].map((x, i) => '<use href="#fir" transform="translate(' + x + " 430) scale(" + (i === 0 || i === 3 ? 4.5 : 2.6) + ')" fill="#091532"/>').join("")}
 </svg>`;
}
