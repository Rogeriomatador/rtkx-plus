class_name FxPlayer
extends Node3D
## Plays an effect made by RTKX Plus. Visual only: damage and hits belong to your game code.
##
##   var fx := FxPlayer.create("res://fx/azure_orb")
##   add_child(fx)
##   fx.cue.connect(func(cue_name, shake): ...)   # sounds, damage, camera shake
##   fx.play(hand.global_position, target_on_the_floor, 1.8)   # 1.8 = height of the character

signal cue(cue_name: String, shake: float)
signal finished

const BIAS := 0.004
const SHADER := preload("fx_piece.gdshader")

static var _library := {}

var time := 0.0
var playing := false
var free_when_done := true
var only: Array = []  ## Names of pieces to show. Empty shows all.
var _fx: Dictionary
var _cast := Vector3.ZERO
var _hit := Vector3.RIGHT
var _nodes := {}
var _spare: Array[MeshInstance3D] = []
var _next_cue := 0


static func create(folder: String) -> FxPlayer:
	var player := FxPlayer.new()
	player._fx = _load(folder)
	return player


static func _load(folder: String) -> Dictionary:
	if _library.has(folder):
		return _library[folder]
	var fx: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(folder.path_join("fx.json")))
	var scene: Node = (load(folder.path_join("pieces.glb")) as PackedScene).instantiate()
	var meshes := {}
	for node in scene.find_children("*", "MeshInstance3D", true, false):
		meshes[String(node.name)] = (node as MeshInstance3D).mesh
	scene.free()
	for piece in fx.pieces:
		if not meshes.has(piece):
			push_error("Missing mesh %s in %s" % [piece, folder])
			continue
		fx.pieces[piece].mesh = meshes[piece]
		fx.pieces[piece].material = _material(fx.pieces[piece].solid, fx.pieces[piece].add, Color(fx.palette.glow))
	fx.path.cast = _vec(fx.path.cast)
	fx.path.hit = _vec(fx.path.hit)
	for a in fx.actors:
		for key in ["pos", "shift", "rot", "spin", "vel"]:
			a[key] = _vec(a[key])
		for key in ["scale", "tint", "slide", "roll"]:
			for k in a.get(key, []):
				k[1] = _vec(k[1])
	_library[folder] = fx
	return fx


static func _material(solid: bool, add: bool, glow: Color) -> ShaderMaterial:
	var kind := "solid" if solid else ("add" if add else "mix")
	var key := kind + glow.to_html()
	if _library.has(key):
		return _library[key]
	var shader := Shader.new()
	shader.code = SHADER.code.replace("/*BLEND*/", "blend_add" if add else "blend_mix") \
		.replace("/*DEPTH*/", "depth_draw_opaque" if solid else "depth_draw_never") \
		.replace("/*ALPHA*/", "if (a < 0.999 && fract(52.98 * fract(dot(FRAGCOORD.xy, vec2(0.0671, 0.00584)))) >= a) { discard; }" if solid else "ALPHA = a;")
	var material := ShaderMaterial.new()
	material.shader = shader
	var top := maxf(maxf(glow.r, glow.g), maxf(glow.b, 0.001))
	var energy := Vector3.ONE
	for i in 3:
		energy[i] += 1.2 * smoothstep(0.75, 1.0, glow[i] / top)
	material.set_shader_parameter("energy", energy)
	_library[key] = material
	return material


## Start the effect. from: the hand. to: the target on the floor. height: size of the character.
## An effect made in one place (cast and hit of the recipe are equal) stands at to.
func play(from: Vector3, to: Vector3, height := 1.8) -> void:
	aim(from, to, height)
	time = 0.0
	_next_cue = 0
	playing = true
	seek(0.0)


func aim(from: Vector3, to: Vector3, height := 1.8) -> void:
	var forward := to - from
	forward.y = 0.0
	forward = forward.normalized() if forward.length() > 0.001 else Vector3.RIGHT
	var origin := to if _fx.path.cast.distance_to(_fx.path.hit) < 0.001 else from
	global_transform = Transform3D(Basis(forward, Vector3.UP, forward.cross(Vector3.UP)).scaled(Vector3.ONE * height), origin)
	_cast = Vector3.ZERO
	_hit = global_transform.affine_inverse() * to


func stop() -> void:
	playing = false
	for index in _nodes.keys():
		_release(index)


func _process(delta: float) -> void:
	if not playing:
		return
	time += delta
	while _next_cue < _fx.cues.size() and time >= _fx.cues[_next_cue].at:
		var c: Dictionary = _fx.cues[_next_cue]
		_next_cue += 1
		cue.emit(c.name, c.shake)
		if not playing:  # The handler stopped the effect.
			return
	if time >= _fx.duration:
		stop()
		finished.emit()
		if free_when_done and not playing:  # The handler may have started it again.
			queue_free()
		return
	seek(time)


## Show the exact moment t. The same t always gives the same picture.
func seek(t: float) -> void:
	var camera := get_viewport().get_camera_3d()
	if camera == null:
		return
	var eye := global_transform.affine_inverse() * camera.global_position
	for index in _fx.actors.size():
		var a: Dictionary = _fx.actors[index]
		if t < a.at[0] or t >= a.at[1] or not (only.is_empty() or a.piece in only):
			_release(index)
			continue
		var node: MeshInstance3D = _nodes.get(index)
		if node == null:
			node = _take(a.piece)
			_nodes[index] = node
		_pose(node, a, t, eye)


func _take(piece: String) -> MeshInstance3D:
	var node: MeshInstance3D = _spare.pop_back()
	if node == null:
		node = MeshInstance3D.new()
		node.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		node.sorting_use_aabb_center = false
		# Godot simplifies imported meshes and ignores vertex colours, which erases the soft halos.
		node.lod_bias = 128.0
		add_child(node)
	node.mesh = _fx.pieces[piece].get("mesh")
	node.material_override = _fx.pieces[piece].get("material")
	node.show()
	return node


func _release(index: int) -> void:
	var node: MeshInstance3D = _nodes.get(index)
	if node != null:
		node.hide()
		_spare.append(node)
		_nodes.erase(index)


func _pose(node: MeshInstance3D, a: Dictionary, t: float, eye: Vector3) -> void:
	var age: float = t - a.at[0]
	var moved: float = minf(age, a.land) if a.has("land") else age
	var drag: float = a.get("drag", 0.0)
	var far := (1.0 - exp(-drag * moved)) / drag if drag > 0.0 else moved
	var p: Vector3 = _anchor(a, minf(t, a.at[0] + moved)) + (sample(a.slide, t) if a.has("slide") else a.pos) + a.vel * far
	p.y -= 0.5 * a.gravity * moved * moved
	var to := eye - p
	var frame := _face(a.face, to)
	var size: Vector3 = sample(a.scale, t)
	if a.has("stretch"):  # The recipe has one distance; the game has another.
		var plan: Vector3 = _fx.path.hit - _fx.path.cast
		var real := _hit - _cast
		if plan.length() > 0.001 and real.length() > 0.001:
			size.x *= real.length() / plan.length()
			frame = Basis(Vector3.BACK, atan2(real.y, real.x) - atan2(plan.y, plan.x)) * frame
	p += frame * (a.shift as Vector3) + to.normalized() * a.bias * BIAS
	var turn: Vector3 = ((sample(a.roll, t) if a.has("roll") else a.rot) + a.spin * moved) * (PI / 180.0)
	size = size.max(Vector3.ONE * 0.00001)  # Never a flat matrix. The ease back passes below zero.
	var basis := frame * Basis.from_euler(turn, EULER_ORDER_XYZ) * Basis.from_scale(size)
	node.transform = Transform3D(basis, p)
	node.sorting_offset = a.bias * BIAS
	var tint: Vector3 = sample(a.tint, t)
	var c := Color(tint.x, tint.y, tint.z).srgb_to_linear()
	node.set_instance_shader_parameter(&"fx_tint", Vector4(c.r, c.g, c.b, sample(a.alpha, t)))
	node.set_instance_shader_parameter(&"fx_wipe", Vector2(sample(a.wipe, t) if a.has("wipe") else 1.0, sample(a.erase, t) if a.has("erase") else 0.0))


func _anchor(a: Dictionary, t: float) -> Vector3:
	if a.anchor == "cast":
		return _cast
	if a.anchor == "hit":
		return _hit
	var span: Array = _fx.path.time
	var k: float = a.along if a.anchor == "path" else (0.0 if t <= span[0] else (1.0 if t >= span[1] else (t - span[0]) / (span[1] - span[0])))
	var p := _cast + (_hit - _cast) * k
	p.y = _hit.y if a.anchor == "ground" else p.y + _fx.path.arc * 4.0 * k * (1.0 - k)
	return p


static func _face(kind: String, to: Vector3) -> Basis:
	var x := Vector3.RIGHT
	var y := Vector3.UP
	var z := Vector3.BACK
	match kind:
		"camera":
			z = to.normalized()
			var side := Vector3.UP.cross(z)
			if side.length() > 0.0001:
				x = side.normalized()
			y = z.cross(x)
		"x":
			if Vector2(to.y, to.z).length() > 0.0001:
				z = Vector3(0, to.y, to.z).normalized()
			y = z.cross(x)
		"y":
			if Vector2(to.x, to.z).length() > 0.0001:
				z = Vector3(to.x, 0, to.z).normalized()
			x = y.cross(z)
	return Basis(x, y, z)


static func sample(keys: Array, t: float) -> Variant:
	if t <= keys[0][0]:
		return keys[0][1]
	for i in range(1, keys.size()):
		if t < keys[i][0]:
			var a: Array = keys[i - 1]
			var b: Array = keys[i]
			return a[1] + (b[1] - a[1]) * _ease(b[2], (t - a[0]) / (b[0] - a[0]))
	return keys[-1][1]


static func _ease(kind: String, x: float) -> float:
	match kind:
		"in": return x * x * x
		"out": return 1.0 - pow(1.0 - x, 3.0)
		"inout": return x * x * (3.0 - 2.0 * x)
		"back": return 1.0 + 2.70158 * pow(x - 1.0, 3.0) + 1.70158 * pow(x - 1.0, 2.0)
		"step": return 0.0
	return x


static func _vec(v: Variant) -> Vector3:
	return v if v is Vector3 else Vector3(v[0], v[1], v[2])
