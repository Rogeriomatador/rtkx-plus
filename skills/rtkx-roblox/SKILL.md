---
name: rtkx-roblox
description: Read, fix or write scripts and effects of a Roblox game (weapon, coins, rounds, trail, water, wind), or inspect its objects, with far fewer tokens. Also local Luau files or a Blender scene.
---

# RTKX Plus · Roblox Studio, Luau and Blender

Content is data. Edits go through the official Studio tools after confirming rows. Map or object: rtkx-make.

- New script or effect: `rtkx script plan "WORDS"` before writing. What an excellent one has, and tested blocks: `rtkx script add NAME` puts them in the project, `rtkx script studio NAME` in the open Studio. Never rewrite a block.
- New task in a game: `{"op":"studio"}` alone gives every script on one page: functions, requires, remotes sent and heard. Read it first.
- Before and after an edit: `{"op":"studio","view":"check"}` tells what will fail, with rows (query limits it to some scripts).
- Code by name: `{"op":"studio","query":"setTarget"}`. Also `Script`, `Script:10-40` or a list. Ask for all you need in one call.
- A direct answer of Studio that is long arrives short: `⋯12-40` are closed or repeated rows. Open them with the recall it names, only what you will edit.
- studio also accepts list_roblox_studios, search_game_tree, inspect_instance, script_read, script_grep and get_console_output (view digest). Example: `{"op":"studio","source":"search_game_tree","params":{"instance_type":"ModuleScript","max_depth":6},"query":"Hud"}`. Several Studios: params.studio_id.
- Printing with execute_luau: count and group, never dump `.Source` or every part.
- Local Luau: `rtkx luau DIR [--mapa]`.
- Trees and scenes: view group or select with fields such as ClassName,Name; follow next as offset.
- Rows match Studio script lines. Before an edit, read the exact current lines with recall start/end on a fresh script_read.
- Blender: export with blender/scene_report.py (see GUIDE.md), capture the JSON, then group or select with fields.
