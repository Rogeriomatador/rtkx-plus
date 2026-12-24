class_name FxBody
extends SkeletonModifier3D
## Moves the whole character with an effect made by RTKX Plus. FxPlayer.attach(skeleton) creates it.
## Works with any human skeleton: it finds the bones by their usual names (Godot humanoid, Mixamo, Blender .L/.R).
## The AnimationPlayer of the character goes on below, and comes back when the ability ends.

const FADE_IN := 0.1
const FADE_OUT := 0.3
const LEG := 0.519  ## Length of the legs in the recipe, in heights.
const NAMES := {
	"hips": ["hips", "pelvis", "hip"], "spine": ["spine", "spine01", "abdomen", "spine1"], "chest": ["chest", "torso", "spine2", "spine02", "upperchest", "spine03"],
	"neck": ["neck", "neck01"], "head": ["head"],
	"upper": ["%supperarm", "%sarm", "upperarm%s", "arm%s"], "lower": ["%slowerarm", "%sforearm", "lowerarm%s", "forearm%s"], "hand": ["%shand", "hand%s", "wrist%s"],
	"thigh": ["%supperleg", "%supleg", "upperleg%s", "thigh%s"], "shin": ["%slowerleg", "%sleg", "lowerleg%s", "calf%s", "shin%s"], "foot": ["%sfoot", "foot%s"],
}
## Who carries whom, from the hips out: [part, joint in the recipe, part it hangs from].
const CHAIN := [["hips", "hips", ""], ["chest", "waist", "hips"], ["head", "neck", "chest"],
	["upperR", "shoulderR", "chest"], ["lowerR", "elbowR", "upperR"], ["handR", "wristR", "lowerR"],
	["upperL", "shoulderL", "chest"], ["lowerL", "elbowL", "upperL"], ["handL", "wristL", "lowerL"],
	["thighR", "hipR", "hips"], ["shinR", "kneeR", "thighR"], ["footR", "ankleR", "shinR"],
	["thighL", "hipL", "hips"], ["shinL", "kneeL", "thighL"], ["footL", "ankleL", "shinL"]]
const POINTS := {"hips": "hips", "chest": "chest", "head": "head", "shoulderR": "upperR", "elbowR": "lowerR", "handR": "handR", "kneeR": "shinR", "footR": "footR",
	"shoulderL": "upperL", "elbowL": "lowerL", "handL": "handL", "kneeL": "shinL", "footL": "footL"}

var time := 0.0
var _data := {}
var _bones := {}
var _align := {}  ## Turns the rest pose (arms open) into arms that hang down.
var _rest := {}
var _ahead := Basis.IDENTITY  ## Forward, up and right of the skeleton at rest.
var _heading := Basis.IDENTITY  ## The same for the effect, in the world.
var _unit := 1.0
var _ankle := 0.0


## False when the skeleton has not the bones of a person.
func prepare(body: Dictionary, skeleton: Skeleton3D) -> bool:
	_data = body
	var plain := {}
	for i in skeleton.get_bone_count():
		var key := skeleton.get_bone_name(i).to_lower().replace("mixamorig", "")
		for mark in [":", "_", ".", "-", " "]:
			key = key.replace(mark, "")
		if not plain.has(key):
			plain[key] = i
	for part in NAMES:
		for side in ([["", ""]] if part in ["hips", "spine", "chest", "neck", "head"] else [["R", "right", "r"], ["L", "left", "l"]]):
			for pattern: String in NAMES[part]:
				var wanted := [pattern] if side[0] == "" else [pattern % side[1], pattern % side[2]]
				for key in wanted:
					if plain.has(key) and not _bones.has(part + side[0]):
						_bones[part + side[0]] = plain[key]
	if not _bones.has("chest") and _bones.has("spine"):
		_bones["chest"] = _bones["spine"]
		_bones.erase("spine")
	for part in ["hips", "chest", "head", "upperR", "lowerR", "handR", "upperL", "lowerL", "handL", "thighR", "shinR", "footR", "thighL", "shinL", "footL"]:
		if not _bones.has(part):
			push_warning("FxBody: the skeleton has no bone for %s. The effect plays without the movement of the body." % part)
			return false
	for part in _bones:
		_rest[part] = skeleton.get_bone_global_rest(_bones[part])
		_align[part] = Basis.IDENTITY
	for side in ["R", "L"]:
		for pair in [["upper", "lower"], ["lower", "hand"], ["thigh", "shin"], ["shin", "foot"]]:
			var way: Vector3 = (_rest[pair[1] + side].origin - _rest[pair[0] + side].origin).normalized()
			if way.dot(Vector3.UP) < 0.99:
				_align[pair[0] + side] = Basis(Quaternion(way, Vector3.DOWN))
		_align["hand" + side] = _align["lower" + side]
	var right: Vector3 = _rest.thighR.origin - _rest.thighL.origin
	right = Vector3(right.x, 0, right.z).normalized()
	_ahead = Basis(Vector3.UP.cross(right), Vector3.UP, right)
	_ankle = maxf(_rest.footR.origin.y, 0.0)
	_unit = (_rest.thighR.origin.distance_to(_rest.shinR.origin) + _rest.shinR.origin.distance_to(_rest.footR.origin) + _ankle) / LEG
	return true


## heading: x to the target, y up.
func aim(heading: Basis) -> void:
	_heading = heading.orthonormalized()


func _process_modification() -> void:
	var skeleton := get_skeleton()
	if skeleton == null or _bones.is_empty():
		return
	var to_skeleton := skeleton.global_transform.basis.orthonormalized().inverse() * _heading
	var turns := {}
	for link in CHAIN:
		var own := Basis(turn(_data.joints[link[1]], time)) if _data.joints.has(link[1]) else Basis.IDENTITY
		turns[link[0]] = own if link[2] == "" else turns[link[2]] * own
	if _bones.has("spine"):  # Half of the bend is there.
		turns["spine"] = Basis(turns.hips.get_rotation_quaternion().slerp(turns.chest.get_rotation_quaternion(), 0.5))
	if _bones.has("neck"):
		turns["neck"] = Basis(turns.chest.get_rotation_quaternion().slerp(turns.head.get_rotation_quaternion(), 0.5))
	var hips: int = _bones.hips
	var above := _above(skeleton, hips)
	var move := FxPlayer._vec(FxPlayer.sample(_data.move, time))
	var place: Vector3 = _rest.hips.origin + to_skeleton * Vector3(move.x, 0, move.z) * _unit
	skeleton.set_bone_pose_position(hips, above.affine_inverse() * place)
	for part in ["hips", "spine", "chest", "neck", "head", "upperR", "lowerR", "handR", "upperL", "lowerL", "handL", "thighR", "shinR", "footR", "thighL", "shinL", "footL"]:
		if _bones.has(part):
			var target: Basis = to_skeleton * turns[part] * _ahead.inverse() * _align[part] * _rest[part].basis.orthonormalized()
			skeleton.set_bone_pose_rotation(_bones[part], (_above(skeleton, _bones[part]).basis.orthonormalized().inverse() * target).get_rotation_quaternion())
	# The height at which the lowest foot touches the floor.
	var low := INF
	for part in ["footR", "footL"]:
		var pose := skeleton.get_bone_global_pose(_bones[part])
		var turned: Basis = pose.basis.orthonormalized() * _rest[part].basis.orthonormalized().inverse()
		for x in [0.0, 0.1]:
			low = minf(low, (pose.origin + turned * (_ahead.x * x * _unit + Vector3.DOWN * _ankle)).y)
	var lift: float = FxPlayer.sample(_data.lift, time) if _data.has("lift") else 0.0
	place.y += lift * _unit - low
	skeleton.set_bone_pose_position(hips, above.affine_inverse() * place)


func _above(skeleton: Skeleton3D, bone: int) -> Transform3D:
	var parent := skeleton.get_bone_parent(bone)
	return skeleton.get_bone_global_pose(parent) if parent >= 0 else Transform3D.IDENTITY


## The place of a part of the body in the world.
func point(key: String) -> Vector3:
	var skeleton := get_skeleton()
	var at := skeleton.get_bone_global_pose(_bones[POINTS[key]]).origin
	if key.begins_with("foot"):
		at.y -= _ankle
	elif key.begins_with("hand"):
		at += (at - skeleton.get_bone_global_pose(_bones["lower" + key[4]]).origin) * 0.3
	elif key == "head":
		at.y += 0.06 * _unit
	return skeleton.global_transform * at


static func turn(keys: Array, t: float) -> Quaternion:
	if t <= keys[0][0]:
		return _turn(keys[0])
	var low := 0
	var high := keys.size() - 1
	if t >= keys[high][0]:
		return _turn(keys[high])
	while high - low > 1:
		var middle := (low + high) / 2
		if keys[middle][0] <= t:
			low = middle
		else:
			high = middle
	return _turn(keys[low]).slerp(_turn(keys[high]), (t - keys[low][0]) / (keys[high][0] - keys[low][0]))


static func _turn(key: Array) -> Quaternion:
	return Quaternion(key[1][0], key[1][1], key[1][2], key[1][3]).normalized()
