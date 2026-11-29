## Hollin's Cross as the first hub (lore team's onboarding.md, section 3; Doc Tan 2026-11-29: "amenities for basic
## crafting, so players can start learning how to gather and craft there, part of the tutorial"). Refugees land with
## nothing, and each need teaches one system, by doing it, with an NPC to introduce it and a one-line tip:
##   Ines sends you to the Crafters' Yard -> Odda, the yard master: repair at the grindstone (durability) -> pick sweet
##   balm in the river meadow and make Hollin's salve at the alchemy table (gathering, crafting at a station) -> "what
##   were you, before?": your own craft's first recipe at its station, gathering (and refining) what it needs -> the
##   notice board's job, the salve to Maren (coin, XP, the first level) -> stew from Bryn's stall (a food buff) -> Kesk's
##   lantern: sell a keepsake at the market hall, buy oil from the chandler (the market, NPC merchants, lantern and oil)
##   -> Hollin's waystone, where you will wake if you fall, and Merrith's thread pointing north to Aldrath.
## Gathering spots and stations can be used any time once the hub is open (E by them).
class_name PrologueHub
extends Node

var P: Node                 # the prologue (scripts/prologue/prologue.gd)
var hc: Node3D              # the town (HollinsCross)
var bag := {"linen": 2, "gull": 1}
var coin := 0
var xp := 0
var level := 1
const XP_NEXT := 100
var buff := ""
var durability := 0.42      # the hatchet, battered by the prologue
var lantern_lit := false
var craft := ""             # the craft picked at the yard ("what you were before the Fog came")
var busy := false
var repaired := false
var stations := {}

func setup(prologue: Node, town: Node3D) -> void:
	P = prologue; hc = town; stations = town.get_meta("stations", {})
	for id in stations: P.pickups["s:" + id] = {"node": stations[id], "label": _station_label(id), "taken": false, "live": false}
	for g in get_tree().get_nodes_in_group("gatherable"):
		P.pickups["g:" + g.name] = {"node": g, "label": (g as Gatherable).label(), "taken": false, "live": false}

func _station_label(id: String) -> String:
	match id:
		"board": return "Talk to Odda, the yard master"
		"grindstone": return "Sharpen your hatchet at the grindstone"
		"market": return "List something at the market clerk's desk"
	return "Use the " + String(Crafting.STATIONS[id][0]).to_lower() if Crafting.STATIONS.has(id) else id

func open() -> void:   # the hub's gathering and stations come alive (once you have met Odda)
	for id in P.pickups:
		if String(id).begins_with("s:") or String(id).begins_with("g:"): P.pickups[id].live = true

func handles(id: String) -> bool: return id.begins_with("s:") or id.begins_with("g:") or id in ["Bryn", "Pell"]

func use(id: String) -> void:
	if busy: return
	if id.begins_with("g:"): await gather(P.pickups[id].node)
	elif id.begins_with("s:"): await use_station(id.substr(2))
	elif id == "Bryn": await _shop("Bryn's stall", [["A bowl of fish stew", 3, "stew_eat"]])
	elif id == "Pell": await _shop("Pell's chandlery", [["A jug of lamp oil", 4, "oil"], ["A lantern coil (Relicwright's work)", 40, ""]])

func _process(_d: float) -> void:
	if P == null: return
	for id in P.pickups:
		if String(id).begins_with("g:"): P.pickups[id].taken = (P.pickups[id].node as Gatherable).spent
	P.hud.show_bag(bag, coin, level, xp, XP_NEXT, _status())

func _status() -> String:
	var s := "Hatchet: %d%%" % int(durability * 100.0)
	if buff != "": s += "\n" + buff
	if lantern_lit: s += "\nLantern: lit"
	return s

func add(item: String, n := 1) -> void:
	bag[item] = int(bag.get(item, 0)) + n
	P.hud.toast("+%d %s" % [n, Crafting.name_of(item)])

func gain_xp(n: int) -> void:
	xp += n
	while xp >= XP_NEXT:
		xp -= XP_NEXT; level += 1
		P.hud.toast("Level %d!" % level, PrologueHUD.GOLD)
		P.hud.card("Level %d" % level, "A node point to spend in the skill web, once a god has claimed you.")
		Sfx.ui("gears")
		get_tree().create_timer(3.0).timeout.connect(func(): P.hud.clear_card())

## the one-line tip that backs the NPC's word (and goes in the Codex, later)
func tip(t: String) -> void: P.hud.show_hint(t)

# ---------------------------------------------------------------- gathering and making
func gather(g: Gatherable) -> void:
	if g.spent or busy: return
	busy = true; P.player.frozen = true
	var secs := g.work_secs(); var t := 0.0; var next_snd := 0.0
	if P.auto: secs = 0.3
	while t < secs:
		P.hud.work(g.label(), t / secs)
		if t >= next_snd and g.sound() != "": Sfx.at(g.sound(), g.global_position + Vector3(0, 0.5, 0), -6.0); next_snd += 0.8
		await get_tree().process_frame; t += get_process_delta_time()
	P.hud.work("", -1.0)
	g.take(); add(g.item()); gain_xp(5)
	busy = false; P.player.frozen = false

func use_station(id: String) -> void:
	if busy: return
	if id == "board": P._interacted = "s:board"; return     # Odda: the lesson talks to her
	if id == "grindstone": await _grind(); return
	if id == "market": await _market(); return
	var stn: Array = Crafting.STATIONS[id]
	var opts := []
	for r in stn[2]:
		var miss := Crafting.missing(r, bag); var need := []
		for m in r[2]: need.append("%d %s" % [r[2][m], Crafting.name_of(m)])
		opts.append(["%s x%d   (%s)%s" % [Crafting.name_of(r[0]), r[1], ", ".join(need), "" if miss.is_empty() else "   - you need more"], miss.is_empty()])
	var title: String = String(stn[0]) + ("  (%s)" % stn[1] if stn[1] != "" else "  (refining)")
	var k: int = await _choose(title, opts, _first_ok(opts))
	if k < 0: return
	await make(id, k)

func make(id: String, k: int) -> void:
	var r: Array = Crafting.STATIONS[id][2][k]
	if not Crafting.missing(r, bag).is_empty(): return
	busy = true; P.player.frozen = true
	for m in r[2]: bag[m] = int(bag[m]) - int(r[2][m])
	var secs: float = 0.3 if P.auto else float(r[3]); var t := 0.0; var next_snd := 0.0
	var at: Vector3 = stations[id].global_position
	while t < secs:
		P.hud.work("Making %s" % Crafting.name_of(r[0]), t / secs)
		if t >= next_snd: Sfx.at(_work_sound(id), at + Vector3(0, 1.0, 0), -4.0); next_snd += 0.9
		await get_tree().process_frame; t += get_process_delta_time()
	P.hud.work("", -1.0)
	add(r[0], int(r[1])); P.hud.toast("Made by you", Color(0.8, 0.9, 0.7)); gain_xp(10)
	busy = false; P.player.frozen = false

func _work_sound(id: String) -> String:
	match id:
		"forge", "plate_forge": return "parry"
		"smelter", "kitchen", "relic", "alchemy": return "steam"
		"workbench", "gun_bench": return "crank_repair"
		"sawpit", "slipway": return "guard_wood"
	return "gears"

func _grind() -> void:
	busy = true; P.player.frozen = true
	var secs := 0.3 if P.auto else 2.6; var t := 0.0; var next_snd := 0.0
	var at: Vector3 = stations.grindstone.global_position
	while t < secs:
		P.hud.work("Sharpening the hatchet", t / secs); durability = lerpf(durability, 1.0, minf(1.0, get_process_delta_time() * 2.0))
		if t >= next_snd: Sfx.at("crank_repair", at + Vector3(0, 0.8, 0), -3.0); next_snd += 1.0
		await get_tree().process_frame; t += get_process_delta_time()
	durability = 1.0; repaired = true
	P.hud.work("", -1.0); P.hud.toast("Hatchet repaired: 100%")
	busy = false; P.player.frozen = false

func _market() -> void:
	if int(bag.get("gull", 0)) <= 0:
		await P._say([["Aske", "Nothing to list? Come back when you've something. The hall's open till the lamps."]]); return
	var k: int = await _choose("The market clerk's desk", [["List the carved gull (a keepsake of Farhallow). Fee: 1 coin", true]], 0)
	if k < 0: return
	coin = maxi(0, coin - 1); bag.gull = 0
	await P._say([["Aske", "Listed. There's a woman from Aldrath collects shore carvings... there. Sold."]])
	coin += 8; P.hud.toast("Sold the carved gull: +8 coin", PrologueHUD.GOLD)

func _shop(title: String, goods: Array) -> void:
	var opts := []
	for g in goods: opts.append(["%s   %d coin" % [g[0], g[1]], coin >= int(g[1]) and g[2] != ""])
	var k: int = await _choose(title, opts, 0)
	if k < 0: return
	var g: Array = goods[k]; coin -= int(g[1])
	match g[2]:
		"stew_eat":
			buff = "Well fed: you heal faster (30 min)"; P.hud.toast("Well fed", Color(0.7, 0.9, 0.6))
		"oil": add("oil")

## a pick-one menu; auto picks `auto_pick`
func _choose(title: String, opts: Array, auto_pick: int) -> int:
	if P.auto: return auto_pick
	P.player.frozen = true
	P.hud.menu(title, opts)
	var k: int = await P.hud.menu_chosen
	P.player.frozen = false
	return k

func _first_ok(opts: Array) -> int:
	for i in opts.size(): if opts[i][1]: return i
	return -1

# ---------------------------------------------------------------- the lesson's waits (auto: done for the player)
func gather_until(item: String, n: int, text: String) -> void:
	var kind: String = Crafting.SOURCE[item][0]
	while int(bag.get(item, 0)) < n:
		P._objective("%s (%d of %d)" % [text, mini(int(bag.get(item, 0)), n), n], _nearest_spot(kind), Crafting.name_of(item))
		if P.auto:
			var g := _free_spot(kind)
			if g == null: await P._wait(1.0); continue
			await P._reach(g.global_position, 2.0); await gather(g)
		else: await get_tree().process_frame
		while busy: await get_tree().process_frame

func craft_until(item: String, n: int) -> void:
	var rf := Crafting.recipe_for(item); var st: String = rf[0]
	var idx: int = Crafting.STATIONS[st][2].find(rf[1])
	while int(bag.get(item, 0)) < n:
		P._objective("Make %s at the %s" % [Crafting.name_of(item), String(Crafting.STATIONS[st][0]).to_lower()], stations[st].global_position + Vector3(0, 2, 0), Crafting.STATIONS[st][0])
		if P.auto:
			await P._reach(stations[st].global_position, 1.5); await make(st, idx)
		else: await get_tree().process_frame
		while busy: await get_tree().process_frame

## make an item from scratch: gather its raw materials, refine them, then make it
func make_from_scratch(item: String) -> void:
	var raw := Crafting.raw_for(item)
	for m in raw: await gather_until(m, int(raw[m]), "Gather %s at %s" % [Crafting.name_of(m).to_lower(), Crafting.SOURCE[m][1]])
	var rf := Crafting.recipe_for(item)
	for m in rf[1][2]:   # a refined material first (bars from ore, planks from logs, leather from hides)
		if not Crafting.SOURCE.has(m): await craft_until(m, int(rf[1][2][m]))
	await craft_until(item, 1)

func _spots(kind: String) -> Array:
	return get_tree().get_nodes_in_group("gatherable").filter(func(g): return (g as Gatherable).kind == kind)
func _free_spot(kind: String) -> Gatherable:
	for g in _spots(kind): if not (g as Gatherable).spent: return g
	return null
func _nearest_spot(kind: String) -> Vector3:
	var best := Vector3.ZERO; var bd := INF
	for g in _spots(kind):
		var d: float = (g as Node3D).global_position.distance_to(P.player.global_position)
		if d < bd: bd = d; best = (g as Node3D).global_position
	return best + Vector3(0, 2.0, 0)

# ---------------------------------------------------------------- the lesson
func run() -> void:
	var L := func(p: Vector2, dy := 0.0) -> Vector3: return hc.global_position + HollinsCross.L(p, dy)
	var plan: Dictionary = HollinsCross.plan
	var door_of := func(n: int, out := 1.6) -> Vector3:   # outside the front door of plan building number n
		for b in plan.buildings:
			if int(b.n) == n and b.name != "":
				var a := float(b.a); var d: Array = b.doors[0]; var fwd := Vector2(sin(a), -cos(a))
				return L.call(Vector2(d[0], d[1]) + fwd * out)
		return hc.global_position
	# the hub's people at their places
	var board: Node3D = stations.board
	var odda: PrologueVillager = P._npc("Odda", "wayfolk", "f", ["gambeson", "work_trousers", "shoes"], 4, board.global_transform * Vector3(0, 0, -2.4), 0.0)
	odda.face(board.global_position)
	var forge: Node3D = stations.forge
	if P.npcs.has("Dunn"): P.npcs.Dunn.global_position = forge.global_transform * Vector3(-1.0, 0.05, -0.7); P.npcs.Dunn.route.clear(); P.npcs.Dunn.working = "hammer"
	var maren_at: Vector3 = door_of.call(7)
	if P.npcs.has("Maren"): P.npcs.Maren.route.clear(); P.npcs.Maren.global_position = maren_at + Vector3(0, 0.05, 0)
	var bryn: PrologueVillager = P._npc("Bryn", "ruadhan", "m", ["gambeson", "work_trousers", "shoes"], 2, hc.get_meta("cook_stall") + hc.global_position + Vector3(0.0, 0.05, 1.2), 0.0)
	var pell: PrologueVillager = P._npc("Pell", "ferrin", "m", ["long_coat", "work_trousers", "shoes"], 3, door_of.call(4, 1.4), 0.0)
	var aske: PrologueVillager = P._npc("Aske", "aurelan", "f", ["long_coat", "shoes"], 1, stations.market.global_transform * Vector3(0, 0, -2.2), 0.0)
	aske.face(stations.market.global_position)
	for id in ["Odda", "Bryn", "Pell", "Aske"]: P.hud.set_tag(id, P.npcs[id], {"Odda": "Odda, yard master", "Bryn": "Bryn, cook", "Pell": "Pell, chandler", "Aske": "Aske, market clerk"}[id])
	var kesk_at: Vector3 = L.call(V(plan.waystone) + Vector2(6.0, 8.0))
	if P.npcs.has("Kesk"): P.npcs.Kesk.route.clear(); P.npcs.Kesk.global_position = kesk_at + Vector3(0, 0.05, 0)

	# --- Ines sends you on ---
	for id in ["Ines", "Maren", "Dunn", "Kesk"]: P.chatter.erase(id); P.talkable.erase(id)
	P.talkable["Ines"] = "Talk to Ines"
	P._objective("Talk to Ines, the harbourmaster", P.npcs.Ines.global_position + Vector3(0, 2, 0), "Ines")
	await P._interact("Ines"); P.talkable.erase("Ines")
	await P._say([["Ines", "Farhallow? Gods. You're the third ship from the far coast this month, and the fullest."],
		["Ines", "Nobody here asks what people you are. That's Hollin's rule. And nobody stays empty-handed long, that's the other one."],
		["Ines", "That hatchet's had a hard night. Over the bridge there's the Crafters' Yard: free to anyone off a ship. Odda keeps it. Go and see her."]])
	P.hud.hub_on()
	tip("Your bag, coin and level are at the bottom right.")
	# --- the yard: Odda; repair ---
	P.talkable["Odda"] = "Talk to Odda"
	P._objective("Find Odda at the Crafters' Yard, over the bridge", board.global_position + Vector3(0, 3, 0), "Crafters' Yard")
	await P._interact("Odda"); P.talkable.erase("Odda")
	await P._shot("9c_yard", forge.global_position + Vector3(0, 1.5, 0))
	await P._say([["Odda", "Off the Farhallow ship? Welcome to Hollin's yard. Every craft there is has a bench here: forge, still, loom, slipway. All free."],
		["Odda", "Anyone can make the first things of any craft. Making them well takes years, and the knack. You'll find which knack is yours."],
		["Odda", "First, that hatchet. It's more notch than edge. The grindstone's by the wheel house: the river turns it for you."]])
	open()
	P._objective("Sharpen your hatchet at the grindstone", stations.grindstone.global_position + Vector3(0, 2, 0), "Grindstone")
	tip("Gear wears down with use, and when you fall. Mend it at a grindstone, or pay a smith.")
	if P.auto: await P._reach(stations.grindstone.global_position, 1.5); await _grind()
	await P._until(func(): return repaired)
	# --- the salve: gathering, then making at a station ---
	await P._say([["Odda", "Better. Now, your Dunn's here already, at my forge, with his hands burnt raw from the ropes."],
		["Odda", "Hollin's salve would mend them. Three sprigs of sweet balm from the river meadow, up the mill lane. Then the alchemy table, there."]])
	tip("Hold E by a plant, a log, a seam of ore or a wreck to gather from it. Anyone can gather.")
	await gather_until("balm", 3, "Pick sweet balm in the river meadow")
	await P._shot("9d_meadow", P.player.global_position + Vector3(0, 1, -6))
	tip("At a station, pick a recipe: the materials go in, a short wait, and it's yours, with your name on it.")
	await craft_until("salve", 1)
	await P._shot("9e_salve", stations.alchemy.global_position + Vector3(0, 1, 0))
	# --- your own craft ---
	P.talkable["Odda"] = "Talk to Odda"
	P._objective("Show Odda the salve", odda.global_position + Vector3(0, 2, 0), "Odda")
	await P._interact("Odda"); P.talkable.erase("Odda")
	await P._say([["Odda", "Clean work. Now tell me: what were you, before? Before the Fog came."]])
	var opts := []
	for c in Crafting.CRAFTS: opts.append(["%s: %s" % [c[0], c[1]], true])
	var pick: int = await _choose("What were you, before the Fog came?", opts, 0)
	if pick < 0: pick = 0
	var cr: Array = Crafting.CRAFTS[pick]; craft = cr[0]
	var item: String = cr[3]; var st: String = cr[2]
	var raw := Crafting.raw_for(item); var where := []
	for m in raw: where.append("%d %s from %s" % [raw[m], Crafting.name_of(m).to_lower(), Crafting.SOURCE[m][1]])
	await P._say([["Odda", "A %s. Then the %s is yours to use. Make me %s: that's the first thing any %s learns." % [craft.to_lower(), String(Crafting.STATIONS[st][0]).to_lower(), Crafting.name_of(item).to_lower(), craft.to_lower()]],
		["Odda", "You'll want %s." % " and ".join(where)]])
	tip("Some things are made in two steps: ore to bars, logs to planks, hides to leather, and then the thing itself.")
	await make_from_scratch(item)
	await P._say([["Odda", "There. Your name's on it now. Come back when you want to learn more: the trainers in Aldrath teach what I can't."]])
	# --- the notice board: a job, coin and the first level ---
	var nb: Vector3 = hc.get_meta("notice_board") + hc.global_position
	var post := Node3D.new(); post.name = "NoticePost"; P.level.add_child(post); post.global_position = nb + Vector3(0, 0, 0.9)
	P.pickups["notice"] = {"node": post, "label": "Read the notice board", "taken": false, "live": true}
	await P._say([["Odda", "Maren's pinned a notice on the board in the plaza, for that salve. She's paying. Go on."]])
	P._objective("Read the notice board in the plaza", nb + Vector3(0, 2.5, 0), "Notice board")
	await P._interact("notice"); P.pickups.notice.taken = true
	await _choose("Notices", [["Wanted: Hollin's salve for burns, for Dunn of Farhallow. Bring it to Maren at the Wayhouse. 12 coin.", true],
		["Hands wanted at the old quarry. Ask for Tam.", false], ["Lost: a grey cat, answers to Soot. Reward.", false]], 0)
	tip("Notice boards in every town have work: deliveries, hunts, gathering. Work pays in coin and experience.")
	P.talkable["Maren"] = "Give Maren the salve"
	P._objective("Take the salve to Maren at the Wayhouse", maren_at + Vector3(0, 2, 0), "Maren")
	await P._interact("Maren"); P.talkable.erase("Maren")
	bag.salve = maxi(0, int(bag.get("salve", 0)) - 1)
	await P._say([["Maren", "You made it? Yourself? ...Dunn'll pretend it doesn't sting. Here, twelve, as I said. And thank you."]])
	coin += 12; P.hud.toast("+12 coin", PrologueHUD.GOLD); gain_xp(60)
	if level < 2: gain_xp(XP_NEXT - xp)
	await P._wait(2.0)
	tip("Everything you do earns experience: gathering, making, work, fights. Each level gives a point for the skill web.")
	# --- food ---
	await P._say([["Maren", "Now eat something. Bryn's stall by the stone does a fish stew that'd raise the dead."]])
	P.talkable["Bryn"] = "Buy food from Bryn"
	P._objective("Buy a bowl of stew from Bryn's stall", bryn.global_position + Vector3(0, 2, 0), "Bryn")
	if P.auto: await P._reach(bryn.global_position + Vector3(1.2, 0, 0), 1.8); coin -= 3; buff = "Well fed: you heal faster (30 min)"
	await P._until(func(): return buff != "")
	P.talkable.erase("Bryn")
	tip("Food gives you a buff for a while. A cook's food gives better ones.")
	# --- lantern, the market and the chandler ---
	P.talkable["Kesk"] = "Talk to Kesk"
	P._objective("Talk to Kesk in the plaza", kesk_at + Vector3(0, 2, 0), "Kesk")
	await P._interact("Kesk"); P.talkable.erase("Kesk")
	await P._say([["Kesk", "Here. Garr's spare lantern. He'd want it walking north, not rusting on a hook."],
		["Kesk", "It's empty. Pell the chandler sells oil, down the harbour street. Short of coin? The market hall buys anything that's anything. Even that gull you whittled."]])
	P.hud.toast("+1 Warden's lantern (empty)")
	P._objective("Sell the carved gull at the market hall", stations.market.global_position + Vector3(0, 2, 0), "Market hall")
	tip("The market is shared by everyone: list a thing for a small fee and buyers come to it.")
	if P.auto: await P._reach(stations.market.global_position, 1.5); await _market()
	await P._until(func(): return int(bag.get("gull", 0)) == 0)
	P.talkable["Pell"] = "Buy from Pell"
	P._objective("Buy lamp oil from Pell the chandler", pell.global_position + Vector3(0, 2, 0), "Pell")
	if P.auto: await P._reach(pell.global_position + Vector3(1.2, 0, 0), 1.8); coin -= 4; add("oil")
	await P._until(func(): return int(bag.get("oil", 0)) > 0)
	P.talkable.erase("Pell")
	bag.oil = int(bag.oil) - 1; lantern_lit = true
	var lamp := OmniLight3D.new(); lamp.name = "Lantern"; lamp.light_color = Color(1.0, 0.82, 0.55); lamp.light_energy = 1.2; lamp.omni_range = 7.0
	P.player.add_child(lamp); lamp.position = Vector3(0.35, 1.1, 0.1)
	P.hud.toast("Your lantern is lit", PrologueHUD.GOLD)
	tip("Your lantern pushes the Fog back. It burns oil: buy it, or render it from fish and fat.")
	await P._shot("9f_lantern", pell.global_position + Vector3(0, 1.2, 0))

static func V(a: Array) -> Vector2: return Vector2(float(a[0]), float(a[1]))
