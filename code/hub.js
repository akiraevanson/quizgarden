const pix=(rows,pal)=>{const h=rows.length,w=rows[0].length;let r="";rows.forEach((row,y)=>[...row].forEach((c,x)=>{if(pal[c])r+=`<rect x="${x}" y="${y}" width="1" height="1" fill="${pal[c]}"/>`}));
  return "data:image/svg+xml,"+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" shape-rendering="crispEdges">${r}</svg>`)};

  const P={g:"#5cc46a",G:"#2f8f4e",b:"#7a5238",p:"#ff8fb8",y:"#ffd84d",n:"#6b6fd6",w:"#ffffff",l:"#9fa7e4",c:"#434343",k:"#e8465a"};

  const S={
    sprout:pix(["..gg.gg.","..gGggG.",".gGG.GGg","..gGGg..","...GG...","...GG...","..bbbb..",".bbbbbb."],P),
    flower:pix(["..pppp..",".ppyypp.",".ppyypp.","..pppp..","...GG...","..GGG...","...GG...","..bbbb.."],P),
    mound:pix(["........","........","........","........","...gg...","..gGGg..","..bbbb..",".bbbbbb."],P),
    leaf:pix([
      "........",
      "....gg..",
      "..gggGg.",
      ".ggggGgg",
      "gggGGgg.",
      ".gGGgg..",
      "GGgg....",
      "G......."
      ],P),

    notebook:pix([
      ".nnnnnn.",
      "nwwwwwwn",
      "nwllllwn",
      "nwwwwwwn",
      "nwllllwn",
      "nwwwwwwn",
      "nwllllwn",
      "nwwwwwwn",
      ".nnnnnn."
      ],P),

    pot:pix([
        ".cccccccc.",
        "cbbbbbbbbc",
        "cbbccccbbc",
        ".cbbbbbbc.",
        ".cbbbbbbc.",
        ".cbbbbbbc.",
        "..cbbbbc..",
        "..cbbbbc..",
        "...cccc..."
    ], P),

    calendar: pix([
    "..G....G..",
    ".GGGGGGGG.",
    "GwwwwwwwwG",
    "GGGGGGGGGG",
    "GwwwwwwwwG",
    "GwGGwwGGwG",
    "GwwwwwwwwG",
    "GwGGwwGGwG",
    "GwwwwwwwwG",
    ".GGGGGGGG."
    ], P),
    clock:pix(["..cccc..",".cwwwwc.","cwwwkwwc","cwwwkwwc","cwwkkwwc","cwwwwwwc",".cwwwwc.","..cccc.."],P),
    cloud:pix(["...wwww.....",".wwwwwwwww..","wwwwwwwwwwww","wwwwwwwwwwww",".wwwwwwwwww."],P)};

document.querySelectorAll("img[data-s]").forEach(i=>i.src=S[i.dataset.s]);

// Title letters pop in one by one
const t=document.getElementById("title"),word=t.textContent;t.innerHTML="";
[...word].forEach((ch,n)=>{const s=document.createElement("span");s.textContent=ch;s.style.setProperty("--n",n);s.setAttribute("aria-hidden","true");t.appendChild(s)});

// Plants on the ground: seed mound, sprout, flower
const g=document.getElementById("ground");
[["flower",4,84],["sprout",13,64],["mound",22,56],["flower",31,70],["sprout",39,92],["flower",64,88],["mound",72,60],["sprout",80,72],["flower",89,96],["sprout",96,56]].forEach(([k,l,w],i)=>{
  const e=document.createElement("img");e.className="plant";e.src=S[k];e.alt="";e.style.left=l+"%";e.style.width=w+"px";e.style.animationDelay=(-i*0.5)+"s";g.appendChild(e)});

const calm=matchMedia("(prefers-reduced-motion: reduce)").matches;
if(!calm){
  // Falling leaves
  for(let i=0;i<12;i++){const p=document.createElement("img");p.className="petal";p.src=S.leaf;p.alt="";
    p.style.left=Math.random()*100+"vw";p.style.width=(14+Math.random()*16)+"px";
    p.style.animationDuration=(12+Math.random()*14)+"s";p.style.animationDelay=(-Math.random()*20)+"s";document.body.appendChild(p)}
  // Gentle parallax on sun and clouds
  const layers=[...document.querySelectorAll(".layer")];
  addEventListener("mousemove",e=>{const mx=e.clientX/innerWidth-.5,my=e.clientY/innerHeight-.5;
    layers.forEach(l=>{const d=+l.dataset.depth;l.style.translate=`${mx*d}px ${my*d}px`})});
}


// ---------- Dashboard review summary ----------
(() => {
  const REVIEW_KEY = "quizGardenPerformance";
  const DAILY_GOAL_KEY = "qg_daily_goal";

  const $ = id => document.getElementById(id);

  const safeArray = value => {
    try {
      const parsed = JSON.parse(value || "[]");
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      return [];
    }
  };

  const dateKey = d => [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0")
  ].join("-");

  const today = dateKey(new Date());
  const log = safeArray(localStorage.getItem(REVIEW_KEY));

  const goal = Math.max(
    1,
    Math.min(200, Number(localStorage.getItem(DAILY_GOAL_KEY)) || 20)
  );

  // Individual question records from Daily Review
  const todayRows = log.filter(r =>
    r && r.date && r.date.slice(0, 10) === today && r.question
  );

  const reviewed = todayRows.length;
  const firstTry = todayRows.filter(r => Number(r.attempts) === 1).length;
  const accuracy = reviewed
    ? Math.round((firstTry / reviewed) * 100)
    : 0;

  // Update daily progress
  const pct = Math.min(100, Math.round((reviewed / goal) * 100));

  $("reviewDate").textContent = new Date().toLocaleDateString(
    undefined,
    { month: "short", day: "numeric" }
  );

  $("reviewCount").textContent = `${Math.min(reviewed, goal)} / ${goal}`;
  $("reviewPercent").textContent = `${pct}%`;
  $("reviewFill").style.width = pct + "%";

  $("reviewBar").setAttribute("aria-valuemax", goal);
  $("reviewBar").setAttribute("aria-valuenow", Math.min(reviewed, goal));

  $("dashReviewed").textContent = reviewed;

  $("reviewMessage").textContent =
    reviewed >= goal
      ? "Daily goal reached. Lovely work — take a well-earned break!"
      : reviewed
        ? `${goal - reviewed} more question${goal - reviewed === 1 ? "" : "s"} to reach today's goal.`
        : "Your daily review progress will appear here once you start reviewing questions.";

  // Group performance by subject
  const topics = new Map();

  log.forEach(r => {
    if (!r || !r.question) return;

    const subject = String(r.subject || "").trim();
    const topic = subject && subject.toLowerCase() !== "uncategorized"
      ? subject
      : String(r.setTitle || "Uncategorized").trim();

    const key = topic || "Uncategorized";
    const t = topics.get(key) || { firstTry: 0, total: 0 };

    t.total++;

    if (Number(r.attempts) === 1) {
      t.firstTry++;
    }

    topics.set(key, t);
  });

  const ranked = [...topics.entries()]
    .filter(([, v]) => v.total >= 3)
    .map(([name, v]) => ({
      name,
      accuracy: v.firstTry / v.total,
      total: v.total
    }))
    .sort((a, b) => a.accuracy - b.accuracy);

  const weak = ranked
    .filter(t => t.accuracy < 0.7)
    .slice(0, 3);

  const strong = ranked
    .filter(t => t.accuracy >= 0.8)
    .sort((a, b) => b.accuracy - a.accuracy)
    .slice(0, 3);

  const fill = (id, arr, empty) => {
    const ul = $(id);
    ul.textContent = "";

    if (!arr.length) {
      const li = document.createElement("li");
      li.textContent = empty;
      ul.appendChild(li);
      return;
    }

    arr.forEach(t => {
      const li = document.createElement("li");
      li.textContent = `${t.name} · ${Math.round(t.accuracy * 100)}%`;
      ul.appendChild(li);
    });
  };

  fill(
    "strongTopics",
    strong,
    "Keep reviewing to discover your strongest topics."
  );

  fill(
    "weakTopics",
    weak,
    "No weak topics identified yet."
  );

  $("practiceSummary").textContent = weak.length
    ? `Start with ${weak[0].name} (${Math.round(weak[0].accuracy * 100)}% first-try accuracy). A short targeted review can help strengthen it.`
    : "Once a topic has at least three reviewed questions, we'll identify where another practice round could help.";

  // Update plant collection count
  try {
    const plants = JSON.parse(localStorage.getItem("qg_plants") || "[]");
    $("dashPlants").textContent = Array.isArray(plants)
      ? plants.length
      : 0;
  } catch (_) {
    $("dashPlants").textContent = "0";
  }
})();
