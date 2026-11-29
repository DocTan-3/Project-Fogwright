## The crafting the tutorial teaches (docs/crafting.md, decided 2026-11-29): nine crafts, each with its own station;
## anyone can gather and make every craft's first (T1) recipes; one refining step (ore to bars, logs to planks, hides to
## leather). At Hollin's Crafters' Yard every craft has a public station. Pick a recipe at a station, the materials go
## in, a short timer runs, the item comes out with the maker's name on it.
class_name Crafting
extends RefCounted

const ITEMS := {
	"log": "Oak log", "balm": "Sweet balm", "ironstone": "Iron-stone", "brass": "Brass scrap", "fish": "Mackerel", "hide": "Rawhide offcut",
	"linen": "Linen strip", "ironbar": "Iron bar", "planks": "Planks", "leather": "Leather",
	"salve": "Hollin's salve", "bandage": "Bandage", "nails": "Iron nails", "rivets": "Iron rivets", "arrows": "Arrows",
	"gear": "Brass gear", "oar": "Oar", "stew": "Fish stew", "oil": "Plain lamp oil", "charm": "Brass charm", "strap": "Leather strap",
	"gull": "Carved gull (a keepsake of Farhallow)", "coin": "Coin",
}
## station id -> [its name, the craft it belongs to ("" for refining), [recipes: [makes, how many, {material: count}, secs]]]
const STATIONS := {
	"forge": ["Forge and anvil", "Smith", [["nails", 10, {"ironbar": 1}, 3.0]]],
	"plate_forge": ["Plate forge", "Armourer", [["rivets", 20, {"ironbar": 1}, 3.0]]],
	"smelter": ["Smelter", "", [["ironbar", 1, {"ironstone": 2}, 3.0]]],
	"alchemy": ["Alchemy table", "Alchemist", [["salve", 1, {"balm": 3}, 3.0], ["bandage", 2, {"linen": 2}, 2.0]]],
	"kitchen": ["Kitchen hearth", "Cook", [["stew", 1, {"fish": 1, "balm": 1}, 3.0], ["oil", 1, {"fish": 1}, 2.5]]],
	"relic": ["Relic bench and rendering still", "Relicwright", [["charm", 1, {"brass": 1}, 3.0]]],
	"workbench": ["Workbench", "Tinkerer", [["gear", 1, {"brass": 1}, 3.0]]],
	"gun_bench": ["Gun bench", "Gunwright", [["arrows", 10, {"log": 1}, 3.0]]],
	"sawpit": ["Sawpit", "", [["planks", 2, {"log": 1}, 2.5]]],
	"tanning": ["Tanning racks and loom", "Leatherworker", [["leather", 1, {"hide": 2}, 3.0], ["strap", 1, {"leather": 1}, 2.0]]],
	"slipway": ["Slipway", "Shipwright", [["oar", 1, {"planks": 2}, 3.0]]],
}
## the nine crafts, what each was in Farhallow ("what you were before the Fog came") and its first recipe at the yard
const CRAFTS := [["Smith", "the forge", "forge", "nails"], ["Gunwright", "the bowyer's bench", "gun_bench", "arrows"],
	["Leatherworker", "the tannery", "tanning", "leather"], ["Armourer", "the plate forge", "plate_forge", "rivets"],
	["Tinkerer", "the workbench", "workbench", "gear"], ["Shipwright", "the slipway", "slipway", "oar"],
	["Alchemist", "the still-room", "alchemy", "bandage"], ["Cook", "the kitchen", "kitchen", "stew"], ["Relicwright", "the relic bench", "relic", "charm"]]
## where each raw material is gathered (Gatherable kinds), for the hints
const SOURCE := {"log": ["log", "the woodlot, west along the coast road and up the track"], "balm": ["herb", "the river meadow, over the bridge and up the mill lane"],
	"ironstone": ["ore", "the old quarry, up the track past the meadow"], "brass": ["scrap", "the wreck on the west beach"],
	"fish": ["fish", "the end of the west quay"], "hide": ["hide", "the tannery's offcut pile, over the bridge"]}

static func name_of(id: String) -> String: return ITEMS.get(id, id)

## what a recipe still needs from a bag (empty when it can be made)
static func missing(recipe: Array, bag: Dictionary) -> Dictionary:
	var out := {}
	for m in recipe[2]:
		var have: int = bag.get(m, 0)
		if have < int(recipe[2][m]): out[m] = int(recipe[2][m]) - have
	return out

## the raw materials (and their counts) that a final item needs, through one refining step
static func raw_for(item: String, n := 1) -> Dictionary:
	if SOURCE.has(item): return {item: n}
	for st in STATIONS:
		for r in STATIONS[st][2]:
			if r[0] == item:
				var need := {}; var times := int(ceil(float(n) / float(r[1])))
				for m in r[2]:
					var sub := raw_for(m, int(r[2][m]) * times)
					for k in sub: need[k] = need.get(k, 0) + sub[k]
				return need
	return {}

static func recipe_for(item: String) -> Array:
	for st in STATIONS:
		for r in STATIONS[st][2]: if r[0] == item: return [st, r]
	return []
