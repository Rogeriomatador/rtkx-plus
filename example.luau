-- Offline benchmark input. A small timeline for previewing transitions.
local Demo = {}

function Demo.update(state, dt)
    local function step(value, target, speed)
        local gap = target - value
        if math.abs(gap) < 0.0001 then
            return target
        end
        return value + gap * (1 - math.exp(-dt * speed))
    end

    if state.paused then
        return state
    end

    state.time += dt
    state.opacity = step(state.opacity, state.target, 6)
    state.scale = step(state.scale, 1, 8)
    return state
end

function Demo.start()
    return {
        time = 0,
        opacity = 0,
        scale = 0.95,
        target = 1,
        paused = false,
    }
end

function Demo.finish(state)
    state.target = 0
    state.paused = false
    return state
end

function Demo.pause(state)
    state.paused = true
end

function Demo.resume(state)
    state.paused = false
end

function Demo.visible(state)
    return state.opacity > 0
end

function Demo.elapsed(state)
    return state.time
end

return Demo
