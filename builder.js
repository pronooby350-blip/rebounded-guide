// Gameplay builder: turns the form into one Studio command-bar script.
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

const SPEED = {
  dash: ["Dash speed", 90], steal: ["Lunge speed", 70], dribble: ["Side-step speed", 60],
  shot: ["Shot speed", 150], curve: ["Shot speed", 140], custom: ["Speed", 50],
};
const EXPLAIN = {
  dash: "Pushes you the way you face for 0.25s. Speed = how far. Lesson 01 explains ctx.Dash.",
  steal: "Only works without the ball. Lunges forward, then checks the tackle hitbox for 0.35s and takes the ball if the holder is in it. Misses players mid-dribble. Lesson 02.",
  dribble: "Only works with the ball. Side-steps left or right at random and makes you untackleable for 0.5s. Lesson 03.",
  shot: "Fires where you aim. Aiming higher adds up to 30% power. If you don't have the ball it shoots a loose ball within 20 studs. Lesson 05.",
  curve: "Aims 12° right, then bends back left in the air. Great for going round a keeper. Lesson 05 task.",
  custom: "Makes the folders and an empty Run(ctx). Write your own code in Studio after.",
};
const STARTERS = [
  { name: "MonsterDribble", type: "dribble", key: "1", cd: 5, vfx: ["Ball", "RightLeg"], color: "#ffd23f" },
  { name: "Roulette", type: "dash", key: "2", cd: 4, vfx: ["HRP"], color: "#ffffff" },
  { name: "SnapShot", type: "curve", key: "3", cd: 10, vfx: ["Ball", "Explosion"], color: "#ffd23f" },
];

const clean = (s, fallback) => (s || "").replace(/[^A-Za-z0-9_]/g, "") || fallback;
const text = (s) => JSON.stringify((s || "").replace(/[^\x20-\x7E]/g, ""));
const assetId = (s) => {
  const n = (s || "").match(/\d{3,}/);
  return n ? `rbxassetid://${n[0]}` : "";
};

// ---------- move cards ----------
const list = $("#move-list");
function addMove(preset = {}) {
  if (list.children.length >= 4) return;
  const card = $("#move-tpl").content.firstElementChild.cloneNode(true);
  const type = preset.type || "dash";
  $(".m-name", card).value = preset.name || `Move${list.children.length + 1}`;
  $(".m-type", card).value = type;
  $(".m-key", card).value = preset.key || String(list.children.length + 1);
  $(".m-cd", card).value = preset.cd ?? 6;
  $(".m-speed", card).value = SPEED[type][1];
  $(".m-color", card).value = preset.color || "#ffffff";
  (preset.vfx || []).forEach((v) => { const b = $(`.vfx-row input[value="${v}"]`, card); if (b) b.checked = true; });
  card.dataset.type = type;
  $(".mc-del", card).onclick = () => { card.remove(); refresh(); };
  card.addEventListener("input", (e) => {
    if (e.target.classList.contains("m-type")) {
      $(".m-speed", card).value = SPEED[e.target.value][1];
      card.dataset.type = e.target.value;
    }
    refresh();
  });
  list.appendChild(card);
  refresh();
}
$("#add-move").onclick = () => addMove();

// ---------- move code ----------
function moveSource(type, flow) {
  const fwd = "\t\tlocal look = ctx.Root.CFrame.LookVector\n\t\tlocal forward = Vector3.new(look.X, 0, look.Z).Unit\n";
  const boost = flow ? "\t\tif ctx.InFlow then\n\t\t\tspeed *= 1.5\n\t\tend\n" : "";
  const shotHead = "local ShotMath = require(game.ReplicatedStorage.BLFramework.Modules.ShotMath)\n\n";
  let head = "", body;
  switch (type) {
    case "dash":
      body = `${fwd}\t\tlocal speed = ctx.Values.Speed\n${boost}\t\tctx.Dash(forward, speed, 0.25)\n\t\treturn true`;
      break;
    case "steal":
      body = `\t\tif ctx.HasBall then\n\t\t\treturn false\n\t\tend\n${fwd}\t\tlocal speed = ctx.Values.Speed\n${boost}\t\tctx.Dash(forward, speed, 0.3)\n\t\tctx.Steal("Tackle", 0.35, 1)\n\t\treturn true`;
      break;
    case "dribble":
      body = `\t\tif not ctx.HasBall then\n\t\t\treturn false\n\t\tend\n\t\tlocal right = ctx.Root.CFrame.RightVector\n\t\tlocal side = Vector3.new(right.X, 0, right.Z).Unit\n\t\tif math.random() < 0.5 then\n\t\t\tside = -side\n\t\tend\n\t\tlocal speed = ctx.Values.Speed\n${boost}\t\tctx.IFrames(0.5)\n\t\tctx.Dash(side, speed, 0.2)\n\t\treturn true`;
      break;
    case "shot":
      head = shotHead;
      body = `\t\tlocal aim = ShotMath.AimFor(ctx, 20)\n\t\tif not aim then\n\t\t\treturn false\n\t\tend\n\t\tlocal dir, height = ShotMath.Pitch(aim, 2, 35)\n\t\tlocal speed = ctx.Values.Speed * (1 + height * 0.3) * ctx.Power\n${boost}\t\tctx.Shoot(dir * speed)\n\t\treturn true`;
      break;
    case "curve":
      head = shotHead;
      body = `\t\tlocal aim = ShotMath.AimFor(ctx, 20)\n\t\tif not aim then\n\t\t\treturn false\n\t\tend\n\t\tlocal dir = ShotMath.Pitch(aim, 2, 25)\n\t\tdir = ShotMath.Turn(dir, -12)\n\t\tlocal speed = ctx.Values.Speed * ctx.Power\n${boost}\t\tctx.Shoot(dir * speed, ShotMath.Curve(dir, 90, 1))\n\t\treturn true`;
      break;
    default:
      body = "\t\t-- your code here (see the Abilities guide)\n\t\treturn true";
  }
  return `${head}return {\n\tRun = function(ctx)\n${body}\n\tend,\n}`;
}

function flowSource(iframe) {
  if (!iframe) return "return {\n\tOnStart = function(ctx) end,\n\tOnEnd = function(ctx) end,\n}";
  return 'return {\n\tOnStart = function(ctx)\n\t\tctx.Character:SetAttribute("IFrame", true)\n\tend,\n\tOnEnd = function(ctx)\n\t\tctx.Character:SetAttribute("IFrame", nil)\n\tend,\n}';
}

// ---------- read form ----------
function read() {
  const moves = $$(".move-card", list).map((c, i) => ({
    name: clean($(".m-name", c).value, `Move${i + 1}`),
    type: $(".m-type", c).value,
    key: $(".m-key", c).value,
    cd: +$(".m-cd", c).value || 0,
    speed: +$(".m-speed", c).value,
    flow: $(".m-flow", c).checked,
    anim: assetId($(".m-anim", c).value),
    sound: assetId($(".m-sound", c).value),
    vfx: $$(".vfx-row input[type=checkbox]:checked", c).map((b) => b.value),
    color: $(".m-color", c).value,
  }));
  return {
    id: clean($("#s-id").value, "MyStyle"),
    title: $("#s-title").value,
    rarity: $("#s-rarity").value,
    flowName: $("#s-flowname").value,
    flow: {
      dur: +$("#f-dur").value, speed: +$("#f-speed").value, power: +$("#f-power").value,
      charge: +$("#f-charge").value, fov: +$("#f-fov").value, iframe: $("#f-iframe").checked,
      color: $("#f-color").value,
    },
    moves,
  };
}

// ---------- generate ----------
const SLOT = { 1: "One", 2: "Two", 3: "Three", 4: "Four" };

function studioScript(d) {
  const L = [];
  L.push(`-- Rebounded gameplay builder: ${d.id}`);
  L.push("-- Paste into View > Command Bar and press Enter.");
  L.push('local BL = game.ReplicatedStorage.BLFramework');
  L.push('local T = BL.Templates');
  L.push('local HS = game:GetService("ChangeHistoryService")');
  L.push('local id = HS:TryBeginRecording("Build character")');
  L.push("");
  L.push(`local old = BL.Characters:FindFirstChild(${text(d.id)})`);
  L.push("if old then old:Destroy() end");
  L.push("");
  L.push("local function num(folder, name, value)");
  L.push('\tlocal v = folder:FindFirstChild(name) or Instance.new("NumberValue")');
  L.push("\tv.Name = name");
  L.push("\tv.Value = value");
  L.push("\tv.Parent = folder");
  L.push("end");
  L.push("");
  L.push("local function burst(folder, hex)");
  L.push('\tlocal p = Instance.new("ParticleEmitter")');
  L.push("\tp.Color = ColorSequence.new(Color3.fromHex(hex))");
  L.push("\tp.LightEmission = 1");
  L.push("\tp.Rate = 0");
  L.push("\tp.Speed = NumberRange.new(10, 22)");
  L.push("\tp.Lifetime = NumberRange.new(0.25, 0.5)");
  L.push("\tp.Size = NumberSequence.new(1.2, 0)");
  L.push("\tp.SpreadAngle = Vector2.new(180, 180)");
  L.push('\tp:SetAttribute("EmitCount", 25)');
  L.push("\tp.Parent = folder");
  L.push("end");
  L.push("");
  L.push("local char = T._TemplateCharacter:Clone()");
  L.push(`char.Name = ${text(d.id)}`);
  L.push(`char.Rarity.Value = ${text(d.rarity)}`);
  L.push("");
  d.moves.forEach((m) => {
    L.push(`-- ${m.name} (${m.type}, key ${m.key})`);
    L.push("do");
    L.push("\tlocal m = T._TemplateMove:Clone()");
    L.push(`\tm.Name = ${text(m.name)}`);
    L.push(`\tnum(m.Values, "Keybind", ${m.key})`);
    L.push(`\tnum(m.Values, "Cooldown", ${m.cd})`);
    L.push(`\tnum(m.Values, "Speed", ${m.speed})`);
    if (m.anim) L.push(`\tm.Animation.AnimationId = "${m.anim}"`);
    if (m.sound) L.push(`\tm.SFX.Activate.SoundId = "${m.sound}"`);
    m.vfx.forEach((v) => L.push(`\tburst(m.VFX.${v}, "${m.color}")`));
    L.push(`\tm.move.Source = [==[\n${moveSource(m.type, m.flow)}\n]==]`);
    L.push("\tm.Parent = char.Moves");
    L.push("end");
    L.push("");
  });
  const f = d.flow;
  L.push("-- Flow");
  L.push("local fv = char.Flow.Values");
  L.push(`num(fv, "Duration", ${f.dur})`);
  L.push(`num(fv, "SpeedBonus", ${f.speed})`);
  L.push(`num(fv, "PowerMultiplier", ${f.power})`);
  L.push(`num(fv, "ChargeRate", ${f.charge})`);
  L.push(`num(fv, "FOV", ${f.fov})`);
  L.push(`burst(char.Flow.VFX.HRP, "${f.color}")`);
  L.push("do");
  L.push('\tlocal aura = Instance.new("ParticleEmitter")');
  L.push(`\taura.Color = ColorSequence.new(Color3.fromHex("${f.color}"))`);
  L.push("\taura.LightEmission = 1");
  L.push("\taura.Rate = 30");
  L.push("\taura.Speed = NumberRange.new(2, 4)");
  L.push("\taura.Lifetime = NumberRange.new(0.6, 1)");
  L.push("\taura.Size = NumberSequence.new(0.8, 0)");
  L.push("\taura.Parent = char.Flow.VFX.Aura");
  L.push("end");
  L.push(`char.Flow.flow.Source = [==[\n${flowSource(f.iframe)}\n]==]`);
  L.push("");
  L.push("char.Parent = BL.Characters");
  L.push("if id then HS:FinishRecording(id, Enum.FinishRecordingOperation.Commit) end");
  L.push("local Selection = game:GetService(\"Selection\")");
  L.push("Selection:Set({char})");
  L.push(`print("Built ${d.id} with ${d.moves.length} move(s). Play and type ;${d.id.toLowerCase()}")`);
  return L.join("\n");
}

function infoEntry(d) {
  const L = [`${d.id} = {`, `\tName = ${text(d.title)},`, `\tRarity = ${text(d.rarity)},`, `\tFlowName = ${text(d.flowName)},`, "\tMoveset = {"];
  [...d.moves].sort((a, b) => a.key - b.key).forEach((m) => {
    L.push(`\t\t["${SLOT[m.key]}"] = {Name = ${text(m.name.replace(/([a-z])([A-Z])/g, "$1 $2"))}, Key = "${m.key}"},`);
  });
  L.push("\t},", "},");
  return L.join("\n");
}

function tree(d) {
  const L = ["BLFramework/Characters/", `└─ ${d.id}/`, `   ├─ Rarity = "${d.rarity}"`, "   ├─ Moves/"];
  d.moves.forEach((m, i) => {
    const last = i === d.moves.length - 1;
    L.push(`   │  ${last ? "└─" : "├─"} ${m.name}/   key ${m.key} · ${m.type} · ${m.cd}s`);
    const p = `   │  ${last ? "   " : "│  "}`;
    L.push(`${p}├─ Values/   Keybind, Cooldown, Speed = ${m.speed}`);
    L.push(`${p}├─ Animation ${m.anim || "(empty)"}`);
    L.push(`${p}├─ SFX/Activate ${m.sound || "(empty)"}`);
    L.push(`${p}├─ VFX/ ${m.vfx.length ? m.vfx.join(", ") : "(none)"}`);
    L.push(`${p}└─ move`);
  });
  const f = d.flow;
  L.push("   └─ Flow/", `      ├─ Values/  Duration ${f.dur}, SpeedBonus ${f.speed}, Power ×${f.power}, ChargeRate ${f.charge}, FOV ${f.fov}`);
  L.push(`      ├─ VFX/HRP + Aura (${f.color})`, `      └─ flow ${f.iframe ? "(can't be tackled)" : ""}`);
  return L.join("\n");
}

// ---------- warnings + refresh ----------
function refresh() {
  $$(".move-card", list).forEach((c, i) => {
    $(".mc-num", c).textContent = `Move ${i + 1}`;
    const t = $(".m-type", c).value;
    $(".m-speed-l", c).textContent = SPEED[t][0];
    $(".m-speed-o", c).textContent = $(".m-speed", c).value;
    $(".m-explain", c).textContent = EXPLAIN[t];
  });
  $("#add-move").hidden = list.children.length >= 4;
  [["f-dur", 0], ["f-speed", 0], ["f-power", 2], ["f-charge", 1], ["f-fov", 0]].forEach(([id, dp]) => {
    $(`#${id}-o`).textContent = (+$(`#${id}`).value).toFixed(dp);
  });

  const d = read();
  const keys = d.moves.map((m) => m.key);
  $$(".move-card", list).forEach((c, i) => c.classList.toggle("clash", keys.indexOf(keys[i]) !== i));

  $("#o-studio").textContent = studioScript(d);
  $("#o-info").textContent = infoEntry(d);
  $("#o-tree").textContent = tree(d);
}

["#style", "#flowset"].forEach((s) => $(s).addEventListener("input", refresh));

// output tabs
const labels = { "o-studio": "Paste into the command bar", "o-info": "Add to Shared.CharactersInfo", "o-tree": "Preview" };
let current = "o-studio";
$$(".tab").forEach((t) => t.addEventListener("click", () => {
  current = t.dataset.tab;
  $$(".tab").forEach((x) => x.classList.toggle("on", x === t));
  $$(".out pre").forEach((p) => (p.hidden = !p.querySelector(`#${current}`)));
  $("#o-label").textContent = labels[current];
}));
$("#o-copy").addEventListener("click", () => {
  navigator.clipboard.writeText($(`#${current}`).textContent).then(() => {
    $("#o-copy").textContent = "Copied";
    setTimeout(() => ($("#o-copy").textContent = "Copy"), 1200);
  });
});

STARTERS.forEach(addMove);
