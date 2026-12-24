extends SceneTree
# Used by fx.test.cjs. Two abilities in a small world: Place stands at the target, Shot leaves the hand.

var got := {}


func _initialize() -> void:
	_run()


func _body(at: Vector3, size: Vector3, enemy := false) -> StaticBody3D:
	var body := StaticBody3D.new()
	if enemy:
		body.set_script(load("res://enemy.gd"))
	var shape := CollisionShape3D.new()
	shape.shape = BoxShape3D.new()
	shape.shape.size = size
	if enemy:
		shape.position.y = size.y / 2.0  # The origin is at the feet.
	body.add_child(shape)
	body.position = at
	root.add_child(body)
	return body


func _ability(name: String, at: Vector3) -> Node3D:
	var node := Node3D.new()
	node.set_script(load("res://fx/%s/%s_ability.gd" % [name, name]))
	node.position = at
	root.add_child(node)
	node.cooldown = 0.0
	return node


func _wait(seconds: float) -> void:
	await create_timer(seconds).timeout


func _run() -> void:
	await process_frame
	var camera := Camera3D.new()
	root.add_child(camera)
	camera.position = Vector3(5, 3, 20)
	camera.current = true
	var man := Vector3(0.6, 1.8, 0.6)
	_body(Vector3(0, -0.5, 0), Vector3(200, 1, 800))
	var place := _ability("place", Vector3(0, 1.2, 0))
	var shot := _ability("shot", Vector3(0, 1.2, 0))

	# 1 In the open: where the effect is drawn, and who takes damage.
	var enemy := _body(Vector3(10, 0, 0), man, true)
	await physics_frame
	await physics_frame
	place.cast(Vector3(10, 0, 0))
	got["place is drawn at the target"] = place._fx.global_position.distance_to(Vector3(10, 0, 0)) < 0.05
	await _wait(0.4)
	got["place deals damage once"] = enemy.taken == 25.0
	place.cast(Vector3(10, 1.6, 0))
	got["place aimed at the head stands on the floor"] = absf(place._target.y) < 0.05
	await _wait(0.4)
	enemy.taken = 0.0
	shot.cast(Vector3(10, 0, 0))
	got["shot leaves the hand"] = shot._fx.global_position.distance_to(Vector3(0, 1.2, 0)) < 0.05
	await _wait(0.4)
	got["shot deals damage"] = enemy.taken == 25.0
	shot.cast(Vector3(60, 0, 50))
	got["a far target ends on the floor"] = absf(shot._target.y) < 0.1 and shot._target.distance_to(shot.global_position) < 19.0

	# 2 Behind a wall.
	_body(Vector3(5, 2, 100), Vector3(0.3, 4, 10))
	enemy = _body(Vector3(6.2, 0, 100), man, true)
	var before := _body(Vector3(4, 0, 100.5), man, true)
	await physics_frame
	await physics_frame
	for node in [place, shot]:
		node.global_position = Vector3(0, 1.2, 100)
		node.cast(Vector3(6.2, 0, 100))
		await _wait(0.4)
	got["the wall protects"] = enemy.taken == 0.0
	got["whoever is before the wall takes damage"] = before.taken == 50.0

	# 3 The hand is already past a thin wall.
	_body(Vector3(0.3, 2, 200), Vector3(0.2, 4, 10))
	enemy = _body(Vector3(3, 0, 200), man, true)
	var caster := _body(Vector3(-0.2, 0, 200), Vector3(0.4, 1.8, 0.4))
	await physics_frame
	await physics_frame
	shot.caster = caster
	shot.global_position = Vector3(0.6, 1.2, 200)
	shot.cast(Vector3(3, 0, 200))
	await _wait(0.4)
	got["no shot through a thin wall"] = enemy.taken == 0.0 and shot._target.x < 0.25
	shot.caster = null

	# 4 A crowd of scenery does not hide the enemy.
	enemy = _body(Vector3(5, 0, 300), man, true)
	for i in 100:
		_body(Vector3(4 + (i % 10) * 0.2, -0.1, 299 + floorf(i / 10.0) * 0.2), Vector3(0.1, 0.1, 0.1))
	await physics_frame
	await physics_frame
	place.global_position = Vector3(0, 1.2, 300)
	place.cast(Vector3(5, 0, 300))
	await _wait(0.4)
	got["scenery does not hide the enemy"] = enemy.taken == 25.0

	# 5 Higher ground, a wall ahead with the target behind, a ceiling, and clicks on a thin wall.
	_body(Vector3(11, 1, 400), Vector3(6, 2, 20))
	var high := _body(Vector3(10, 2, 400), man, true)
	_body(Vector3(1.2, 2, 500), Vector3(0.2, 4, 10))
	var behind := _body(Vector3(-8, 0, 500), man, true)
	var turned := _body(Vector3(0.7, 0, 500), Vector3(0.2, 1.8, 0.2))
	_body(Vector3(10, 3.1, 600), Vector3(8, 0.2, 8))
	var below := _body(Vector3(10, 0, 600), man, true)
	var above := _body(Vector3(10, 3.2, 600), man, true)
	_body(Vector3(8, 2, 700), Vector3(0.2, 4, 40))
	var hidden := _body(Vector3(9.3, 0, 700), man, true)
	await physics_frame
	await physics_frame
	for node in [place, shot]:
		var kind: String = "place" if node == place else "shot"
		node.global_position = Vector3(0, 1.2, 400)
		node.cast(Vector3(9.7, 3.2, 400))
		await _wait(0.4)
		got[kind + " reaches an enemy on higher ground"] = high.taken == 25.0
		high.taken = 0.0
		node.caster = turned
		node.global_position = Vector3(1.4, 1.2, 500)
		node.cast(Vector3(-8, 0, 500))
		await _wait(0.4)
		got[kind + " reaches behind when a wall is ahead"] = behind.taken == 25.0
		behind.taken = 0.0
		node.caster = null
		node.global_position = Vector3(0, 1.2, 600)
		node.cast(Vector3(10, 3.0, 600))
		await _wait(0.4)
		got[kind + " does not pass through the ceiling"] = above.taken == 0.0
		node.cast(Vector3(9.7, 1.6, 600))
		await _wait(0.4)
		got[kind + " hits below a ceiling"] = below.taken >= 25.0 and above.taken == 0.0
		below.taken = 0.0
		for i in 40:
			node.global_position = Vector3(0, 1.2, 700)
			node.cast(Vector3(7.9, 0.3 + 0.05 * i, 698.7 + 0.067 * i))
			node._strike(node._target)
		await _wait(0.4)
	got["clicks on a thin wall never pass"] = hidden.taken == 0.0

	# 6 Pause, bad input and leaving the tree.
	place.cooldown = 0.5
	place.cast(Vector3(5, 0, 300))
	paused = true
	await _wait(0.8)
	paused = false
	got["the cooldown stops with the pause"] = not place.cast(Vector3(5, 0, 300))
	await _wait(0.7)
	got["the cooldown ends"] = place.cast(Vector3(5, 0, 300))
	got["bad positions are refused"] = not shot.cast(Vector3(NAN, 0, 0)) and not shot.cast(Vector3(INF, 0, 0))
	root.remove_child(place)
	await _wait(0.4)
	place.free()
	print("RESULT ", JSON.stringify(got))
	quit()
