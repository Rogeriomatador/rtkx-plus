extends Node3D
## __NAME__: a ready ability. Add this node to the character, at the hand, and call cast(target_on_the_floor).
## In multiplayer, call cast only on the server and send the result; damage here runs wherever cast runs.

signal struck(body: Node3D)

@export var cooldown := 5.0
@export var reach := 18.0
@export var radius := 2.4
@export var damage := 25.0
@export var character_height := 1.8
@export var hit_time := __HIT__  ## Seconds after the cast__CUE__.
@export_flags_3d_physics var hit_mask := 1
@export_flags_3d_physics var wall_mask := 1
@export var caster: CollisionObject3D  ## Never hit by its own ability.

var _ready_at := 0.0
var _target := Vector3.ZERO
var _fx: FxPlayer


func _ready() -> void:
	_fx = FxPlayer.create((get_script() as Script).resource_path.get_base_dir())
	_fx.free_when_done = false
	_fx.top_level = true
	_fx.cue.connect(_on_cue)
	add_child(_fx)


func cast(target: Vector3) -> bool:
	var now := Time.get_ticks_msec() / 1000.0
	if now < _ready_at or not target.is_finite() or not is_inside_tree():
		return false
	_ready_at = now + cooldown
	var from := global_position
	_target = from + (target - from).limit_length(reach)
	var ray := PhysicsRayQueryParameters3D.create(from, _target, wall_mask, _ignored())
	var wall := get_world_3d().direct_space_state.intersect_ray(ray)
	if wall:
		_target = wall.position  # A wall in the way takes the hit.
	_fx.play(from, _target, character_height)
	get_tree().create_timer(hit_time, false, true).timeout.connect(_strike.bind(_target))
	return true


func _strike(at: Vector3) -> void:
	var shape := SphereShape3D.new()
	shape.radius = radius
	var query := PhysicsShapeQueryParameters3D.new()
	query.shape = shape
	query.transform = Transform3D(Basis.IDENTITY, at)
	query.collision_mask = hit_mask
	query.exclude = _ignored()
	var seen := {}
	for result in get_world_3d().direct_space_state.intersect_shape(query):
		var body := result.collider as Node3D
		if body == null or seen.has(body):
			continue
		seen[body] = true
		if body.has_method("take_damage"):
			body.call("take_damage", damage)
			struck.emit(body)


func _ignored() -> Array[RID]:
	var list: Array[RID] = []
	if caster:
		list.append(caster.get_rid())
	return list


func _on_cue(_cue_name: String, _shake: float) -> void:
	pass  # Sounds and camera shake: __CUES__.
