const shapes = {
  draws: "M3 5h18v5a2 2 0 0 0 0 4v5H3v-5a2 2 0 0 0 0-4z M14 6v2m0 3v2m0 3v2",
  pulse: "M2 12h5l3-8 4 16 3-8h5",
  students:
    "M14 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M3 21v-2a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v2 M19 5v6m-3-3h6",
  home: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
  fees: "M4 5h16v15H4z M4 10h16 M8 15h3",
  courses: "M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14",
  mine: "M8 5h13 M8 12h13 M8 19h13 M2 4l1 2 2-3 M2 11l1 2 2-3 M2 18l1 2 2-3",
  dates: "M3 5h18v16H3z M3 10h18 M8 3v4 M16 3v4 M8 15h2 M14 15h2",
  exams: "M5 3h10l4 4v14H5z M14 3v5h5 M9 12h6 M9 16h4",
  results: "M3 21h18 M6 17v-6 M12 17V4 M18 17V8",
  reports: "M4 20V4h16v16z M8 9h8 M8 13h8 M8 17h4",
  verify: "M12 2l9 4v6q-1 7-9 10-8-3-9-10V6z M8 12l3 3 5-6",
  logout: "M10 4H4v16h6 M9 12h12 M16 7l5 5-5 5",
};
export const icon = (k) =>
  `<svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="${shapes[k]}"/></svg>`;
export const campus = `<svg aria-hidden="true" class="campus" viewBox="0 0 430 214">
<circle cx="248" cy="152" r="143" fill="#ffffff" opacity=".07"/><circle cx="248" cy="152" r="116" fill="#ffffff" opacity=".08"/>
<path d="M55 65h63m-38-9h54m192 21h57m-36-8h52" stroke="#b7b6ff" stroke-width="3" stroke-linecap="round"/>
<g fill="#bbbafa"><path d="M65 205v-84h320v84z"/><path fill="#8581dd" d="M59 120h332v9H59z"/>
${Array.from({ length: 15 }, (_, i) => `<path fill="#5956aa" d="M${77 + i * 20} 142h10v19h-10zm0 32h10v19h-10z"/>`).join("")}
<path d="M223 83V27" stroke="white" stroke-width="3"/><path fill="#ffcd80" d="M225 28l36 10-36 10z"/>
<path fill="#eeeefe" d="M137 108l86-51 86 51v9H137z"/><path fill="#9e9bf1" d="M157 105l66-38 66 38z"/>
<circle cx="223" cy="90" r="9" fill="white"/><path d="M223 83v7l5 2" stroke="#554bb7" fill="none" stroke-width="2"/>
<path fill="#6662bf" d="M146 117h154v90H146z"/>
${[151, 187, 242, 278].map((x) => `<path fill="#efefff" d="M${x} 119h17v78h-17z"/><path d="M${x - 3} 119h23v7h-23zm0 72h23v7h-23z"/>`).join("")}
<path fill="#393882" d="M209 199v-44a14 14 0 0 1 28 0v44z"/>
<path fill="#e0dfff" d="M138 198h170v6H138zm-7 8h184v8H131z"/>
</g>${[41, 69, 371, 398].map((x, i) => `<ellipse cx="${x}" cy="${i % 2 ? 161 : 146}" rx="18" ry="${i % 2 ? 29 : 42}" fill="${i % 2 ? "#68c3b6" : "#429f9e"}"/><path d="M${x} 151v63" stroke="#294783" stroke-width="4"/>`).join("")}</svg>`;
