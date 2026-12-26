-- set: pedra.js
camera.CFrame = CFrame.lookAt(Vector3.new(0, 8, 27), Vector3.new(0, 4, 0))
camera.FieldOfView = 50
run(0.1)
Block.Burst.at(Vector3.new(-9, 5, 0), { kind = "magic", size = 7 })
Block.Burst.at(Vector3.new(0, 1.3, 1), { kind = "ground", size = 8, color = Color3.fromRGB(255, 190, 120) })
Block.Burst.at(Vector3.new(9, 5, 0), { kind = "fire", size = 7, color = Color3.fromRGB(255, 130, 40) })
film(1.5)
