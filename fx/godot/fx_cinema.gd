extends Node
## The scene of an effect: its camera, the light of the place and what happens on the screen.
## FxPlayer creates it. Everything comes back as it was when it closes, also when the effect is removed.

const SHADER := preload("fx_screen.gdshader")
const RIM := """shader_type spatial;
render_mode unshaded, blend_add, depth_draw_never, shadows_disabled;
uniform vec4 rim = vec4(0.0);
void fragment() { ALBEDO = rim.rgb; ALPHA = rim.a * smoothstep(0.45, 0.9, 1.0 - dot(NORMAL, VIEW)); }"""

static var _dark: Node  ## Only one scene at a time changes the light.

var _player: FxPlayer
var _fx: Dictionary
var _camera: Camera3D
var _before: Camera3D  ## The camera of the game.
var _shot := -1
var _held := Vector3.ZERO
var _layer: CanvasLayer
var _paper: ShaderMaterial
var _titles := {}
var _light: Array = []  ## [object, property, value before]
var _rims: Array = []  ## [mesh, overlay before]
var _rim: ShaderMaterial
var _moves := true
var _leaving := false  ## On its way out of the effect, which may be removed at once.


## camera false: only the screen, for pictures.
func open(player: FxPlayer, fx: Dictionary, camera := true) -> void:
	_player = player
	_fx = fx
	_moves = camera and fx.has("camera") and not player.reduced
	_before = _game_camera()
	if not fx.has("screen"):
		return
	_layer = CanvasLayer.new()
	_layer.layer = 90
	add_child(_layer)
	var paper := ColorRect.new()
	paper.set_anchors_preset(Control.PRESET_FULL_RECT)
	paper.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_paper = ShaderMaterial.new()
	_paper.shader = SHADER
	paper.material = _paper
	_layer.add_child(paper)


func _exit_tree() -> void:
	if not _leaving:
		_restore()


## The camera of the game, also while the camera of another scene is on its way back.
func _game_camera() -> Camera3D:
	var camera := _player.get_viewport().get_camera_3d()
	if camera and camera.has_meta(&"fx_home"):
		return camera.get_meta(&"fx_home") if is_instance_valid(camera.get_meta(&"fx_home")) else null
	return camera


func _restore() -> void:
	for row in _light:
		if is_instance_valid(row[0]):
			row[0].set(row[1], row[2])
	_light.clear()
	for row in _rims:
		if is_instance_valid(row[0]):
			row[0].material_overlay = row[1]
	_rims.clear()
	if _dark == self:
		_dark = null
	if _camera and is_instance_valid(_before) and _before.is_inside_tree() and _camera.is_inside_tree() and _camera.current:
		_before.make_current()


## Ends the scene. The camera goes back to the game in time seconds.
func close(time := -1.0) -> void:
	if _layer:
		_layer.queue_free()
		_layer = null
	var from := _camera.global_transform if _camera else Transform3D.IDENTITY
	if time < 0.0:
		time = _fx.get("camera", {}).get("release", 0.4)
	if _camera and _camera.current and time > 0.0 and is_instance_valid(_before) and is_inside_tree() and _player.get_parent():
		# The effect may be removed at once. The way back lives beside it.
		_move_out.call_deferred(_player.get_parent())
		var fov := _camera.fov
		var tween := _player.get_parent().create_tween().set_trans(Tween.TRANS_SINE).set_ease(Tween.EASE_IN_OUT)
		tween.tween_method(func(k: float) -> void:
			if is_instance_valid(_camera) and is_instance_valid(_before):
				_camera.global_transform = from.interpolate_with(_before.global_transform.orthonormalized(), k)
				_camera.fov = lerpf(fov, _before.fov, k), 0.0, 1.0, time)
		tween.tween_callback(queue_free)
		_calm()
	else:
		queue_free()


func _move_out(parent: Node) -> void:
	if not is_inside_tree() or not is_instance_valid(parent) or not parent.is_inside_tree():
		return
	var current := _camera and _camera.current
	_leaving = true
	reparent(parent)
	_leaving = false
	if current:
		_camera.make_current()


func _calm() -> void:
	var camera := _camera
	_camera = null  # Keeps the camera while the light returns.
	_restore()
	_camera = camera


func update(t: float) -> void:
	if _moves:
		_look(t)
	if _fx.has("screen") and _layer:
		_draw_screen(t)


func _look(t: float) -> void:
	var shots: Array = _fx.camera.shots
	var now := -1
	for i in shots.size():
		if t >= shots[i].at[0] and t < shots[i].at[1]:
			now = i
	if now < 0:
		if _shot >= 0 and is_instance_valid(_before):
			_before.make_current()
		_shot = -1
		return
	var s: Dictionary = shots[now]
	if _camera == null:
		_camera = Camera3D.new()
		_camera.top_level = true
		add_child(_camera)
	if now != _shot:
		if _shot < 0:
			_before = _game_camera()
			_camera.set_meta(&"fx_home", _before)
			if _before:
				_camera.near = _before.near
				_camera.far = maxf(_before.far, 500.0)
				_camera.cull_mask = _before.cull_mask
				_camera.environment = _before.environment
				_camera.attributes = _before.attributes
		_held = _player._place(s.on, -1.0, s.at[0])
		_shot = now
		_camera.make_current()
	elif not _camera.current:  # The game took it back.
		_moves = false
		return
	var p: Vector3 = (_player._place(s.on, -1.0, t) if s.follow else _held) + FxPlayer.sample(s.aim, t)
	var jolt: float = s.shake
	for c in _fx.cues:
		if c.at <= t:
			jolt += c.shake * 1.2 * exp(-(t - c.at) * 9.0)
	var yaw := deg_to_rad(FxPlayer.sample(s.yaw, t) + jolt * _wave(t, 1.0))
	var pitch := deg_to_rad(FxPlayer.sample(s.pitch, t) + jolt * _wave(t, 2.0))
	var roll := deg_to_rad(FxPlayer.sample(s.roll, t) + jolt * _wave(t, 3.0) * 0.6)
	var way := Vector3(sin(yaw) * cos(pitch), sin(pitch), cos(yaw) * cos(pitch))
	var turn := FxPlayer._face("camera", way)
	turn = Basis(turn.x * cos(roll) + turn.y * sin(roll), turn.y * cos(roll) - turn.x * sin(roll), turn.z)
	var world := _player.global_transform
	var from: Vector3 = world * p
	var away: float = FxPlayer.sample(s.away, t)
	var eye: Vector3 = world * (p + way * away)
	# A wall in between: the camera comes closer.
	var query := PhysicsRayQueryParameters3D.create(from, eye)
	query.exclude = _player.ignored
	var hit := _player.get_world_3d().direct_space_state.intersect_ray(query) if not Engine.is_editor_hint() else {}
	if hit and hit.collider is StaticBody3D:
		eye = from + (hit.position - from) * 0.92
	_camera.global_transform = Transform3D(world.basis.orthonormalized() * turn, eye)
	_camera.fov = FxPlayer.sample(s.fov, t)


static func _wave(t: float, k: float) -> float:
	return sin(97.0 * t + 1.7 * k) * 0.5 + sin(151.0 * t + 4.1 * k) * 0.3 + sin(61.0 * t + 2.3 * k) * 0.35


static func _tone(c: Array) -> Color:
	return Color(c[0], c[1], c[2])


func _draw_screen(t: float) -> void:
	var size := _player.get_viewport().get_visible_rect().size
	_paper.set_shader_parameter("size", size)
	var off := {"grade": "grade", "impact": "ink", "lines": "rays", "flash": "flash", "bars": "bars"}
	for key in off.values():
		_paper.set_shader_parameter(key, Vector2(0, 0.45) if key == "ink" else Vector4.ZERO)
	var dim := 0.0
	var tint := Color.WHITE
	var shown := {}
	var busy := false
	for i in _fx.screen.size():
		var e: Dictionary = _fx.screen[i]
		if t < e.at[0] or t >= e.at[1]:
			continue
		var power: float = FxPlayer.sample(e.power, t)
		if _player.reduced and e.kind in ["impact", "lines"]:
			continue
		busy = busy or e.kind != "dim" and e.kind != "title"
		match e.kind:
			"dim":
				dim = maxf(dim, power)
				tint = _tone(e.color)
				if e.has("rim"):
					_outline(_tone(e.rim), power)
			"grade":
				_paper.set_shader_parameter("grade", Vector4(power, e.saturation, e.contrast, e.brightness))
				_paper.set_shader_parameter("grade_color", _tone(e.color))
			"impact":
				var look: Array = e.looks[mini(int((t - e.at[0]) / e.every + 0.000001), e.looks.size() - 1)]
				_paper.set_shader_parameter("ink", Vector2(power, e.level))
				_paper.set_shader_parameter("ink_dark", _tone(look[0]))
				_paper.set_shader_parameter("ink_light", _tone(look[1]))
			"lines":
				var camera := _player.get_viewport().get_camera_3d()
				var at := size / 2.0
				if camera:
					var place := _player.global_transform * _player._place(e.on, -1.0, t)
					at = camera.unproject_position(place) if not camera.is_position_behind(place) else at
					at = at.clamp(Vector2.ZERO, size)  # Not far outside, or the lines only cross the screen.
				_paper.set_shader_parameter("rays", Vector4(power, e.inner, e.count, e.seed))
				_paper.set_shader_parameter("ray_frame", floorf((t - e.at[0]) / e.every + 0.000001))
				_paper.set_shader_parameter("ray_color", _tone(e.color))
				_paper.set_shader_parameter("ray_spot", Vector2(at.x - size.x / 2.0, size.y / 2.0 - at.y) / (size.y / 2.0))
			"flash", "bars":
				if _player.reduced and e.kind == "flash":
					power = minf(power, 0.35)
				var c := _tone(e.color)
				_paper.set_shader_parameter(e.kind, Vector4(c.r, c.g, c.b, power))
			"title":
				shown[i] = true
				_title(i, e, power, size)
	(_layer.get_child(0) as CanvasItem).visible = busy
	for i in _titles:
		_titles[i].visible = shown.has(i)
	_darken(dim, tint)


func _title(i: int, e: Dictionary, power: float, size: Vector2) -> void:
	var label: Label = _titles.get(i)
	if label == null:
		label = Label.new()
		label.text = e.text
		label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		label.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
		label.mouse_filter = Control.MOUSE_FILTER_IGNORE
		var font := FontVariation.new()
		font.base_font = ThemeDB.fallback_font
		font.spacing_glyph = int(e.spacing * e.size * size.y)
		label.add_theme_font_override("font", font)
		label.add_theme_color_override("font_color", _tone(e.color))
		_layer.add_child(label)
		_titles[i] = label
	label.add_theme_font_size_override("font_size", int(e.size * size.y * 1.38))
	label.modulate.a = power
	label.size = Vector2(size.x, label.get_combined_minimum_size().y)
	label.position = Vector2((e.pos[0] - 0.5) * size.x, e.pos[1] * size.y - label.size.y / 2.0)


func _darken(power: float, tint: Color) -> void:
	if power <= 0.0 and _light.is_empty():
		return
	if _light.is_empty():
		if is_instance_valid(_dark) and _dark != self:
			return
		_dark = self
		var camera := _player.get_viewport().get_camera_3d()
		var place: Environment = camera.environment if camera and camera.environment else _player.get_world_3d().environment
		if place:
			for key in ["ambient_light_energy", "ambient_light_sky_contribution", "background_energy_multiplier", "background_color", "fog_light_energy", "volumetric_fog_emission_energy"]:
				_light.append([place, key, place.get(key)])
		for node in _player.get_viewport().find_children("*", "DirectionalLight3D", true, false):
			_light.append([node, "light_energy", node.light_energy])
			_light.append([node, "light_color", node.light_color])
	for row in _light:
		var before: Variant = row[2]
		if is_instance_valid(row[0]):
			if before is Color:
				row[0].set(row[1], before.lerp(before * tint, power) * (Color(1, 1, 1) * (1.0 - power) + Color(0, 0, 0, 1) if row[1] == "background_color" else Color.WHITE))
			elif row[1] != "ambient_light_sky_contribution":
				row[0].set(row[1], before * (1.0 - power))


## A thin line of light around the caster, so that the body reads in the dark.
func _outline(color: Color, power: float) -> void:
	if _rims.is_empty():
		if _player.body == null:
			return
		_rim = ShaderMaterial.new()
		var shader := Shader.new()
		shader.code = RIM
		_rim.shader = shader
		for node in _player.body.get_parent().find_children("*", "MeshInstance3D", true, false):
			_rims.append([node, node.material_overlay])
			node.material_overlay = _rim
	var c := color.srgb_to_linear()
	_rim.set_shader_parameter("rim", Vector4(c.r, c.g, c.b, power))
