// Sun shadows for the game, in three maps read together: `far` = the whole campus, drawn once; `near` = sharp shadows of leaves, railings and kerbs round you, redrawn when you have walked on;
// `moving` = players, vehicles and balls, redrawn every frame. three.js would treat them as three suns, so its light loop is replaced by one sun that is hidden by any of them.
{
  // Where a point lies in the three maps is worked out for each dot on the screen. three.js works it out for every corner and hands twelve numbers across each triangle, which costs small graphics cards twice as much time.
  const VARY = 'varying vec4 vDirectionalShadowCoord[ NUM_DIR_LIGHT_SHADOWS ];', K = THREE.ShaderChunk; K.shadowmap_pars_vertex = K.shadowmap_pars_vertex.replace(VARY, ''); K.shadowmap_vertex = K.shadowmap_vertex.replace('vDirectionalShadowCoord[ i ] = directionalShadowMatrix[ i ] * shadowWorldPosition;', ''); K.shadowmap_pars_fragment = K.shadowmap_pars_fragment.replace(VARY, 'uniform mat4 directionalShadowMatrix[ NUM_DIR_LIGHT_SHADOWS ]; vec4 vDirectionalShadowCoord[ NUM_DIR_LIGHT_SHADOWS ];');
  const HERE = `vec3 at = cameraPosition - vViewPosition * mat3(viewMatrix);
      #ifdef FLAT_SHADED
        vec3 out1 = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))) * mat3(viewMatrix);
      #else
        vec3 out1 = normalize(vNormal) * mat3(viewMatrix);
      #endif
`, spot = (i) => `(directionalShadowMatrix[${i}] * vec4(at + out1 * directionalLightShadows[${i}].shadowNormalBias, 1.0))`;
  const c = THREE.ShaderChunk.lights_fragment_begin, i = c.indexOf('#if ( NUM_DIR_LIGHTS'), j = c.indexOf('#if ( NUM_RECT_AREA_LIGHTS'), pick = (k) => `getShadow(directionalShadowMap[${k}], directionalLightShadows[${k}].shadowMapSize, 1.0, directionalLightShadows[${k}].shadowBias, directionalLightShadows[${k}].shadowRadius, ${spot(k)})`, close = (k) => `sunSpot(directionalShadowMap[${k}], directionalLightShadows[${k}].shadowRadius / directionalLightShadows[${k}].shadowMapSize, ${spot(k)}.xyz + vec3(0.0, 0.0, directionalLightShadows[${k}].shadowBias))`; // close = fewer samples: these maps are sharp enough
  THREE.ShaderChunk.shadowmap_pars_fragment += `
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 1 && defined( SHADOWMAP_TYPE_PCF )
  float leafSpot(sampler2DShadow m, vec2 r, vec3 c) { if (any(greaterThan(abs(c - 0.5), vec3(0.5)))) return 1.0; float phi = interleavedGradientNoise(gl_FragCoord.xy) * PI2; return 0.5 * (texture(m, vec3(c.xy + vogelDiskSample(0, 2, phi) * r, c.z)) + texture(m, vec3(c.xy + vogelDiskSample(1, 2, phi) * r, c.z))); } // two looks are enough among moving leaves
  float sunSpot(sampler2DShadow m, vec2 r, vec3 c) { float phi = interleavedGradientNoise(gl_FragCoord.xy) * PI2; return (texture(m, vec3(c.xy + vogelDiskSample(0, 3, phi) * r, c.z)) + texture(m, vec3(c.xy + vogelDiskSample(1, 3, phi) * r, c.z)) + texture(m, vec3(c.xy + vogelDiskSample(2, 3, phi) * r, c.z))) / 3.0; }
#endif
`;
  THREE.ShaderChunk.lights_fragment_begin = c.slice(0, i) + `float leafLit = 1.0; // is this leaf in the sun
#define LEAF_LIT
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 1 && defined( RE_Direct )
    { DirectionalLight theSun = directionalLights[0]; getDirectionalLightInfo(theSun, directLight);
      #ifdef LEAF
        #define FACES true
      #else
        #define FACES dot(geometryNormal, directLight.direction) > 0.0
      #endif
      if (directLight.visible && receiveShadow && (FACES)) { float lit; ${HERE}
        #if defined( LEAF ) // layer upon layer of leaves: the big map is enough
          lit = leafLit = ${close(0).replace('sunSpot', 'leafSpot')};
        #elif NUM_DIR_LIGHT_SHADOWS > 2
          vec3 near = ${spot(2)}.xyz + vec3(0.0, 0.0, directionalLightShadows[2].shadowBias); vec2 e = abs(near.xy - 0.5); float edge = smoothstep(0.43, 0.5, max(e.x, e.y));
          lit = 1.0; if (edge < 1.0) lit = sunSpot(directionalShadowMap[2], directionalLightShadows[2].shadowRadius / directionalLightShadows[2].shadowMapSize, near); if (edge > 0.0) lit = mix(lit, ${pick(0)}, edge);
        #else
          lit = ${pick(0)};
        #endif
        #ifndef LEAF
          if (lit > 0.0) { vec3 walk = ${spot(1)}.xyz + vec3(0.0, 0.0, directionalLightShadows[1].shadowBias); vec2 m = abs(walk.xy - 0.5); if (max(m.x, m.y) < 0.5) lit *= sunSpot(directionalShadowMap[1], directionalLightShadows[1].shadowRadius / directionalLightShadows[1].shadowMapSize, walk); }
        #endif
        directLight.color *= lit; }
      RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight ); }
    #else
      #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
      { ${HERE} for (int i = 0; i < NUM_DIR_LIGHT_SHADOWS; i++) vDirectionalShadowCoord[i] = directionalShadowMatrix[i] * vec4(at + out1 * directionalLightShadows[i].shadowNormalBias, 1.0); }
      #endif
    ` + c.slice(i, j) + '\n#endif\n' + c.slice(j);
}
const Shadows = ({ renderer, campus, movers, lite }) => {
  const { scene, sun } = campus, back = sun.position.clone().sub(sun.target.position).normalize(), right = new THREE.Vector3(0, 1, 0).cross(back).normalize(), up = back.clone().cross(right), P = new THREE.Vector3(), still = [], ON = { t: true };
  const make = (size, half, radius) => { const l = new THREE.DirectionalLight('#fff', 0), s = l.shadow; l.castShadow = true; s.mapSize.set(size, size); Object.assign(s.camera, { left: -half, right: half, top: half, bottom: -half, near: 1, far: 190 }); Object.assign(s, { bias: -0.0004, normalBias: 0.025, radius, autoUpdate: false }); l.grid = (half * 2) / size; l.aim = (x, y, z) => { // steps of whole texels, or edges would crawl as you move
    P.set(x, y, -z); const r = Math.round(P.dot(right) / l.grid) * l.grid, u = Math.round(P.dot(up) / l.grid) * l.grid, b = P.dot(back); l.target.position.set(0, 0, 0).addScaledVector(right, r).addScaledVector(up, u).addScaledVector(back, b); l.position.copy(l.target.position).addScaledVector(back, 95); l.updateMatrixWorld(); l.target.updateMatrixWorld(); s.needsUpdate = true; }; scene.add(l, l.target); return l; };
  const moving = make(1024, lite ? 14 : 17, 1.2), near = lite ? null : make(2048, 30, 1.5); let at = null, dirty = true, drawing = false, wait = 0;
  moving.aim(0, 0, 0); near?.aim(0, 0, 0);
  return {
    refresh() { dirty = true; }, // something that stood still has gone or arrived
    start() { // the first picture has just drawn the far map: from now on nothing that stands still is drawn again for it
      sun.shadow.autoUpdate = false; scene.traverse((o) => { if (o.castShadow && !o.isLight && !movers().includes(o)) { still.push(o); o.castShadow = false; } }); for (const p of new Set(campus.parked.map((q) => q.set.a))) still.push(p);
    },
    before(x, y, z, speed) {
      if (!still.length) return; wait--; drawing = !!near && wait < 0 && Math.abs(speed) < 10 && (dirty || !at || Math.hypot(at[0] - x, at[1] - z) > 9);
      if (drawing) { at = [x, z]; dirty = false; wait = 20; campus.sortAll([x, y, z]); for (const o of still) o.castShadow = true; for (const o of movers()) o.castShadow = false; near.aim(x, y, z); } // for this one picture the moving things keep the shadow they had
      else moving.aim(x, y, z);
    },
    after() { if (!drawing) return false; for (const o of still) o.castShadow = false; for (const o of movers()) o.castShadow = true; drawing = false; return true; },
  };
};
