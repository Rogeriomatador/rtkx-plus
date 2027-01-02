--!strict
-- Cosmetic aura lifecycle. Client only. Server authorizes equipped cosmetics separately.
local FxPlayer = require(script.Parent.FxPlayer)
local FxAura = {}
local active: {[BasePart]: () -> ()} = {}

function FxAura.attach(effect: any, root: BasePart, options: {height: number?, feetOffset: number?, repeatCycle: boolean?}?): () -> ()
 local previous = active[root]
 if previous then previous() end
 local opts = options or {}
 local alive = true
 local cancel: (() -> ())? = nil
 local humanoid = root.Parent and root.Parent:FindFirstChildOfClass("Humanoid")
 local function position(): Vector3?
  if not alive or not root:IsDescendantOf(workspace) or (humanoid and humanoid.Health <= 0) then return nil end
  return root.Position - Vector3.new(0, opts.feetOffset or 3, 0)
 end
 local function stop()
  alive = false
  if active[root] == stop then active[root] = nil end
  if cancel then cancel(); cancel = nil end
 end
 local function start()
  local p = position()
  if not p then stop(); return end
  cancel = FxPlayer.play(effect, {from=p, to=p, height=opts.height or 5, follow=position, onDone=function(ended)
   if alive and ended and opts.repeatCycle then task.defer(start) else stop() end
  end})
 end
 FxPlayer.preload(effect)
 active[root] = stop
 start()
 return stop
end
return FxAura
