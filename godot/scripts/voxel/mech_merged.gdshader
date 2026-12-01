// MechKit's merged parts (MechKit.merge): one mesh per moving joint, every part's look carried in its vertices so the
// whole joint draws in one call. COLOR.rgb is the palette colour as StandardMaterial3D takes it, COLOR.a which gear-sheet grain it carries
// (0 none, 1/3 rusty, 2/3 perforated, 1 pebbled), UV its metallic and roughness, UV2.x its glow.
shader_type spatial;
uniform sampler2D rusty : source_color, filter_linear_mipmap, repeat_enable;
uniform sampler2D perf : source_color, filter_linear_mipmap, repeat_enable;
uniform sampler2D pebbled : source_color, filter_linear_mipmap, repeat_enable;
varying vec3 op;
varying vec3 on;
void vertex() { op = VERTEX; on = NORMAL; }
// triplanar in the mesh's metres, at twice strength as the per-part materials have it (albedo 2x the colour)
float grain(sampler2D t, float s) {
	vec3 w = pow(abs(on), vec3(4.0)); w /= (w.x + w.y + w.z);
	return (texture(t, op.zy / s).r * w.x + texture(t, op.xz / s).r * w.y + texture(t, op.xy / s).r * w.z) * 2.0;
}
void fragment() {
	float k = COLOR.a; float g = 1.0;
	if (k > 0.85) g = grain(pebbled, 0.05);
	else if (k > 0.5) g = grain(perf, 0.045);
	else if (k > 0.15) g = grain(rusty, 0.12);
	ALBEDO = COLOR.rgb * g; METALLIC = UV.x; ROUGHNESS = UV.y; SPECULAR = 0.6;
	EMISSION = COLOR.rgb * UV2.x;
}
