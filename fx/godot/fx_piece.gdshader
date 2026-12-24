shader_type spatial;
// The look is in the vertex colours. This only adds tint, fade and drawing along the length (UV.x).
render_mode unshaded, /*BLEND*/, cull_disabled, /*DEPTH*/, shadows_disabled, fog_disabled;
instance uniform vec4 fx_tint = vec4(1.0);
instance uniform vec2 fx_wipe = vec2(1.0, 0.0);
uniform vec3 energy = vec3(1.0);
/*FLOW*/
const float SOFT = 0.08;
void fragment() {
	float head = smoothstep(0.0, SOFT, fx_wipe.x * (1.0 + SOFT) - UV.x);
	float back = smoothstep(0.0, SOFT, UV.x - fx_wipe.y * (1.0 + SOFT) + SOFT);
	vec3 c = COLOR.rgb * fx_tint.rgb;
	float shown = 1.0;
	/*RUN*/
	// Only light parts glow, only in the main channel of the glow colour, and only where that channel is already full.
	// Anything else would shift the hue or glow grey.
	ALBEDO = c * mix(vec3(1.0), energy, smoothstep(0.2, 0.7, dot(COLOR.rgb, vec3(0.2126, 0.7152, 0.0722))) * smoothstep(vec3(0.85), vec3(1.0), COLOR.rgb));
	if (OUTPUT_IS_SRGB) { // Compatibility renderer.
		ALBEDO = mix(pow(max(ALBEDO, vec3(0.0)), vec3(1.0 / 2.4)) * 1.055 - 0.055, ALBEDO * 12.92, lessThan(ALBEDO, vec3(0.0031308)));
	}
	float a = COLOR.a * fx_tint.a * head * back * shown;
	/*ALPHA*/
}
