extends Node3D
## __NAME__: a ready ability. Add this node to the character, at the hand, and call cast(target_on_the_floor).
## In multiplayer, call cast only on the server and send the result; damage here runs wherever cast runs.

signal struck(body: Node3D)

@export var cooldown := __WAIT__
@export var reach := 18.0
@export var radius := 2.4
@export var damage := 25.0
@export var character_height := 1.8
@export var hit_time := __HIT__  ## Seconds after the cast__CUE__.
@export var in_place := __PLACE__  ## On: stands on the floor at the target. Off: leaves the hand and flies there.
@export var lift := __LIFT__  ## Height above the floor where the effect hits, in heights of the character.
@export_flags_3d_physics var hit_mask := 1  ## Best: a layer only for characters.
@export_flags_3d_physics var wall_mask := 1
@export var cutscene := true  ## Camera and screen effects. In multiplayer: only on the computer of the person who casts.
@export var caster: CollisionObject3D  ## Never hit by its own ability.
#[BODY]@export var skeleton: Skeleton3D  ## The skeleton of the character: the whole body plays the ability.
#[BODY]@export var model: Node3D  ## Optional: this node turns to the target. Its skeleton should face the same way.

var _wait := 0.0
var _target := Vector3.ZERO
var _fx: FxPlayer


func _ready() -> void:
	_fx = FxPlayer.create((get_script() as Script).resource_path.get_base_dir())
	_fx.free_when_done = false
	_fx.top_level = true
	_fx.cinema = cutscene
	if caster:
		_fx.ignored = [caster.get_rid()]
	_fx.cue.connect(_on_cue)
	add_child(_fx)
#[BODY]	if skeleton:
#[BODY]		_fx.attach(skeleton)


func _physics_process(delta: float) -> void:
	_wait = maxf(_wait - delta, 0.0)  # Stops with the game when it is paused.


func cast(target: Vector3) -> bool:
	if _wait > 0.0 or not target.is_finite() or not is_inside_tree():
		return false
	_wait = cooldown
	var from := global_position
	var far := from.distance_to(target) > reach
	_target = from + (target - from).limit_length(reach)
	if not (far or in_place):
		_target = _on_floor(_target, 0.3)
	# The hand may be past a thin wall. Then the line starts at the body.
	if caster:
		var body := Vector3(caster.global_position.x, from.y, caster.global_position.z)
		if _ray(body, from, true):
			from = body
	# A wall in the way takes the hit. The line goes a little further, to find the surface that was aimed at.
	var wall := _ray(from, _target + from.direction_to(_target) * 0.1, in_place)
	if wall:
		_target = wall.position + wall.normal * 0.06
	if in_place or far and not wall:
		_target = _on_floor(_target, reach)
	_play(from)
	get_tree().create_timer(hit_time, false, true).timeout.connect(_strike.bind(_target))
	return true


#[BODY]func _play(from: Vector3) -> void:
#[BODY]	if _fx.body == null:
#[BODY]		_fx.play(from - Vector3.UP * character_height * 0.75, _target, character_height)
#[BODY]		return
#[BODY]	if model:
#[BODY]		var ahead: Vector3 = skeleton.global_transform.basis.orthonormalized() * _fx.body._ahead.x
#[BODY]		var way := _target - skeleton.global_position
#[BODY]		if Vector2(way.x, way.z).length() > 0.05:
#[BODY]			var angle := Vector3(ahead.x, 0, ahead.z).signed_angle_to(Vector3(way.x, 0, way.z), Vector3.UP)
#[BODY]			create_tween().tween_property(model, "rotation:y", model.rotation.y + angle, 0.12)
#[BODY]	_fx.play(skeleton.global_position, _target, character_height)
#[EFFECT]func _play(from: Vector3) -> void:
#[EFFECT]	_fx.play(from, _target, character_height)


func _strike(at: Vector3) -> void:
	if not is_inside_tree():
		return
	var shape := SphereShape3D.new()
	shape.radius = radius
	var query := PhysicsShapeQueryParameters3D.new()
	query.shape = shape
	query.transform = Transform3D(Basis.IDENTITY, at)
	query.collision_mask = hit_mask
	query.exclude = _ignored()
	var eye := _raised(at, character_height * 0.3)
	var seen := {}
	for result in get_world_3d().direct_space_state.intersect_shape(query, 256):
		var body := result.collider as Node3D
		if body == null or seen.has(body) or not body.has_method("take_damage"):
			continue
		seen[body] = true
		# Whoever is behind a wall is safe.
		if not _ray(eye, body.global_position + Vector3.UP * character_height * 0.5, true):
			body.call("take_damage", damage)
			struck.emit(body)


## What stops a straight line. through: bodies that take damage do not.
func _ray(from: Vector3, to: Vector3, through: bool) -> Dictionary:
	var ignored := _ignored()
	for i in 20:
		var hit := get_world_3d().direct_space_state.intersect_ray(PhysicsRayQueryParameters3D.create(from, to, wall_mask, ignored))
		if not hit or not (through and hit.collider.has_method("take_damage")):
			return hit
		ignored.append(hit.rid)
	return {}


## The point higher by up to height, below any ceiling.
func _raised(point: Vector3, height: float) -> Vector3:
	var ceiling := _ray(point, point + Vector3.UP * (height + 0.03), true)
	return point + Vector3.UP * (maxf(ceiling.position.y - point.y - 0.03, 0.0) if ceiling else height)


## The point on the floor below, raised by lift. Without a floor, the same point.
func _on_floor(point: Vector3, depth: float) -> Vector3:
	var floor_hit := _ray(_raised(point, 0.3), point + Vector3.DOWN * depth, true)
	return _raised(floor_hit.position + Vector3.UP * 0.015, lift * character_height) if floor_hit else point


func _ignored() -> Array[RID]:
	var list: Array[RID] = []
	if caster:
		list.append(caster.get_rid())
	return list


func _on_cue(_cue_name: String, shake: float) -> void:
	# Sounds and camera shake: __CUES__.
	if shake > 0.0:
		_fx.flash(shake)
