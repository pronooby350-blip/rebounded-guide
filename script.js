// Fade sections in as they scroll into view.
const io = new IntersectionObserver((entries) => {
  for (const e of entries) {
    if (e.isIntersecting) {
      e.target.classList.add("in");
      io.unobserve(e.target);
    }
  }
}, { threshold: 0.15, rootMargin: "0px 0px -40px 0px" });
document.querySelectorAll(".reveal").forEach((el) => io.observe(el));

// Underline the nav link for the section on screen.
const links = [...document.querySelectorAll('.nav nav a[href^="#"]')];
const spy = new IntersectionObserver((entries) => {
  for (const e of entries) {
    if (!e.isIntersecting) continue;
    links.forEach((a) => a.classList.toggle("on", a.getAttribute("href") === "#" + e.target.id));
  }
}, { rootMargin: "-45% 0px -50% 0px" });
links.forEach((a) => {
  const s = document.querySelector(a.getAttribute("href"));
  if (s) spy.observe(s);
});

// Character art behind each lesson. Put an image at the section's data-art path
// (e.g. images/dribble.png). If the file isn't there, nothing shows.
document.querySelectorAll("[data-art]").forEach((section) => {
  const img = new Image();
  img.onload = () => {
    const art = document.createElement("div");
    art.className = "art";
    art.style.backgroundImage = `url("${img.src}")`;
    section.prepend(art);
    requestAnimationFrame(() => art.classList.add("in"));
  };
  img.src = section.dataset.art;
});

// Task checkboxes, saved in the browser.
const boxes = [...document.querySelectorAll("input[data-task]")];
const saved = JSON.parse(localStorage.getItem("rb-tasks") || "{}");
function updateProgress() {
  const done = boxes.filter((b) => b.checked).length;
  const pct = boxes.length ? (done / boxes.length) * 100 : 0;
  const text = document.getElementById("progress-text") || document.getElementById("check-text");
  const bar = document.getElementById("progress-bar") || document.getElementById("check-bar");
  if (text) text.textContent = `${done} / ${boxes.length} done`;
  if (bar) bar.style.width = pct + "%";
}
boxes.forEach((b) => {
  b.checked = !!saved[b.dataset.task];
  b.closest(".task")?.classList.toggle("is-done", b.checked);
  b.addEventListener("change", () => {
    saved[b.dataset.task] = b.checked;
    localStorage.setItem("rb-tasks", JSON.stringify(saved));
    b.closest(".task")?.classList.toggle("is-done", b.checked);
    updateProgress();
  });
});
updateProgress();

// Copy button on every code block.
document.querySelectorAll("pre.code").forEach((pre) => {
  if (pre.querySelector("#b-code") || pre.closest(".out")) return;
  const btn = document.createElement("button");
  btn.className = "copy float";
  btn.textContent = "Copy";
  pre.appendChild(btn);
});
document.addEventListener("click", (e) => {
  const btn = e.target.closest(".copy");
  if (!btn) return;
  const src = btn.dataset.copy ? document.getElementById(btn.dataset.copy) : btn.parentElement.querySelector("code");
  navigator.clipboard.writeText(src.textContent).then(() => {
    btn.textContent = "Copied";
    setTimeout(() => (btn.textContent = "Copy"), 1200);
  });
});

const B = (id) => document.getElementById(id);

// Move builder.
if (B("b-type")) {
  const speedLabel = { dash: "Dash speed", steal: "Lunge speed", dribble: "Side-step speed", shot: "Shot speed" };
  const speedDefault = { dash: 90, steal: 70, dribble: 60, shot: 150 };
  let lastType = "dash";

  function build() {
    const type = B("b-type").value;
    if (type !== lastType) { B("b-speed").value = speedDefault[type]; lastType = type; }
    const name = (B("b-name").value || "").replace(/[^\w]/g, "") || "MyMove";
    const speed = +B("b-speed").value;
    const flow = B("b-flow").checked;
    B("b-speed-out").textContent = speed;
    B("b-speed-label").textContent = speedLabel[type];
    B("b-path").textContent = `Moves/${name}/move`;

    const values = [`Keybind    = ${B("b-key").value}`, `Cooldown   = ${B("b-cd").value}`];
    const boost = flow ? "\t\tif ctx.InFlow then\n\t\t\tspeed = speed * 1.5\n\t\tend\n" : "";
    const fwd = "\t\tlocal look = ctx.Root.CFrame.LookVector\n\t\tlocal forward = Vector3.new(look.X, 0, look.Z).Unit\n";
    let body;

    if (type === "dash") {
      values.push(`DashSpeed  = ${speed}`, "DashTime   = 0.25");
      body = `${fwd}\t\tlocal speed = ctx.Values.DashSpeed\n${boost}\n\t\tctx.Dash(forward, speed, ctx.Values.DashTime)\n\t\treturn true`;
    } else if (type === "steal") {
      values.push(`LungeSpeed = ${speed}`, "Stun       = 1");
      body = `\t\tif ctx.HasBall then\n\t\t\treturn false\n\t\tend\n\n${fwd}\t\tlocal speed = ctx.Values.LungeSpeed\n${boost}\n\t\tctx.Dash(forward, speed, 0.3)\n\t\tctx.Steal("Tackle", 0.35, ctx.Values.Stun)\n\t\treturn true`;
    } else if (type === "dribble") {
      values.push(`Speed      = ${speed}`, "IFrames    = 0.5");
      body = `\t\tif not ctx.HasBall then\n\t\t\treturn false\n\t\tend\n\n\t\tlocal right = ctx.Root.CFrame.RightVector\n\t\tlocal side = Vector3.new(right.X, 0, right.Z).Unit\n\t\tif math.random() < 0.5 then\n\t\t\tside = -side\n\t\tend\n\n\t\tlocal speed = ctx.Values.Speed\n${boost}\n\t\tctx.IFrames(ctx.Values.IFrames)\n\t\tctx.Dash(side, speed, 0.2)\n\t\treturn true`;
    } else {
      values.push(`ShotSpeed  = ${speed}`, "Distance   = 20", "MinAngle   = 2", "MaxAngle   = 35");
      body = `\t\tlocal aim = ShotMath.AimFor(ctx, ctx.Values.Distance)\n\t\tif not aim then\n\t\t\treturn false\n\t\tend\n\n\t\tlocal dir = ShotMath.Pitch(aim, ctx.Values.MinAngle, ctx.Values.MaxAngle)\n\t\tlocal speed = ctx.Values.ShotSpeed * ctx.Power\n${boost}\n\t\tctx.Shoot(dir * speed)\n\t\treturn true`;
    }
    const head = type === "shot" ? "local ShotMath = require(game.ReplicatedStorage.BLFramework.Modules.ShotMath)\n\n" : "";
    B("b-code").textContent = `${head}return {\n\tRun = function(ctx)\n${body}\n\tend,\n}`;
    B("b-values").textContent = values.join("\n");
  }
  ["b-type", "b-name", "b-key", "b-cd", "b-speed", "b-flow"].forEach((id) => B(id).addEventListener("input", build));
  build();
}

// Shot tuner: a simple arc preview.
if (B("t-canvas")) {
  const cv = B("t-canvas"), g = cv.getContext("2d");
  const EMBLEM = new Image();
  EMBLEM.src = "images/ball-emblem.png";
  EMBLEM.onload = () => tune();
  const GRAVITY = 196.2 * 0.6;
  function tune() {
    const speed = +B("t-speed").value, ang = +B("t-angle").value, pow = +B("t-power").value, cd = +B("t-cd").value;
    B("t-speed-o").textContent = speed;
    B("t-angle-o").textContent = ang + "°";
    B("t-power-o").textContent = pow.toFixed(2);
    B("t-cd-o").textContent = cd + "s";
    const v = speed * pow, r = (ang * Math.PI) / 180;
    const vx = v * Math.cos(r), vy = v * Math.sin(r);
    const t = Math.max((2 * vy) / GRAVITY, 0.6);
    const dist = vx * t;
    const peak = (vy * vy) / (2 * GRAVITY);
    B("t-dist").textContent = Math.round(dist) + " studs";
    B("t-peak").textContent = Math.round(peak) + " studs";
    const score = (v / 200) * 10 - cd * 0.4;
    B("t-rate").textContent = score > 4 ? "Too strong" : score > 1 ? "Strong" : score > -1.5 ? "Fair" : "Weak";

    g.clearRect(0, 0, cv.width, cv.height);
    g.strokeStyle = "#b9b19c"; g.lineWidth = 1;
    g.beginPath(); g.moveTo(0, 200.5); g.lineTo(cv.width, 200.5); g.stroke();
    const scale = Math.min((cv.width - 40) / Math.max(dist, 1), 180 / Math.max(peak, 1), 1.4);
    const pts = [];
    for (let i = 0; i <= 60; i++) {
      const tt = (t * i) / 60;
      pts.push([20 + vx * tt * scale, 200 - Math.max(vy * tt - 0.5 * GRAVITY * tt * tt, 0) * scale]);
    }
    // chain along the path
    let d = 5, si = 1, acc = 0, k = 0;
    const segLen = (i) => Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    const total = pts.slice(1).reduce((s2, _, i) => s2 + segLen(i + 1), 0);
    g.strokeStyle = "#1c3f8f"; g.lineWidth = 2;
    while (d < total) {
      while (si < pts.length - 1 && acc + segLen(si) < d) { acc += segLen(si); si++; }
      const L = segLen(si) || 1, f = (d - acc) / L;
      const x = pts[si - 1][0] + (pts[si][0] - pts[si - 1][0]) * f, y = pts[si - 1][1] + (pts[si][1] - pts[si - 1][1]) * f;
      const ang = Math.atan2(pts[si][1] - pts[si - 1][1], pts[si][0] - pts[si - 1][0]);
      g.beginPath();
      if (k % 2 === 0) g.ellipse(x, y, 6, 3.4, ang, 0, Math.PI * 2);
      else { g.moveTo(x - Math.cos(ang) * 5.5, y - Math.sin(ang) * 5.5); g.lineTo(x + Math.cos(ang) * 5.5, y + Math.sin(ang) * 5.5); }
      g.stroke();
      d += 9.5; k++;
    }
    const end = pts[pts.length - 1];
    if (EMBLEM.complete && EMBLEM.naturalWidth) g.drawImage(EMBLEM, end[0] - 12, end[1] - 24, 24, 24 * EMBLEM.naturalHeight / EMBLEM.naturalWidth);
  }
  ["t-speed", "t-angle", "t-power", "t-cd"].forEach((id) => B(id).addEventListener("input", tune));
  tune();
}
