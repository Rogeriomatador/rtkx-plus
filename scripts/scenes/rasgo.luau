-- set: pedra.js
camera.CFrame = CFrame.lookAt(Vector3.new(7, 7, 25), Vector3.new(0, 8, 0))
camera.FieldOfView = 46
run(0.1)
Block.Tear.open(CFrame.new(0, 8.2, 0), { height = 13, color = Color3.fromRGB(170, 90, 255), life = 2.6, seed = 4 })
film(3.3)
