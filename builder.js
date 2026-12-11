// Gameplay builder: turns the form into one Studio command-bar script.
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

const SPEED = {
  dash: ["Dash speed", 90], steal: ["Lunge speed", 70], dribble: ["Side-step speed", 60],
  shot: ["Shot speed", 210], curve: ["Shot speed", 190], predict: ["Duration (s)", 30], counter: ["Dodge speed", 70], custom: ["Speed", 50],
};
const EXPLAIN = {
  dash: "Pushes you the way you face for 0.25s. Speed = how far. Lesson 01 explains ctx.Dash.",
  steal: "Only works without the ball. Lunges forward, then checks the tackle hitbox for 0.35s and takes the ball if the holder is in it. Misses players mid-dribble. Lesson 02.",
  dribble: "Only works with the ball. Side-steps left or right at random and makes you untackleable for 0.5s. Lesson 03.",
  shot: "Plays the animation and kicks on its \"Hit\" event (or after 0.35s if it has none). Aiming higher adds up to 30% power. Works off a loose ball within 20 studs. Lesson 05.",
  curve: "Kicks on the animation's \"Hit\" event, aims 20° right, then bends hard back left in the air. Great for going round a keeper. Lesson 05 task.",
  predict: "Like Isagi's Meta Vision. Turns on for the duration you set (slider). While on, every time the ball is shot or loose you see its real path and a spinning marker where it lands. Hidden while someone has the ball. Best on T.",
  counter: "Only with the ball. Opens a counter window: if someone slides into you during it, you dodge to the side and keep the ball. With 'Punish' on, the tackler is stunned. If nobody tackles, there's no punishment: no cooldown, no stun, you can use it again straight away.",
  custom: "Makes the folders and an empty Run(ctx). Write your own code in Studio after.",
};
const STARTERS = [
  { name: "MonsterDribble", type: "dribble", key: "1", cd: 5, vfx: ["Ball", "RightLeg"], color: "#ffd23f" },
  { name: "Roulette", type: "dash", key: "2", cd: 4, vfx: ["HRP"], color: "#ffffff", ghosts: "#ffd23f" },
  { name: "SnapShot", type: "curve", key: "3", cd: 10, vfx: ["Ball", "Explosion"], color: "#ffd23f" },
  { name: "MonsterInstinct", type: "dribble", key: "5", cd: 14, vfx: ["HRP"], color: "#ff3d9a" },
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
  const LEGACY = { HRP: "HumanoidRootPart", Explosion: "Ball" };
  (preset.vfx || []).forEach((v) => { const b = $(`.limb-chips input[value="${LEGACY[v] || v}"]`, card); if (b) b.checked = true; });
  $(".m-path", card).dataset.auto = "1";
  $(".g-on", card).addEventListener("change", (e) => ($(".ghost-row", card).hidden = !e.target.checked));
  if (preset.ghosts) { $(".g-on", card).checked = true; $(".ghost-row", card).hidden = false; $(".g-color", card).value = preset.ghosts; }
  $(".limb-chips", card).addEventListener("change", () => syncLimbs(card));
  $(".ev-add", card).onclick = () => { addEvent(card, { name: "Hit", time: 0.35, actions: [] }); refresh(); };
  $(".r-on", card).addEventListener("change", (e) => ($(".react-row", card).hidden = !e.target.checked));
  $(".m-path", card).addEventListener("input", (e) => { e.target.dataset.auto = e.target.value ? "" : "1"; });
  if (type === "shot" || type === "curve") SHOT_EVENTS.forEach((e) => addEvent(card, e));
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
  syncLimbs(card);
}
$("#add-move").onclick = () => addMove();

// ---------- limb VFX rows + animation events ----------
const LIMB_LABEL = { HumanoidRootPart: "Body (HRP)", RightLeg: "Right leg", LeftLeg: "Left leg", RightFoot: "Right foot", LeftFoot: "Left foot", RightArm: "Right arm", LeftArm: "Left arm" };
function syncLimbs(card) {
  const box = $(".limb-rows", card);
  const want = $$(".limb-chips input:checked", card).map((b) => b.value);
  $$(".limb-row", box).forEach((r) => { if (!want.includes(r.dataset.limb)) box.removeChild(r); });
  want.forEach((limb) => {
    if ($(`.limb-row[data-limb="${limb}"]`, box)) return;
    const shot = ["shot", "curve"].includes($(".m-type", card).value);
    const r = document.createElement("div");
    r.className = "limb-row"; r.dataset.limb = limb;
    r.innerHTML = `<b>${LIMB_LABEL[limb] || limb}</b>
      <label>Mode <select class="l-mode"><option value="Emit">Emit (burst)</option><option value="Stay">Stay on</option></select></label>
      <label class="l-count-l">Emit count <input class="l-count" type="number" min="1" max="200" value="25"></label>
      <label>Stays for (s) <input class="l-life" type="number" min="0.1" max="30" step="0.1" value="1.5"></label>
      <label>Plays on <input class="l-event" list="ev-names" value="${limb === "Ball" && shot ? "Hit" : "Start"}" maxlength="24"></label>`;
    $(".l-mode", r).addEventListener("change", () => ($(".l-count-l", r).hidden = $(".l-mode", r).value === "Stay"));
    box.appendChild(r);
  });
  refresh();
}
// ---------- animation events: each event has a list of actions ----------
const ACTIONS = {
  Zoom: { label: "Zoom in", fields: [["Fov", "FOV to", 55], ["Time", "Over (s)", 0.15], ["Hold", "Hold (s, 0 = until Release zoom)", 0]] },
  ReleaseZoom: { label: "Release zoom", fields: [["Time", "Back over (s)", 0.3]] },
  Shoot: { label: "Shoot the ball", fields: [] },
  Shake: { label: "Camera shake", fields: [["Strength", "Strength (0-10)", 4], ["Time", "For (s)", 0.3]] },
  Sound: { label: "Play sound", fields: [["SoundId", "Sound id", ""], ["Volume", "Volume", 1]] },
  Dash: { label: "Dash", fields: [["Direction", "Direction", "Forward"], ["Speed", "Speed", 80], ["Time", "For (s)", 0.2]] },
};
function addAction(evRow, a) {
  const def = ACTIONS[a.type];
  const r = document.createElement("div");
  r.className = "act-row"; r.dataset.type = a.type;
  r.innerHTML = `<b>${def.label}</b>` + def.fields.map(([k, l, d]) => {
    const v = a[k] ?? d;
    if (k === "Direction") return `<label>${l} <select data-k="${k}">${["Forward", "Back", "Left", "Right"].map((o) => `<option${o === v ? " selected" : ""}>${o}</option>`).join("")}</select></label>`;
    if (k === "SoundId") return `<label>${l} <input data-k="${k}" value="${v}" placeholder="rbxassetid://..." maxlength="40"></label>`;
    return `<label>${l} <input data-k="${k}" type="number" step="any" value="${v}"></label>`;
  }).join("") + (def.fields.length ? "" : `<span class="act-note">the ball is kicked on this event</span>`) + `<button type="button" class="act-del" title="Remove action">✕</button>`;
  $(".act-del", r).onclick = () => { r.parentNode.removeChild(r); refresh(); };
  $(".acts", evRow).appendChild(r);
}
function addEvent(card, e) {
  const r = document.createElement("div");
  r.className = "ev-block";
  r.innerHTML = `<div class="ev-top">
      <label>When the animation reaches <input class="e-name" list="ev-names" value="${e.name}" maxlength="24"></label>
      <label>Backup time (s) <small>if the event isn't in the animation</small><input class="e-time" type="number" min="0" max="5" step="0.05" value="${e.time}"></label>
      <button type="button" class="ev-del" title="Remove event">Remove event</button>
    </div>
    <div class="acts"></div>
    <label class="act-add">Add an action: <select class="act-pick"><option value="">choose…</option>${Object.entries(ACTIONS).map(([k, d]) => `<option value="${k}">${d.label}</option>`).join("")}</select></label>`;
  $(".ev-del", r).onclick = () => { r.parentNode.removeChild(r); refresh(); };
  $(".act-pick", r).addEventListener("change", (ev) => { if (ev.target.value) { addAction(r, { type: ev.target.value }); ev.target.value = ""; refresh(); } });
  (e.actions || []).forEach((a) => addAction(r, a));
  $(".ev-rows", card).appendChild(r);
}
const SHOT_EVENTS = [
  { name: "Windup", time: 0.1, actions: [{ type: "Zoom", Fov: 55, Time: 0.15, Hold: 0 }] },
  { name: "Hit", time: 0.35, actions: [{ type: "Shoot" }, { type: "Shake", Strength: 4, Time: 0.3 }, { type: "ReleaseZoom", Time: 0.3 }] },
];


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
      body = `\t\tlocal aim = ShotMath.AimFor(ctx, 20)\n\t\tif not aim then\n\t\t\treturn false\n\t\tend\n\t\tlocal dir = ShotMath.Pitch(aim, 2, 25)\n\t\tdir = ShotMath.Turn(dir, -20)\n\t\tlocal speed = ctx.Values.Speed * ctx.Power\n${boost}\t\tctx.Shoot(dir * speed, ShotMath.Curve(dir, 200, 1))\n\t\treturn true`;
      break;
    case "predict":
      return PREDICT_SRC;
    case "counter":
      return counterSource(flow);
    default:
      body = "\t\t-- your code here (see the Abilities guide)\n\t\treturn true";
  }
  return `${head}return {\n\tRun = function(ctx)\n${body}\n\tend,\n}`;
}

const PREDICT_SRC = `-- T SPECIAL: META VISION
-- Turns on for Values.Duration seconds (default 30). While it's on, you see the ball's real path
-- and a spinning marker where it lands, but only when the ball has been shot or nobody has it.
-- The moment someone picks the ball up, the path disappears until it's loose again.
-- Change Values/Duration to make it last longer or shorter.

return {
	Run = function(ctx)
		local duration = ctx.Values.Duration or 30
		ctx.Player:SetAttribute("MetaVisionUntil", workspace:GetServerTimeNow() + duration)
		return true
	end,
}`;

function counterSource(flow) {
  return `-- COUNTER DRIBBLE
-- Opens a counter window (Values.Window seconds). If someone slides into you during it, you dodge
-- sideways, keep the ball and (if Values.Punish is true) the tackler is stunned for Values.Stun seconds.
local Players = game:GetService("Players")

local RANGE = 8 -- how close the tackler has to be (studs)

return {
	Run = function(ctx)
		if not ctx.HasBall then
			return false
		end
		local v = ctx.Values
		ctx.IFrames(v.Window)

		local started = os.clock()
		repeat
			for _, other in Players:GetPlayers() do
				local char = other.Character
				local root = char and char:FindFirstChild("HumanoidRootPart")
				if other ~= ctx.Player and root and char:GetAttribute("Sliding")
					and (root.Position - ctx.Root.Position).Magnitude <= RANGE then
					-- countered: dodge to the side away from the tackler
					local away = ctx.Root.Position - root.Position
					local right = ctx.Root.CFrame.RightVector
					local side = Vector3.new(right.X, 0, right.Z).Unit
					if side:Dot(away) < 0 then
						side = -side
					end
					local speed = v.Speed${flow ? "\n\t\t\t\t\tif ctx.InFlow then\n\t\t\t\t\t\tspeed *= 1.5\n\t\t\t\t\tend" : ""}
					ctx.IFrames(0.5)
					ctx.Dash(side, speed, 0.2)
					if v.Punish then
						char:SetAttribute("stunnedUntil", workspace:GetServerTimeNow() + v.Stun)
					end
					return true
				end
			end
			task.wait()
		until os.clock() - started >= v.Window
		-- missed (nobody tackled): no punishment, no cooldown, use it again straight away
		return false
	end,
}`;
}

function flowSource(iframe) {
  if (!iframe) return "return {\n\tOnStart = function(ctx) end,\n\tOnEnd = function(ctx) end,\n}";
  return 'return {\n\tOnStart = function(ctx)\n\t\tctx.Character:SetAttribute("IFrame", true)\n\tend,\n\tOnEnd = function(ctx)\n\t\tctx.Character:SetAttribute("IFrame", nil)\n\tend,\n}';
}

// ---------- "when tackled" reaction, added to any move's script ----------
function withReaction(src, r, type) {
  if (!r || type === "counter") return src;
  const dir = {
    Forward: "look",
    Away: "(ctx.Root.Position - root.Position)",
    Left: "-ctx.Root.CFrame.RightVector",
    Right: "ctx.Root.CFrame.RightVector",
    Past: "(root.Position - ctx.Root.Position)",
  }[r.dir];
  const watcher = `-- WHEN TACKLED: for ${r.win}s after the move starts, if someone slides into you,
-- you dash ${r.dir === "Forward" ? "in front" : r.dir === "Past" ? "past the tackler" : r.dir.toLowerCase()} and keep the ball${r.stun > 0 ? ` and the tackler is stunned for ${r.stun}s` : ""}.
local function watchTackle(ctx)
	ctx.IFrames(${r.win})
	task.spawn(function()
		local started = os.clock()
		repeat
			for _, other in game:GetService("Players"):GetPlayers() do
				local char = other.Character
				local root = char and char:FindFirstChild("HumanoidRootPart")
				if other ~= ctx.Player and root and char:GetAttribute("Sliding")
					and (root.Position - ctx.Root.Position).Magnitude <= 8 then
					local look = ctx.Root.CFrame.LookVector
					local d = ${dir}
					d = Vector3.new(d.X, 0, d.Z)
					if d.Magnitude < 0.01 then
						d = Vector3.new(look.X, 0, look.Z)
					end
					ctx.IFrames(0.5)
					ctx.Dash(d.Unit, ${r.speed}, 0.25)${r.stun > 0 ? `
					char:SetAttribute("stunnedUntil", workspace:GetServerTimeNow() + ${r.stun})` : ""}
					return
				end
			end
			task.wait()
		until os.clock() - started >= ${r.win}
	end)
end

`;
  // only watch when the move actually went off (no free i-frames from a failed press)
  const end = src.lastIndexOf("\n\tend,\n}");
  const body = src.slice(0, end).replace("\tRun = function(ctx)\n", "\tRun = function(ctx)\n\t\tlocal used = (function()\n");
  return watcher + body + "\n\t\tend)()\n\t\tif used then\n\t\t\twatchTackle(ctx)\n\t\tend\n\t\treturn used\n\tend,\n}";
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
    path: $(".m-path", c).value.trim().replace(/^ReplicatedStorage[./]/, "").replace(/\./g, "/"),
    limbs: $$(".limb-row", c).map((r) => ({ limb: r.dataset.limb, mode: $(".l-mode", r).value, count: +$(".l-count", r).value || 20, life: +$(".l-life", r).value || 1.5, event: clean($(".l-event", r).value, "Start") })),
    events: $$(".ev-block", c).map((r) => ({ name: clean($(".e-name", r).value, "Hit"), time: +$(".e-time", r).value || 0,
      actions: $$(".act-row", r).map((a) => { const o = { type: a.dataset.type }; $$("[data-k]", a).forEach((i) => (o[i.dataset.k] = i.type === "number" ? +i.value || 0 : i.value)); return o; }) })),
    react: $(".r-on", c).checked ? { win: +$(".r-win", c).value || 0.6, dir: $(".r-dir", c).value, speed: +$(".r-speed", c).value || 90, stun: +$(".r-stun", c).value || 0 } : null,
    ghosts: $(".g-on", c).checked ? { event: clean($(".g-event", c).value, "Start"), count: +$(".g-count", c).value || 5, interval: +$(".g-int", c).value || 0.05, fade: +$(".g-fade", c).value || 0.4, tr: +$(".g-tr", c).value, mat: $(".g-mat", c).value, color: $(".g-color", c).value } : null,
    iframes: +$(".m-if", c).value || 0,
    iframesDelay: +$(".m-ifd", c).value || 0,
    ballIframes: +$(".m-bif", c).value || 0,
    color: $(".m-color", c).value,
    punish: $(".m-punish", c).checked,
    stun: +$(".m-stun", c).value || 0,
    window: +$(".m-window", c).value || 0.6,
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
const SLOT = { 1: "One", 2: "Two", 3: "Three", 4: "Four", 5: "T", 6: "Y" };
const KEYNAME = (k) => (k == 5 ? "T" : k == 6 ? "Y" : String(k));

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
  L.push("-- finds or makes ReplicatedStorage/<path>");
  L.push("local function folderAt(path)");
  L.push("\tlocal node = game.ReplicatedStorage");
  L.push('\tfor name in string.gmatch(path, "[^/]+") do');
  L.push('\t\tlocal f = node:FindFirstChild(name) or Instance.new("Folder")');
  L.push("\t\tf.Name = name");
  L.push("\t\tf.Parent = node");
  L.push("\t\tnode = f");
  L.push("\tend");
  L.push("\treturn node");
  L.push("end");
  L.push("");
  L.push("-- one folder per limb. Keeps effects you already put in there.");
  L.push("local function limbFx(root, limb, mode, count, life, event, hex)");
  L.push('\tlocal f = root:FindFirstChild(limb) or Instance.new("Folder")');
  L.push("\tf.Name = limb");
  L.push('\tf:SetAttribute("Mode", mode) -- "Emit" = burst once, "Stay" = stays on');
  L.push('\tf:SetAttribute("EmitCount", count)');
  L.push('\tf:SetAttribute("Lifetime", life) -- seconds it stays on the limb');
  L.push('\tf:SetAttribute("Event", event) -- "Start" or an animation event name');
  L.push("\tif #f:GetChildren() == 0 then");
  L.push("\t\tburst(f, hex)");
  L.push('\t\tf:FindFirstChildOfClass("ParticleEmitter").Name = "Placeholder"');
  L.push("\tend");
  L.push("\tf.Parent = root");
  L.push("end");
  L.push("");
  L.push("-- an animation event (named like the marker in your animation) with a list of actions");
  L.push("local function animEvent(parent, name, time, actions)");
  L.push('\tlocal c = Instance.new("Configuration")');
  L.push("\tc.Name = name");
  L.push('\tc:SetAttribute("Time", time) -- backup: plays after this many seconds if the event never fires');
  L.push("\tfor i, a in actions do");
  L.push('\t\tlocal x = Instance.new("Configuration")');
  L.push('\t\tx.Name = string.format("%02d_%s", i, a.Type)');
  L.push("\t\tfor k, v in a do");
  L.push("\t\t\tx:SetAttribute(k, v)");
  L.push("\t\tend");
  L.push("\t\tx.Parent = c");
  L.push("\tend");
  L.push("\tc.Parent = parent");
  L.push("end");
  L.push("");
  L.push("local char = T._TemplateCharacter:Clone()");
  L.push(`char.Name = ${text(d.id)}`);
  L.push(`char.Rarity.Value = ${text(d.rarity)}`);
  L.push("");
  d.moves.forEach((m) => {
    L.push(`-- ${m.name} (${m.type}, key ${KEYNAME(m.key)})`);
    L.push("do");
    L.push("\tlocal m = T._TemplateMove:Clone()");
    L.push(`\tm.Name = ${text(m.name)}`);
    L.push(`\tnum(m.Values, "Keybind", ${m.key})`);
    L.push(`\tnum(m.Values, "Cooldown", ${m.cd})`);
    L.push(`\tnum(m.Values, "Speed", ${m.speed})`);
    if (m.type === "predict") L.push(`\tnum(m.Values, "Duration", ${m.speed})`);
    if (m.type === "counter") {
      L.push(`\tnum(m.Values, "Window", ${m.window})`);
      L.push(`\tnum(m.Values, "Stun", ${m.stun})`);
      L.push('\tlocal punish = Instance.new("BoolValue")');
      L.push('\tpunish.Name = "Punish"');
      L.push(`\tpunish.Value = ${m.punish}`);
      L.push("\tpunish.Parent = m.Values");
    }
    if (m.type === "shot" || m.type === "curve") {
      L.push('\tlocal hitWait = m.Values:FindFirstChild("WaitForHit") or Instance.new("BoolValue")');
      L.push('\thitWait.Name = "WaitForHit"');
      L.push("\thitWait.Value = true -- kick on the animation's Hit event");
      L.push("\thitWait.Parent = m.Values");
      L.push('\tnum(m.Values, "HitTime", 0.35)');
      const shootEv = m.events.find((e) => e.actions.some((a) => a.type === "Shoot"));
      L.push('\tlocal hitEvent = Instance.new("StringValue")');
      L.push('\thitEvent.Name = "HitEvent"');
      L.push(`\thitEvent.Value = ${text(shootEv ? shootEv.name : "Hit")} -- the animation event that kicks the ball`);
      L.push("\thitEvent.Parent = m.Values");
      if (shootEv) L.push(`\tm.Values.HitTime.Value = ${shootEv.time || 0.35}`);
    }
    if (m.anim) L.push(`\tm.Animation.AnimationId = "${m.anim}"`);
    if (m.sound) L.push(`\tm.SFX.Activate.SoundId = "${m.sound}"`);
    if (m.iframes > 0) { L.push(`\tnum(m.Values, "IFrames", ${m.iframes})`); L.push(`\tnum(m.Values, "IFramesDelay", ${m.iframesDelay})`); }
    if ((m.type === "shot" || m.type === "curve") && m.ballIframes > 0) L.push(`\tnum(m.Values, "BallIFrames", ${m.ballIframes})`);
    if (m.limbs.length) {
      L.push(`\t-- VFX: ReplicatedStorage/${m.path}/<limb>. Swap the placeholder particles for your own 3D effects.`);
      L.push(`\tm:SetAttribute("VfxPath", ${text(m.path)})`);
      L.push(`\tlocal vfxRoot = folderAt(${text(m.path)})`);
      m.limbs.forEach((l) => {
        L.push(`\tlimbFx(vfxRoot, ${text(l.limb)}, ${text(l.mode)}, ${l.count}, ${l.life}, ${text(l.event)}, "${m.color}")`);
      });
    }
    if (m.ghosts) {
      const g = m.ghosts;
      L.push("\t-- after-images: fading ghost copies of the player");
      L.push('\tlocal ghosts = Instance.new("Configuration")');
      L.push('\tghosts.Name = "Afterimages"');
      L.push(`\tghosts:SetAttribute("Event", ${text(g.event)})`);
      L.push(`\tghosts:SetAttribute("Count", ${g.count})`);
      L.push(`\tghosts:SetAttribute("Interval", ${g.interval})`);
      L.push(`\tghosts:SetAttribute("Fade", ${g.fade})`);
      L.push(`\tghosts:SetAttribute("Transparency", ${g.tr})`);
      L.push(`\tghosts:SetAttribute("Material", "${g.mat}")`);
      L.push(`\tghosts:SetAttribute("Color", Color3.fromHex("${g.color}"))`);
      L.push("\tghosts.Parent = m");
    }
    if (m.events.length) {
      L.push('\tlocal events = Instance.new("Folder")');
      L.push('\tevents.Name = "Events"');
      m.events.forEach((e) => {
        const acts = e.actions.map((a) => "{ " + Object.entries(a).map(([k, v]) => `${k === "type" ? "Type" : k} = ${typeof v === "number" ? v : text(String(v))}`).join(", ") + " }");
        L.push(`\tanimEvent(events, ${text(e.name)}, ${e.time}, { ${acts.join(", ")} })`);
      });
      L.push("\tevents.Parent = m");
    }
    L.push(`\tm.move.Source = [==[\n${withReaction(moveSource(m.type, m.flow), m.react, m.type)}\n]==]`);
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
  L.push(`print("Built ${d.id} with ${d.moves.length} move(s). Play, type ;style me ${d.id} and ;ball")`);
  return L.join("\n");
}

function infoEntry(d) {
  const L = [`${d.id} = {`, `\tName = ${text(d.title)},`, `\tRarity = ${text(d.rarity)},`, `\tFlowName = ${text(d.flowName)},`, "\tMoveset = {"];
  [...d.moves].sort((a, b) => a.key - b.key).forEach((m) => {
    L.push(`\t\t["${SLOT[m.key]}"] = {Name = ${text(m.name.replace(/([a-z])([A-Z])/g, "$1 $2"))}, Key = "${KEYNAME(m.key)}"},`);
  });
  L.push("\t},", "},");
  return L.join("\n");
}

function tree(d) {
  const L = ["BLFramework/Characters/", `└─ ${d.id}/`, `   ├─ Rarity = "${d.rarity}"`, "   ├─ Moves/"];
  d.moves.forEach((m, i) => {
    const last = i === d.moves.length - 1;
    L.push(`   │  ${last ? "└─" : "├─"} ${m.name}/   key ${KEYNAME(m.key)} · ${m.type} · ${m.cd}s`);
    const p = `   │  ${last ? "   " : "│  "}`;
    L.push(`${p}├─ Values/   Keybind, Cooldown, Speed = ${m.speed}`);
    L.push(`${p}├─ Animation ${m.anim || "(empty)"}`);
    L.push(`${p}├─ SFX/Activate ${m.sound || "(empty)"}`);
    L.push(`${p}├─ VFX → ReplicatedStorage/${m.path}/ ${m.limbs.length ? m.limbs.map((l) => `${l.limb} (${l.mode}, ${l.life}s, on ${l.event})`).join(", ") : "(none)"}`);
    if (m.ghosts) L.push(`${p}├─ Afterimages (${m.ghosts.count}× on ${m.ghosts.event}, ${m.ghosts.color})`);
    m.events.forEach((e) => L.push(`${p}├─ on "${e.name}": ${e.actions.length ? e.actions.map((a) => ACTIONS[a.type].label).join(" → ") : "(nothing yet)"}`));
    if (m.react) L.push(`${p}├─ when tackled: dash ${m.react.dir}${m.react.stun ? `, stun ${m.react.stun}s` : ""}`);
    L.push(`${p}└─ move`);
  });
  const f = d.flow;
  L.push("   └─ Flow/", `      ├─ Values/  Duration ${f.dur}, SpeedBonus ${f.speed}, Power ×${f.power}, ChargeRate ${f.charge}, FOV ${f.fov}`);
  L.push(`      ├─ VFX/HRP + Aura (${f.color})`, `      └─ flow ${f.iframe ? "(can't be tackled)" : ""}`);
  return L.join("\n");
}

// ---------- ball preview ----------
// Same numbers the framework uses: gravity 196.2, bounce 0.72, ground friction 1.4/s.
const G = 196.2, BOUNCE = 0.72, FRICTION = 1.4, GOAL_W = 12, GOAL_H = 8, POWER_FLOW = 1.25;
const RATINGS = [
  ["Impossible to score", "#ff4d6d"], ["Too weak", "#ff8a3d"], ["Weak", "#ffcf3a"], ["Fair", "#8ee36b"],
  ["Strong", "#38e1ff"], ["Too strong", "#2f6bff"], ["Too powerful", "#b04dff"], ["Impossible to save", "#ff3d9a"],
];

function simulate(type, speed, aimDeg, goalDist, flow) {
  const minA = 2, maxA = type === "curve" ? 25 : 35;
  const ang = Math.min(Math.max(aimDeg, minA), maxA);
  const height01 = (ang - minA) / (maxA - minA);
  let v = speed * (flow ? POWER_FLOW : 1) * (type === "shot" ? 1 + height01 * 0.3 : 1);
  const r = (ang * Math.PI) / 180;
  const turn = type === "curve" ? (-20 * Math.PI) / 180 : 0;   // aim right
  let vx = v * Math.cos(r) * Math.cos(turn), vz = v * Math.cos(r) * Math.sin(turn), vy = v * Math.sin(r);
  const curve = type === "curve" ? 200 : 0;                       // pushes left
  let x = 0, y = 0.5, z = 0, t = 0;
  const pts = [[x, y, z]];
  let cross = null, peak = 0;
  const dt = 1 / 120;
  while (t < 4) {
    const flat = Math.hypot(vx, vz) || 1;
    vx += (-vz / flat) * curve * dt;
    vz += (vx / flat) * curve * dt;
    vy -= G * 0.6 * dt;
    x += vx * dt; y += vy * dt; z += vz * dt; t += dt;
    if (y <= 0.5) { y = 0.5; if (vy < -8) vy = -vy * BOUNCE; else vy = 0; const f = Math.max(0, 1 - FRICTION * dt); vx *= f; vz *= f; }
    peak = Math.max(peak, y);
    pts.push([x, y, z]);
    if (!cross && x >= goalDist) cross = { t, y, z };
    if (x > goalDist + 20 || Math.hypot(vx, vz) < 3) break;
  }
  const zs = pts.map((p) => p[2]);
  return { pts, cross, peak, bend: Math.max(...zs) - Math.min(...zs) };
}

function rate(sim, cd) {
  const c = sim.cross;
  if (!c) return [1, "Stops before the goal line. Raise the speed or move closer."];
  if (c.y > GOAL_H) return [0, `Goes over the bar (${c.y.toFixed(1)} studs high). Aim lower or lower the max angle.`];
  if (Math.abs(c.z) > GOAL_W) return [0, `Misses wide by ${(Math.abs(c.z) - GOAL_W).toFixed(1)} studs. Less curve or less turn.`];
  let i = c.t > 2.2 ? 1 : c.t > 1.6 ? 2 : c.t > 1.15 ? 3 : c.t > 0.85 ? 4 : c.t > 0.62 ? 5 : c.t > 0.45 ? 6 : 7;
  let why = `Reaches the goal in ${c.t.toFixed(2)}s. `;
  if (i >= 5 && cd < 8) { i = Math.min(i + 1, 7); why += `A ${cd}s cooldown on a shot this fast makes it worse. `; }
  else if (i >= 5 && cd >= 14) { i -= 1; why += `The long ${cd}s cooldown balances it a bit. `; }
  why += i >= 6 ? "Keepers can't react in time." : i === 5 ? "Hard to save, fine for a flow or rare move." : i >= 3 ? "Saveable with good timing." : "Easy for the keeper.";
  return [i, why];
}

function drawPreview(card, type) {
  const speed = +$(".m-speed", card).value, cd = +$(".m-cd", card).value || 0;
  const aim = +$(".m-aim", card).value, goal = +$(".m-goal", card).value, flow = $(".m-inflow", card).value === "1";
  $(".m-aim-o", card).textContent = aim + "°";
  $(".m-goal-o", card).textContent = goal + " studs";
  const sim = simulate(type, speed, aim, goal, flow);
  const [ri, why] = rate(sim, cd);
  const [label, col] = RATINGS[ri];
  $(".m-rate-v", card).textContent = label;
  $(".mp-rate", card).style.setProperty("--rc", col);
  $(".mp-why", card).textContent = why;
  $$(".scale span", card).forEach((s, i) => s.classList.toggle("on", RATINGS[ri][0].startsWith("Impossible to score") ? false : i === ri - 1));
  $(".m-time", card).textContent = sim.cross ? sim.cross.t.toFixed(2) + "s" : "no";
  $(".m-peak", card).textContent = sim.peak.toFixed(1) + " st";
  $(".m-bend", card).textContent = type === "curve" ? sim.bend.toFixed(1) + " st" : "none";
  $(".m-keeper", card).textContent = ri >= 6 ? "no chance" : ri === 5 ? "barely" : ri >= 3 ? "can save" : sim.cross ? "easy save" : "—";

  const cv = $(".m-cv", card), g = cv.getContext("2d"), W = cv.width, H = cv.height;
  g.clearRect(0, 0, W, H);
  const pad = 34, half = H / 2, maxX = goal + 20;
  const sx = (x) => pad + (x / maxX) * (W - pad * 2);
  const panel = (y0, title) => {
    g.fillStyle = "#fbf8ef"; g.fillRect(pad - 10, y0 + 8, W - pad * 2 + 20, half - 16);
    g.strokeStyle = "#cfc8b6"; g.lineWidth = 1; g.strokeRect(pad - 10.5, y0 + 8.5, W - pad * 2 + 20, half - 16);
    g.fillStyle = "#6b665a"; g.font = "italic 15px Georgia, serif"; g.fillText(title, pad, y0 + 30);
  };
  // SIDE VIEW
  panel(0, "Side view");
  const groundY = half - 26, hs = Math.min((half - 70) / Math.max(sim.peak, GOAL_H + 2), 9);
  g.strokeStyle = "#b9b19c"; g.lineWidth = 1; g.beginPath(); g.moveTo(pad, groundY); g.lineTo(W - pad, groundY); g.stroke();
  g.strokeStyle = "#1d1c19"; g.lineWidth = 3;
  g.beginPath(); g.moveTo(sx(goal), groundY); g.lineTo(sx(goal), groundY - GOAL_H * hs); g.lineTo(sx(goal) + 18, groundY - GOAL_H * hs); g.stroke();
  // TOP VIEW
  panel(half, "Top view");
  const midZ = half + half / 2 + 6, zs = Math.min((half / 2 - 30) / Math.max(GOAL_W + 4, sim.bend + 4, ...sim.pts.map((p) => Math.abs(p[2]) + 2)), 6);
  g.strokeStyle = "#cfc8b6"; g.setLineDash([4, 6]); g.beginPath(); g.moveTo(pad, midZ); g.lineTo(W - pad, midZ); g.stroke(); g.setLineDash([]);
  g.strokeStyle = "#1d1c19"; g.lineWidth = 3;
  g.beginPath(); g.moveTo(sx(goal), midZ - GOAL_W * zs); g.lineTo(sx(goal), midZ + GOAL_W * zs); g.stroke();
  g.fillStyle = "#1d1c19"; [-1, 1].forEach((s) => g.fillRect(sx(goal) - 3, midZ + s * GOAL_W * zs - 3, 6, 6));
  // paths
  drawChain(g, sim.pts.map((p) => [sx(p[0]), groundY - p[1] * hs]), col);
  drawChain(g, sim.pts.map((p) => [sx(p[0]), midZ - p[2] * zs]), col);
  // ball where it starts and where it ends up
  const lastS = sim.pts[sim.pts.length - 1];
  const endSide = sim.cross ? [sx(goal), groundY - sim.cross.y * hs] : [sx(lastS[0]), groundY - lastS[1] * hs];
  const endTop = sim.cross ? [sx(goal), midZ - sim.cross.z * zs] : [sx(lastS[0]), midZ - lastS[2] * zs];
  drawBall(g, endSide[0], endSide[1], 18);
  drawBall(g, endTop[0], endTop[1], 18);
}


// ---------- preview drawing: emblem ball + chain path ----------
const EMBLEM = new Image();
EMBLEM.src = "images/ball-emblem.png";
EMBLEM.onload = () => typeof refresh === "function" && refresh();
function drawBall(g, x, y, r = 12) {
  if (EMBLEM.complete && EMBLEM.naturalWidth) {
    const w = r * 2, h = w * (EMBLEM.naturalHeight / EMBLEM.naturalWidth);
    g.drawImage(EMBLEM, x - w / 2, y - h / 2, w, h);
  } else {
    g.fillStyle = "#0d3482"; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  }
}
// darker version of a colour so it reads on paper
function inkOf(c) {
  const m = /^#?([0-9a-f]{6})$/i.exec(c || "");
  if (!m) return "#3a372f";
  const n = parseInt(m[1], 16), f = 0.55;
  return `rgb(${((n >> 16) & 255) * f | 0},${((n >> 8) & 255) * f | 0},${(n & 255) * f | 0})`;
}
// draws a chain of links along a list of [x, y] points
function drawChain(g, pts, color, link = 16) {
  color = inkOf(color);
  if (pts.length < 2) return;
  const seg = [];
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1], [bx, by] = pts[i];
    seg.push([ax, ay, bx, by, Math.hypot(bx - ax, by - ay)]);
  }
  const total = seg.reduce((t, q) => t + q[4], 0);
  let d = link / 2, k = 0, si = 0, acc = 0;
  g.save();
  g.lineWidth = 3; g.strokeStyle = color; g.lineCap = "round";
  while (d < total) {
    while (si < seg.length - 1 && acc + seg[si][4] < d) { acc += seg[si][4]; si++; }
    const [ax, ay, bx, by, len] = seg[si];
    const t = len ? (d - acc) / len : 0;
    const x = ax + (bx - ax) * t, y = ay + (by - ay) * t, ang = Math.atan2(by - ay, bx - ax);
    g.beginPath();
    if (k % 2 === 0) g.ellipse(x, y, link * 0.62, link * 0.34, ang, 0, 7);
    else { g.moveTo(x - Math.cos(ang) * link * 0.55, y - Math.sin(ang) * link * 0.55); g.lineTo(x + Math.cos(ang) * link * 0.55, y + Math.sin(ang) * link * 0.55); }
    g.stroke();
    d += link * 0.92; k++;
  }
  g.restore();
}
const quadPts = (x0, y0, cx, cy, x1, y1, n = 40) => Array.from({ length: n + 1 }, (_, i) => {
  const t = i / n, u = 1 - t;
  return [u * u * x0 + 2 * u * t * cx + t * t * x1, u * u * y0 + 2 * u * t * cy + t * t * y1];
});

// ---------- in-game clips ----------
// Record PreviewWebsite in Studio and save the clips as videos/<file>.mp4
const VIDEOS = {
  shot: ["straight-shot.mp4", "Straight shot (PreviewWebsite, key 1)"],
  curve: ["curve-shot.mp4", "Curve shot (PreviewWebsite, key 2)"],
  dribble: ["dribble.mp4", "Dribble (PreviewWebsite, key 3)"],
  dash: ["dash.mp4", "Dash (PreviewWebsite, key 4)"],
  predict: ["t-special.mp4", "Meta Vision (PreviewWebsite, key T)"],
  steal: ["steal.mp4", "Steal (PreviewWebsite, key Y)"],
  counter: ["dribble.mp4", "Dribble clip (counter uses the same dodge)"],
};
function setVideo(card, type) {
  const box = $(".m-video", card), vid = $("video", box), info = VIDEOS[type];
  if (!info) { box.hidden = true; vid.pause(); return; }
  box.hidden = false;
  const src = "videos/" + info[0];
  $(".vp-tag", box).textContent = info[1];
  if (vid.dataset.src === src) return;
  vid.dataset.src = src;
  box.classList.remove("has");
  $(".mv-empty p", box).textContent = `${info[1]}: no clip yet.`;
  vid.onloadeddata = () => box.classList.add("has");
  vid.onerror = () => box.classList.remove("has");
  vid.src = src;
  vid.load();
}

// ---------- movement previews (dash, dribble, steal, T, custom) ----------
const MOVE_RATINGS = ["Too weak", "Weak", "Fair", "Strong", "Too strong", "Too powerful"];
const MOVE_COLORS = ["#ff8a3d", "#ffcf3a", "#8ee36b", "#38e1ff", "#2f6bff", "#b04dff"];

function drawMovePreview(card, type) {
  const speed = +$(".m-speed", card).value, cd = +$(".m-cd", card).value || 0;
  const time = { dash: 0.25, dribble: 0.2, steal: 0.3, counter: 0.2 }[type] ?? 0;
  const dist = speed * time;
  let score, why, stats;

  if (type === "predict") {
    // simple arc for the predicted shot
    const v = speed, r = (12 * Math.PI) / 180, gr = 196.2;
    const land = (2 * v * Math.sin(r) * v * Math.cos(r)) / gr;
    score = cd < 6 ? 4 : cd < 10 ? 3 : 2;
    const dur = speed;
    score = dur > cd ? 5 : dur > cd * 0.8 ? 4 : dur > cd * 0.4 ? 3 : 2;
    why = `On for ${dur}s, every ${cd}s. ${dur >= cd ? "It never turns off: make the cooldown longer than the duration." : dur > cd * 0.8 ? "Almost always on." : "Good balance between on and off."}`;
    stats = [["On for", dur + "s"], ["Cooldown", cd + "s"], ["Uptime", Math.min(100, Math.round((dur / Math.max(cd, 1)) * 100)) + "%"], ["Who sees", "only you"]];
  } else if (type === "counter") {
    const win = +$(".m-window", card).value || 0.6, stun = +$(".m-stun", card).value || 0, punish = $(".m-punish", card).checked;
    score = win > 1.2 ? 5 : win > 0.9 ? 4 : win > 0.4 ? 2 : 1;
    if (punish && stun > 2) score = Math.min(5, score + 1);
    if (cd < 6) score = Math.min(5, score + 1);
    why = `Counter window ${win}s. ${punish ? `Tackler stunned ${stun}s.` : "No punishment."} ${score >= 4 ? "Very hard to tackle into: shorten the window or raise the cooldown." : score <= 1 ? "Window is tiny, hard to time." : "Rewards good timing."}`;
    stats = [["Window", win + "s"], ["Dodge", dist.toFixed(1) + " st"], ["Punish", punish ? stun + "s stun" : "off"], ["Cooldown", cd + "s"]];
  } else if (type === "custom") {
    score = 2; why = "Custom code: nothing to preview until you write it."; stats = [["—", "—"], ["—", "—"], ["—", "—"], ["—", "—"]];
  } else {
    const per = dist / Math.max(cd, 0.5);
    score = dist < 8 ? 0 : per < 2 ? 1 : per < 4 ? 2 : per < 6.5 ? 3 : per < 9 ? 4 : 5;
    if (type === "dribble") score = Math.min(5, score + (cd < 3 ? 1 : 0));
    if (type === "steal") score = Math.min(5, score + (cd < 4 ? 1 : 0));
    const extra = type === "dribble" ? " plus 0.5s untackleable" : type === "steal" ? ", then checks the tackle hitbox for 0.35s" : "";
    why = `Moves ${dist.toFixed(1)} studs in ${time}s${extra}. ${score >= 4 ? "Very far for the cooldown: lower the speed or raise the cooldown." : score <= 1 ? "Barely moves: raise the speed." : "Good range for its cooldown."}`;
    stats = [["Distance", dist.toFixed(1) + " st"], ["Time", time + "s"], [type === "dribble" ? "I-frames" : type === "steal" ? "Steal window" : "Cooldown", type === "dribble" ? "0.5s" : type === "steal" ? "0.35s" : cd + "s"], ["Per second CD", (dist / Math.max(cd, 0.5)).toFixed(1)]];
  }

  const col = MOVE_COLORS[score];
  $(".m-rate-v", card).textContent = MOVE_RATINGS[score];
  $(".mp-rate", card).style.setProperty("--rc", col);
  $(".mp-why", card).textContent = why;
  const labels = $$(".mp-stats .label", card), vals = $$(".mp-stats b", card);
  stats.forEach(([l, v], i) => { labels[i].textContent = l; vals[i].textContent = v; });

  const cv = $(".m-cv", card), g = cv.getContext("2d"), W = cv.width, H = cv.height;
  g.clearRect(0, 0, W, H);
  g.fillStyle = "#fbf8ef"; g.fillRect(0, 0, W, H);
  g.fillStyle = "#6b665a"; g.font = "italic 15px Georgia, serif"; g.fillText(type === "predict" ? "Side view" : "Top view", 24, 30);
  // grid
  g.strokeStyle = "#ece6d6"; g.lineWidth = 1;
  for (let x = 0; x < W; x += 45) { g.beginPath(); g.moveTo(x + .5, 44); g.lineTo(x + .5, H - 10); g.stroke(); }
  const scale = 9, ox = 90, oy = H / 2 + 10;
  const player = (x, y, a = 1) => { g.globalAlpha = a; g.fillStyle = "#1d1c19"; g.beginPath(); g.arc(x, y, 11, 0, 7); g.fill(); g.globalAlpha = 1; };
  const glow = (c) => { g.strokeStyle = c; g.shadowColor = c; g.shadowBlur = 12; g.lineWidth = 3; };

  if (type === "dash") {
    const ex = ox + dist * scale;
    drawChain(g, [[ox, oy], [ex, oy]], col);
    for (let i = 1; i < 4; i++) player(ox + (ex - ox) * (i / 4), oy, 0.15 * i);
    player(ox, oy, .35); player(ex, oy);
  } else if (type === "dribble" || type === "counter") {
    const side = dist * scale;
    g.setLineDash([6, 6]); g.strokeStyle = "#b9b19c"; g.beginPath(); g.arc(ox + 120, oy, 40, 0, 7); g.stroke(); g.setLineDash([]);
    g.fillStyle = "#6b665a"; g.fillText("defender", ox + 92, oy + 62);
    drawChain(g, quadPts(ox + 120, oy, ox + 120 + side * 0.2, oy - side * 0.6, ox + 120 + side * .1, oy - side), col);
    player(ox + 120, oy, .3); player(ox + 120 + side * .1, oy - side);
    drawBall(g, ox + 152 + side * .1, oy - side, 20);
  } else if (type === "steal") {
    const ex = ox + dist * scale;
    drawChain(g, [[ox, oy], [ex, oy]], col);
    g.fillStyle = "rgba(28,63,143,.1)"; g.strokeStyle = col; g.lineWidth = 1.5;
    g.fillRect(ex, oy - 2 * scale, 4 * scale, 4 * scale); g.strokeRect(ex, oy - 2 * scale, 4 * scale, 4 * scale);
    g.fillStyle = "#6b665a"; g.fillText("tackle hitbox", ex, oy - 2 * scale - 10);
    player(ox, oy, .35); player(ex, oy);
    drawBall(g, ex + 2 * scale, oy, 20);
    g.fillStyle = "#6b665a"; g.fillText("ball holder", ex + 2 * scale - 34, oy + 30);
  } else if (type === "predict") {
    const gy = H - 50, v = speed, r = (12 * Math.PI) / 180, gr = 196.2;
    const vx = v * Math.cos(r), vy = v * Math.sin(r), tt = (2 * vy) / gr, land = vx * tt;
    const k = Math.min((W - 180) / Math.max(land, 1), 6);
    g.strokeStyle = "#b9b19c"; g.beginPath(); g.moveTo(40, gy); g.lineTo(W - 40, gy); g.stroke();
    const arc = Array.from({ length: 51 }, (_, i) => { const t = (tt * i) / 50; return [60 + vx * t * k, gy - (vy * t - 0.5 * gr * t * t) * k]; });
    drawChain(g, arc, "#1c3f8f");
    const mid = arc[18];
    drawBall(g, mid[0], mid[1], 20);
    const lx = 60 + land * k;
    g.strokeStyle = "#1c3f8f"; g.lineWidth = 2;
    g.beginPath(); g.ellipse(lx, gy, 34, 8, 0, 0, 7); g.stroke();
    g.beginPath(); g.ellipse(lx, gy, 18, 4, 0, 0, 7); g.stroke();
    g.fillStyle = "#6b665a"; g.fillText("landing marker", lx - 52, gy + 30);
    player(60, gy - 11);
  }
}

// ---------- warnings + refresh ----------
function refresh() {
  $$(".move-card", list).forEach((c, i) => {
    $(".mc-num", c).textContent = `Move ${i + 1}`;
    const t = $(".m-type", c).value;
    $(".m-speed-l", c).textContent = SPEED[t][0];
    $(".m-speed-o", c).textContent = $(".m-speed", c).value;
    $(".m-explain", c).textContent = EXPLAIN[t];
    const pathIn = $(".m-path", c);
    if (pathIn.dataset.auto) pathIn.value = `Skills/${clean($("#s-id").value, "MyStyle")}/${clean($(".m-name", c).value, "Move")}`;
    const isShot = t === "shot" || t === "curve";
    $$(".shot-only", c).forEach((e) => (e.hidden = !isShot));
    $$(".counter-only", c).forEach((e) => (e.hidden = t !== "counter"));
    $(".m-preview", c).hidden = false;
    if (isShot) drawPreview(c, t);
    else drawMovePreview(c, t);
    setVideo(c, t);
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


// ---------- video player (replay, scrub, slow-mo, loop) ----------
const fmt = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
function wirePlayer(box) {
  const vid = $("video", box), play = $(".vp-play", box), seek = $(".vp-seek", box);
  const time = $(".vp-time", box), speed = $(".vp-speed", box), loop = $(".vp-loop input", box);
  const sync = () => { play.innerHTML = vid.paused ? "&#9654;" : "&#10074;&#10074;"; };
  play.onclick = () => (vid.paused ? vid.play().catch(() => {}) : vid.pause());
  $(".vp-replay", box).onclick = () => { vid.currentTime = 0; vid.play().catch(() => {}); };
  vid.onclick = play.onclick;
  vid.addEventListener("play", sync);
  vid.addEventListener("pause", sync);
  vid.addEventListener("timeupdate", () => {
    if (vid.duration) seek.value = Math.round((vid.currentTime / vid.duration) * 1000);
    time.textContent = `${fmt(vid.currentTime)} / ${fmt(vid.duration || 0)}`;
  });
  vid.addEventListener("ended", () => { if (loop.checked) { vid.currentTime = 0; vid.play().catch(() => {}); } sync(); });
  seek.oninput = () => { if (vid.duration) vid.currentTime = (seek.value / 1000) * vid.duration; };
  speed.onchange = () => (vid.playbackRate = +speed.value);
  vid.addEventListener("loadeddata", () => (vid.playbackRate = +speed.value));
  sync();
}
new MutationObserver(() => $$(".move-card .vplayer:not([data-wired])").forEach((b) => { b.dataset.wired = 1; wirePlayer(b); }))
  .observe(list, { childList: true });
$$(".move-card .vplayer").forEach((b) => { b.dataset.wired = 1; wirePlayer(b); });

// ---------- reference cards: hover to preview, click to watch ----------
const modal = $(".vmodal"), mBox = $(".vmodal-box", modal), mVid = $("video", modal);
wirePlayer(mBox);
let modalType = null;
const TYPE_NAMES = { shot: "Shot", curve: "Curve shot", dribble: "Dribble", counter: "Counter dribble", dash: "Dash", predict: "Meta Vision", steal: "Steal", custom: "Custom" };
function closeModal() { modal.hidden = true; mVid.pause(); }
$(".vmodal-x", modal).onclick = closeModal;
modal.addEventListener("click", (e) => { if (e.target === modal) closeModal(); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !modal.hidden) closeModal(); });
$(".vm-use", modal).onclick = () => {
  const card = $$(".move-card", list).at(-1);
  if (card && modalType) {
    const sel = $(".m-type", card); sel.value = modalType; sel.dispatchEvent(new Event("input", { bubbles: true }));
    card.scrollIntoView({ behavior: "smooth", block: "center" });
  }
  closeModal();
};
$$(".tcard").forEach((card) => {
  const v = $("video", card);
  if (v) {
    v.addEventListener("error", () => card.querySelector(".tclip").classList.add("empty"));
    card.addEventListener("pointerenter", () => v.play().catch(() => {}));
    card.addEventListener("pointerleave", () => { v.pause(); v.currentTime = 0; });
  }
  card.addEventListener("click", () => {
    modalType = card.dataset.type;
    $(".vm-title", modal).textContent = TYPE_NAMES[modalType];
    $(".vm-use", modal).textContent = `Use ${TYPE_NAMES[modalType]} on the last move`;
    if (!v) { $(".vm-use", modal).click(); return; }
    mVid.src = v.currentSrc || v.src;
    modal.hidden = false;
    mVid.currentTime = 0;
    mVid.play().catch(() => {});
  });
});
