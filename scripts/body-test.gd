extends SceneTree
# Used by fx.test.cjs. Two skeletons with open arms and bones turned at random: the names of Godot, and those of Mixamo.
# Prints where the parts of the body are, in the space of the recipe, while the ability plays.


func _initialize() -> void:
	_run()


func _skeleton(mixamo: bool, unit: float) -> Skeleton3D:
	var s := Skeleton3D.new()
	var rng := RandomNumberGenerator.new()
	rng.seed = 7
	var at := {"Hips": Vector3(0, 0.539, 0), "Chest": Vector3(0, 0.609, 0), "Head": Vector3(0, 0.824, 0)}
	for side in [["Right", -1.0], ["Left", 1.0]]:  # It looks to +z, so its right is -x.
		at[side[0] + "UpperArm"] = Vector3(side[1] * 0.125, 0.799, 0)
		at[side[0] + "LowerArm"] = Vector3(side[1] * 0.29, 0.799, 0)
		at[side[0] + "Hand"] = Vector3(side[1] * 0.43, 0.799, 0)
		at[side[0] + "UpperLeg"] = Vector3(side[1] * 0.055, 0.519, 0)
		at[side[0] + "LowerLeg"] = Vector3(side[1] * 0.055, 0.282, 0)
		at[side[0] + "Foot"] = Vector3(side[1] * 0.055, 0.045, 0)
	var other := {"Chest": "Spine2", "UpperArm": "Arm", "LowerArm": "ForeArm", "UpperLeg": "UpLeg", "LowerLeg": "Leg"}
	var up := {"Chest": "Hips", "Head": "Chest", "UpperArm": "Chest", "LowerArm": "UpperArm", "Hand": "LowerArm", "UpperLeg": "Hips", "LowerLeg": "UpperLeg", "Foot": "LowerLeg"}
	var rest := {}
	for bone: String in at:
		var side := "Right" if bone.begins_with("Right") else ("Left" if bone.begins_with("Left") else "")
		var part := bone.trim_prefix(side)
		var own := s.add_bone(("mixamorig_" + side + other.get(part, part)) if mixamo else bone)
		rest[bone] = Transform3D(Basis.from_euler(Vector3(rng.randf(), rng.randf(), rng.randf()) * 6.0), at[bone] * unit)
		var parent: String = up.get(part, "")
		if parent in ["UpperArm", "LowerArm", "UpperLeg", "LowerLeg"]:
			parent = side + parent
		if parent != "":
			s.set_bone_parent(own, at.keys().find(parent))
		s.set_bone_rest(own, (rest[parent] as Transform3D).affine_inverse() * rest[bone] if parent != "" else rest[bone])
	s.reset_bone_poses()
	return s


func _run() -> void:
	await process_frame
	var camera := Camera3D.new()
	root.add_child(camera)
	camera.position = Vector3(5, 3, 20)
	camera.current = true
	var out := []
	for mixamo in [false, true]:
		var unit := 1.8 if mixamo else 1.0
		var holder := Node3D.new()
		holder.position = Vector3(3, 0, 5)
		holder.rotation.y = 0.8 if mixamo else 0.0
		root.add_child(holder)
		var skeleton := _skeleton(mixamo, unit)
		holder.add_child(skeleton)
		var player := FxPlayer.create("res://fx")
		root.add_child(player)
		if not player.attach(skeleton):
			printerr("SCRIPT ERROR: no bones")
		player.free_when_done = false
		player.play(holder.position, holder.position + Vector3(3, 0, 1) * unit, unit)
		player.set_process(false)
		var rows := []
		for t in [0.3, 0.62, 0.8, 1.12, 1.33, 1.6, 2.2]:
			player.time = t
			player.body.time = t
			player.body.influence = 1.0
			await process_frame
			await process_frame
			var row := {"t": t}
			var read := func() -> void:
				for key in ["handR", "handL", "elbowR", "kneeR", "kneeL", "footR", "footL", "chest", "hips", "shoulderR"]:
					var p: Vector3 = player.global_transform.affine_inverse() * player.body.point(key)
					row[key] = [p.x, p.y, p.z]
			skeleton.skeleton_updated.connect(read)
			await process_frame
			await process_frame
			skeleton.skeleton_updated.disconnect(read)
			rows.append(row)
		out.append(rows)
		# The end: the pose of the character comes back.
		player.stop()
		await process_frame
		await process_frame
	# The ready script: the model turns to the target, and the lightning starts at the real hand.
	var model := Node3D.new()
	root.add_child(model)
	var last := _skeleton(false, 1.8)
	model.add_child(last)
	var ability := Node3D.new()
	ability.set_script(load("res://fx/thunder_throw_ability.gd"))
	ability.skeleton = last
	ability.model = model
	ability.position = Vector3(0, 1.2, 0)
	root.add_child(ability)
	await physics_frame
	var cast: bool = ability.cast(Vector3(8, 0, 0))
	await create_timer(1.5).timeout
	var hand: float = (ability._fx.to_global(ability._fx._cast) as Vector3).y
	print("ABILITY ", cast and absf(angle_difference(model.rotation.y, PI / 2.0)) < 0.05 and hand > 1.0 and hand < 2.2 and ability._fx.body.active)
	await create_timer(1.6).timeout
	print("AFTER ", not ability._fx.body.active and not ability._fx.playing)
	print("BODY ", JSON.stringify(out))
	quit()
