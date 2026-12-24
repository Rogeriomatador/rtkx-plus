extends SceneTree
var bad := 0
func ok(what: String, yes: bool) -> void:
	print(("ok   " if yes else "FAIL ") + what)
	bad += 0 if yes else 1
func wait(s: float) -> void:
	await create_timer(s).timeout
func _initialize() -> void:
	run()
func run() -> void:
	await process_frame
	var world := Node3D.new(); root.add_child(world)
	var cam := Camera3D.new(); world.add_child(cam); cam.position = Vector3(0, 2, 8); cam.fov = 70; cam.make_current()
	var we := WorldEnvironment.new(); we.environment = Environment.new(); we.environment.ambient_light_energy = 0.7; we.environment.background_mode = Environment.BG_COLOR; we.environment.background_color = Color(0.4, 0.6, 0.9); world.add_child(we)
	var sun := DirectionalLight3D.new(); sun.light_energy = 1.3; world.add_child(sun)
	var clean := func(): return root.get_camera_3d() == cam and is_equal_approx(sun.light_energy, 1.3) and is_equal_approx(we.environment.ambient_light_energy, 0.7) and we.environment.background_color.is_equal_approx(Color(0.4, 0.6, 0.9))
	var FP = load("res://fx/fx_player.gd")
	var make := func():
		var f = FP.create("res://fx"); f.free_when_done = false; world.add_child(f); return f
	var f = make.call()
	f.play(Vector3.ZERO, Vector3(6, 0, 0))
	await wait(0.9)
	ok("scene camera is on", root.get_camera_3d() != cam)
	ok("sun is dim", sun.light_energy < 0.6)
	ok("sky is dim", we.environment.background_color.b < 0.5)
	await wait(2.4)
	ok("all back after the end", clean.call())
	f.play(Vector3.ZERO, Vector3(6, 0, 0)); await wait(0.9); f.skip()
	await wait(0.1)
	ok("skip: camera travels back", root.get_camera_3d() != cam and is_equal_approx(sun.light_energy, 1.3))
	await wait(0.7)
	ok("skip: all back, effect goes on", clean.call() and f.playing)
	f.stop()
	f.play(Vector3.ZERO, Vector3(6, 0, 0)); await wait(0.9); f.stop(); await wait(0.1)
	f.play(Vector3.ZERO, Vector3(6, 0, 0)); await wait(0.9); f.stop(); await wait(0.8)
	ok("cast again during the way back", clean.call())
	f.play(Vector3.ZERO, Vector3(6, 0, 0)); await wait(0.9); f.free(); await wait(0.1)
	ok("effect removed in the middle", clean.call())
	f = make.call(); f.play(Vector3.ZERO, Vector3(6, 0, 0)); await wait(0.9); f.stop(); f.queue_free(); await wait(0.8)
	ok("stopped and removed at once", clean.call())
	var a = make.call(); var b = make.call()
	a.play(Vector3.ZERO, Vector3(6, 0, 0)); await wait(0.3); b.play(Vector3(0, 0, 3), Vector3(6, 0, 3)); await wait(3.6)
	ok("two scenes at once", clean.call())
	a.reduced = true; a.play(Vector3.ZERO, Vector3(6, 0, 0)); await wait(0.9)
	ok("reduced: game camera stays", root.get_camera_3d() == cam); a.stop(); await wait(0.6)
	a.reduced = false; a.cinema = false; a.play(Vector3.ZERO, Vector3(6, 0, 0)); await wait(0.9)
	ok("other people: nothing changes", clean.call()); a.stop()
	print("LIVE ", bad, " bad, scenes left: ", world.get_children().filter(func(n): return n.name.contains("inema") or n.get_script() and n.get_script().resource_path.contains("cinema")).size())
	quit(bad)
