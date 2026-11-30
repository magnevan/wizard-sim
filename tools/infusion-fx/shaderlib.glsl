void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 uv = fragCoord / iResolution.xy;
  float a = gradientNoise(vec3(uv * 4.0, iTime)) + fbm(vec3(uv, iTime), 4) + turbulence(vec3(uv, iTime), 4);
  float b = sdCircle(uv, 0.5) + sdRegularPolygon(uv, 0.3, 6) + sdStar(uv, 0.4, 5, 3.0);
  float c = cubicPulse(0.5, 0.1, uv.x) + expImpulse(uv.y, 4.0) + hash12(uv);
  fragColor = vec4(a, b, c, 1.0);
}
