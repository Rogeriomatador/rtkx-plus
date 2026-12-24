extends SceneTree
# Renders the shots of the recipe to PNG, to compare Godot with the reference image.
# godot --path PROJECT --position 4000,4000 --script res://fx/NAME/fx_shots.gd -- OUTPUT_FOLDER


func _initialize() -> void:
	_run()


func _run() -> void:
	await process_frame  # The window is not in the tree yet.
	var folder: String = (get_script() as Script).resource_path.get_base_dir()
	var out: String = OS.get_cmdline_user_args()[0]
	var fx: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(folder.path_join("fx.json")))
	for shot in fx.shots:
		var view := SubViewport.new()
		view.size = Vector2i(shot.size[0], shot.size[1])
		view.own_world_3d = true
		view.msaa_3d = Viewport.MSAA_4X
		view.render_target_update_mode = SubViewport.UPDATE_ALWAYS
		root.add_child(view)
		view.add_child(_environment(Color(fx.palette.background)))
		var camera := Camera3D.new()
		camera.fov = 24.0
		view.add_child(camera)
		var yaw := deg_to_rad(shot.yaw)
		var pitch := deg_to_rad(shot.pitch)
		var look := Vector3(shot.look[0], shot.look[1], shot.look[2])
		var away := Vector3(sin(yaw) * cos(pitch), sin(pitch), cos(yaw) * cos(pitch))
		camera.position = look + away * shot.height / 2.0 / tan(deg_to_rad(12.0))
		camera.basis = load(folder.path_join("fx_player.gd"))._face("camera", away)  # look_at fails straight from above.
		if shot.has("lens"):
			var m: Array = shot.lens.turn
			camera.fov = shot.lens.fov
			camera.position = Vector3(shot.lens.eye[0], shot.lens.eye[1], shot.lens.eye[2])
			camera.basis = Basis(Vector3(m[0][0], m[0][1], m[0][2]), Vector3(m[1][0], m[1][1], m[1][2]), Vector3(m[2][0], m[2][1], m[2][2]))
		camera.current = true
		if shot.floor:
			view.add_child(_floor(Color(fx.palette.floor), look.x))
		var player: Node3D = load(folder.path_join("fx_player.gd")).create(folder)
		view.add_child(player)
		player.only = shot.get("only", [])
		player.aim(Vector3.ZERO if fx.has("body") else Vector3(fx.path.cast[0], fx.path.cast[1], fx.path.cast[2]), Vector3(fx.path.hit[0], fx.path.hit[1], fx.path.hit[2]), 1.0)
		player.seek(shot.time)
		if shot.get("screen", false):
			var scene: Node = load(folder.path_join("fx_cinema.gd")).new()
			player.add_child(scene)
			scene.open(player, player._fx, false)
			scene.update(shot.time)
		for i in 3:
			await process_frame
		await RenderingServer.frame_post_draw
		var error := view.get_texture().get_image().save_png(out.path_join("godot-%s.png" % shot.name))
		if error != OK:
			printerr("SCRIPT ERROR: ", error_string(error))
		view.queue_free()
	print("FX_SHOTS_DONE")
	quit()


func _environment(background: Color) -> WorldEnvironment:
	var e := Environment.new()
	e.background_mode = Environment.BG_COLOR
	e.background_color = background
	e.tonemap_mode = Environment.TONE_MAPPER_LINEAR
	e.glow_enabled = true
	e.glow_blend_mode = Environment.GLOW_BLEND_MODE_ADDITIVE
	e.glow_intensity = 0.35
	e.glow_hdr_threshold = 1.0
	var node := WorldEnvironment.new()
	node.environment = e
	return node


func _floor(color: Color, x: float) -> Node3D:
	var all := Node3D.new()
	var line := color.srgb_to_linear() * 1.9
	_box(all, Vector3(x, -0.012, 2.2), Vector3(18, 0.001, 7.6), color)
	for i in range(-14, 15):
		_box(all, Vector3(x + i * 0.65, -0.0105, 2.2), Vector3(0.008, 0.001, 7.6), line.linear_to_srgb())
	for i in range(-9, 3):
		_box(all, Vector3(x, -0.0105, -i * 0.65), Vector3(18, 0.001, 0.009), line.linear_to_srgb())
	return all


func _box(parent: Node3D, at: Vector3, size: Vector3, color: Color) -> void:
	var mesh := BoxMesh.new()
	mesh.size = size
	var material := StandardMaterial3D.new()
	material.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	material.albedo_color = color
	mesh.material = material
	var node := MeshInstance3D.new()
	node.mesh = mesh
	node.position = at
	parent.add_child(node)
