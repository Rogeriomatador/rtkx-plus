shader_type canvas_item;
// Over the finished picture: color, ink frames, speed lines, flash and bars, always in this order.
uniform sampler2D screen : hint_screen_texture, repeat_disable, filter_nearest;
uniform vec2 size = vec2(1280.0, 720.0);
uniform vec4 grade = vec4(0.0); // power, saturation, contrast, brightness
uniform vec3 grade_color = vec3(1.0);
uniform vec2 ink = vec2(0.0, 0.45); // power, level
uniform vec3 ink_dark = vec3(0.0);
uniform vec3 ink_light = vec3(1.0);
uniform vec4 rays = vec4(0.0, 0.55, 60.0, 1.0); // power, inner, count, seed
uniform float ray_frame = 0.0;
uniform vec3 ray_color = vec3(1.0);
uniform vec2 ray_spot = vec2(0.0);
uniform vec4 flash = vec4(0.0);
uniform vec4 bars = vec4(0.0);

float chance(float i, float seed) {
	return fract(sin(i * 127.1 + ray_frame * 311.7 + seed * 74.7) * 43758.5453);
}

void fragment() {
	vec3 p = texture(screen, SCREEN_UV).rgb;
	vec3 q = p * grade_color;
	float grey = dot(q, vec3(0.299, 0.587, 0.114));
	q = (mix(vec3(grey), q, 1.0 + grade.y) - 0.5) * (1.0 + grade.z) + 0.5 + grade.w;
	p = mix(p, clamp(q, 0.0, 1.0), grade.x);
	float k = smoothstep(ink.y - 0.06, ink.y + 0.06, dot(p, vec3(0.299, 0.587, 0.114)));
	p = mix(p, mix(ink_dark, ink_light, k), ink.x);
	if (rays.x > 0.0) {
		vec2 at = vec2((UV.x - 0.5) * 2.0 * size.x / size.y, (0.5 - UV.y) * 2.0) - ray_spot;
		float r = length(at);
		float a = fract(atan(at.y, at.x) / TAU) * rays.z;
		float i = floor(a);
		float tip = rays.y * (1.0 + 0.6 * chance(i, rays.w + 1.0));
		float wide = (0.012 + 0.03 * chance(i, rays.w + 2.0)) * (r - tip);
		float off = abs(a - i - 0.2 - 0.6 * chance(i, rays.w)) / rays.z * TAU * r;
		p = mix(p, ray_color, clamp((wide - off) * size.y / 2.0 + 0.5, 0.0, 1.0) * step(tip, r) * rays.x);
	}
	p = mix(p, flash.rgb, flash.a);
	p = mix(p, bars.rgb, step(min(UV.y, 1.0 - UV.y), bars.a - 0.0001));
	COLOR = vec4(p, 1.0);
}
