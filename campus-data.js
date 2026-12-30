// ALL campus facts live here. Units are metres: [east, north] of the hospital centre (17.5962159 N, 78.4429485 E).
// Outlines were traced from aerial imagery and OpenStreetMap; colours and floors from public photos.
// `confirm` = something no public source states. Correct the value, then delete the `confirm` line.

// Local frame on a wall A->B: at(u, d) = u metres along the wall, d metres into the building.
function wallFrame(A, B, C) {
  const L = Math.hypot(B[0] - A[0], B[1] - A[1]), ux = (B[0] - A[0]) / L, uy = (B[1] - A[1]) / L;
  const s = Math.sign((C[0] - A[0]) * -uy + (C[1] - A[1]) * ux); // which side is "inside"
  const at = (u, d) => [A[0] + ux * u - uy * s * d, A[1] + uy * u + ux * s * d];
  at.L = L;
  return at;
}

// Outlines: the first edge (point 0 -> point 1) is always the FRONT.
const HOSPITAL = [[26, 43], [3, -36], [-48, -20], [-26, 57]];
const AIMS = [[-8, -134], [-77, -118], [-87, -161], [-17.6, -178]];
const MAIN = [[-179.5, -209], [-263, -184], [-266, -197], [-183.5, -220]];

const aims = wallFrame(AIMS[0], AIMS[1], AIMS[2]), aL = aims.L, aM = aL / 2;
const main = wallFrame(MAIN[0], MAIN[1], MAIN[2]), mL = main.L, mM = mL / 2;
const TEALS = [[-57, -252], [-109, -239], [-111, -251], [-60, -265]], tl = wallFrame(TEALS[0], TEALS[1], TEALS[2]), TM = 27.1; // tl(TM, -d) = d metres in front of its middle bay
const fr = (x, d) => main(mM + x, -d); // in front of the main block: x metres right (west) of the entrance, d metres out
const LIB = [[-126, -223], [-174, -210], [-180, -234.7], [-133, -248]], lb = wallFrame(LIB[0], LIB[1], LIB[2]); // lb(u, d) = d metres into the library block; its stair recess runs from u = 22 to 31.2
const TR = [[-247.3, -62.4], [-233.9, -65.5], [-235.8, -79], [-243.8, -81], [-250.3, -73.5]], tr = wallFrame(TR[0], TR[1], TR[2]); // raised ground by the main gate
const JC = [[-246.5, -115], [-259.7, -161], [-281, -155], [-269, -109]], jc = wallFrame(JC[0], JC[1], JC[2]), jM = jc.L / 2; // jc(u, -d) = d metres in front of the JC Block

// South end of the cricket ground: a red-earth half circle 0.75 m lower than the paving, with black granite steps round it. rim(k) = its edge, k metres further out.
const BOWL = { at: [-151.5, -149], rx: 45, ry: 33, deep: 0.75, north: -112, steps: 3, tread: 0.6 };
const rim = (k, n = 36) => Array.from({ length: n + 1 }, (_, i) => { const a = Math.PI + (Math.PI * i) / n; return [BOWL.at[0] + Math.cos(a) * (BOWL.rx + k), BOWL.at[1] + Math.sin(a) * (BOWL.ry + k)]; }); // from the west end round to the east end

const CAMPUS = {
  origin: { lat: 17.5962159, lon: 78.4429485 },
  bounds: [-330, -300, 275, 260], // walkable world: west, south, east, north

  buildings: [
    { id: 'hospital', poly: HOSPITAL, floors: 4, fh: 3.7, style: 'hospital', roof: 'solarCanopy' },
    {
      id: 'aims', poly: AIMS, floors: 5, fh: 3.6, style: 'aims', base: 0.6,
      gap: { edges: [0], half: 5.5 },
      ground: [[AIMS[0], aims(aM - 5.5, 0), aims(aM - 5.5, 30.5), aims(aM + 5.5, 30.5), aims(aM + 5.5, 0), AIMS[1], AIMS[2], AIMS[3]]],
      hole: [aims(aM - 5.5, 19.5), aims(aM + 5.5, 19.5), aims(aM + 5.5, 30.5), aims(aM - 5.5, 30.5)],
    },
    { id: 'towers', name: 'west wing', poly: [[225.5, -24.6], [206.7, -20], [196, -64.5], [216, -69]], floors: 8, fh: 3.2, style: 'tower' },
    { id: 'towers', name: 'east wing', poly: [[246, -25.5], [227.8, -27], [229.5, -72.8], [250, -72]], floors: 8, fh: 3.2, style: 'tower' },
    { id: 'towers', name: 'link', poly: [[228.2, -30], [223.8, -30], [222, -38], [228.6, -38]], floors: 8, fh: 3.2, style: 'plain' },
    { id: 'stadium', poly: [[-91, -172.6], [-100.3, -202.7], [-36.2, -221.8], [-27.3, -190]], floors: 3, fh: 4.3, style: 'stadium', roof: 'halfSolar' },
    { id: 'stadium', rear: true, poly: [[-104, -214.6], [-39.5, -233.6], [-36.2, -221.8], [-100.3, -202.7]], floors: 4, fh: 3.3, style: 'stadium' }, // rear wing of the same building
    {
      id: 'mlrit', poly: MAIN, floors: 5, fh: 3.5, style: 'mlr', tower: true, roof: 'sheet',
      gap: { edges: [0], half: 5.5 }, // entrance lobby
      ground: [ // closed rooms behind the 3.2 m corridor, and the back wall. The lobby and three rooms beside it are open, see mainblock.js
        [main(0, 3.25), main(mM - 15, 3.25), main(mM - 15, 12.2), MAIN[3]], [main(mM + 24, 3.25), main(mL, 3.25), MAIN[2], main(mM + 24, 12.95)],
        [main(mM - 15, 11.7), main(mM + 24, 11.7), main(mM + 24, 12.95), main(mM - 15, 12.2)],
      ],
    },
    { id: 'ak', poly: [[-259, -165.8], [-270.3, -210], [-292.7, -204.7], [-280, -160.7]], floors: 5, fh: 3.5, style: 'cream', roof: 'gable', yellow: { 1: [0, 4, 9], 2: [0, 2, 8], 3: [0, 3, 10], 4: [2, 7] } }, // yellow = bays with a yellow recess, by floor
    {
      id: 'jc', poly: JC, floors: 5, fh: 3.5, style: 'cream', roof: 'gable', lift: 0.9, yellow: { 1: [4, 8], 2: [2, 10], 3: [2, 9], 4: [1, 11] }, // lift = ground floor stands this far above the garden
      gap: { edges: [0], half: 2.7, floors: 2 }, // two-storey entrance hall behind the open auditorium
      ground: [[JC[0], jc(jM - 2.7, 0), jc(jM - 2.7, 9), jc(jM + 2.7, 9), jc(jM + 2.7, 0), JC[1], JC[2], JC[3]]],
    },
    { id: 'library', poly: LIB, ground: [[LIB[0], lb(22, 0), lb(22, 6.8), lb(31.2, 6.8), lb(31.2, 0), LIB[1], LIB[2], LIB[3]]], gap: { floors: 2, edges: [] }, floors: 4, fh: 3.7, style: 'fins', stairAt: 26.6, roof: 'halfSolar' },
    { id: 'cvraman', poly: [[-126.5, -213], [-132, -213], [-132, -201], [-127, -194.5], [-122, -190.5], [-114, -186.5], [-105, -184], [-109, -194], [-116, -203]], floors: 4, fh: 3.5, style: 'brown' },
    { id: 'mg', poly: [[-272, -214.6], [-279, -246.7], [-302.6, -241], [-292, -211]], floors: 6, fh: 3.1, style: 'mg' },
    { id: 'kc', poly: [[-235, -233], [-270, -224], [-275, -249], [-239.6, -258]], floors: 6, fh: 3.1, style: 'kc' },
    { id: 'mlrhostel', poly: [[-190, -236], [-228, -227], [-234, -258], [-194.6, -266]], floors: 5, fh: 3.2, style: 'hostel' },
    { id: 'girlshostel', poly: [[-141.5, -252], [-187.7, -242], [-192.8, -268.5], [-145.7, -277.7]], floors: 5, fh: 3.2, style: 'hostel', roof: 'solar' },
    { id: 'south5', poly: [[-98, -262], [-133, -252], [-136, -279], [-100, -284.6]], floors: 5, fh: 3.2, style: 'hostel' },
    { id: 'teals', poly: TEALS, floors: 4, fh: 3.3, style: 'teals', roof: 'teals' },
    { id: 'mess', poly: [[-127.1, -246.8], [-121.1, -227.7], [-115.7, -228.3], [-118.8, -249.1]], floors: 1, fh: 4, style: 'plain', roof: 'darkSheet', tint: '#4a80ad' },
    { id: 'mlrit', poly: [[-202.4, -223.9], [-266.4, -207.9], [-264, -197.5], [-200.6, -215.2]], floors: 1, fh: 4.4, style: 'workshop', roof: 'leanTo' }, // rear part of the SR Block, joined to its back wall along the lane
    { id: 'transport', poly: [[17.7, 151], [9.6, 120.7], [-7, 125.5], [1.7, 155]], floors: 1, fh: 6, style: 'shed', roof: 'gable' },
    { poly: [[22, 189], [17, 172], [11, 173.5], [15, 191]], floors: 1, fh: 3.5, style: 'plain' },
    { poly: [[-6, 75], [-10, 64], [-20.5, 67], [-19, 76]], floors: 1, fh: 4, style: 'plain' },
    { poly: [[-240.5, -39], [-243.5, -47], [-251.5, -45], [-249.5, -36]], floors: 1, fh: 3.2, style: 'plain' }, // security room
    { poly: [[-268.6, -163.4], [-267.5, -159.4], [-280.4, -156], [-281, -160.6]], floors: 5, fh: 3.5, style: 'cream' }, // link between the JC and AK blocks: they are one building
    { poly: [[-263, -184.3], [-263.85, -184.8], [-266.9, -196.5], [-265.9, -196.6]], floors: 5, fh: 3.5, style: 'plain' }, // closes the joint between the SR and AK blocks
    { poly: [[-182.5, -224.5], [-179.5, -225.5], [-181, -234.5], [-185, -232.5]], floors: 1, fh: 3.5, style: 'plain' },
    { poly: [[-49, -27.6], [-38, -31.2], [-35.8, -23.9], [-47, -20.4]], floors: 8, fh: 3.4, style: 'scaffold' }, // tower under construction beside the hospital, April 2026
  ],

  // Neighbouring houses: plain blocks for context only. [east, north, width, depth, floors]
  houses: [[48, -51, 9, 9, 2], [47, -63, 9, 8, 2], [76, -62, 9, 9, 2], [73, -73, 11, 9, 2], [70, -83, 10, 7, 1], [66, -93, 12, 7, 1], [72, -114, 7, 11, 1],
    [31, -125, 8, 8, 2], [16, -150, 7, 9, 2], [42, -160, 10, 8, 1], [27, -205, 9, 7, 1], [4, -245, 9, 10, 1], [250, 108, 5, 22, 1],
    [-276, 16, 25, 32, 2], [-300, 95, 9, 9, 1], [-285, 90, 7, 12, 1], [-262, 97, 9, 9, 1], [-309, -58, 12, 14, 1], [198, -186, 14, 14, 2], [106, -248, 10, 14, 2]],

  // Flat ground patches, painted in this order.
  ground: [
    { kind: 'dry', poly: [[-240, 220], [-15, 175], [-45, 75], [-62, 5], [-75, -15], [-105, -12], [-238, 34]] },
    { kind: 'field', poly: [[-340, -250], [-275, -252], [-100, -290], [-60, -270], [-60, -330], [-340, -330]] },
    { kind: 'field', poly: [[70, -110], [200, -140], [190, -200], [60, -180]] },
    { kind: 'soil', poly: [[8, 208], [130, 181], [102, 128], [80, 95], [72, 78], [55, 80], [0, 97], [-14, 100], [0, 165]] },
    { kind: 'soil', poly: [[76, 68], [140, 135], [160, 212], [243, 208], [248, 0], [215, 2], [66, 36]] },
    { kind: 'soil', poly: [[59, 24], [190, -1], [205, -14], [194, -50], [175, -48], [50, -27]] },
    { kind: 'lawn', poly: [[-18, 62], [26, 50], [56, 38], [60, 70], [52, 81], [0, 94], [-22, 92]] },
    { kind: 'lawn', poly: [[34, 19], [45, 21], [48.5, 14], [44, -5], [37.5, -20], [33, -20], [28.5, -10], [28.5, 5]] },
    { kind: 'lawn', poly: [[4, -38], [15, -5], [20, -20], [30, -31], [35, -42], [28, -60], [4, -51]] },
    { kind: 'paver', poly: [[29, 31], [23, -31], [6, -28], [23, 33]] },
    { kind: 'concrete', poly: [[-62, -57], [-25, -60], [13, -73], [3, -124], [-77, -106]] }, // AIMS car park
    { kind: 'concrete', poly: [[-238, 6], [-190, -8], [-197, -34], [-199.5, -62.5], [-219, -62.5], [-226, -65], [-233, -61], [-244, -57], [-242, -52]], sunk: true }, // MLRIT parking, at the level of the drive
    { kind: 'concrete', poly: [[205, 0], [250, -3], [250, -24], [205, -19]] },
    { kind: 'zig', poly: [[-268, -203], [-183, -226], [-178, -238], [-133, -251], [-134, -254], [-192, -240], [-230, -233], [-272, -224], [-272, -213], [-291, -210], [-291, -205.5], [-270, -210.4]] },
    { kind: 'zig', poly: [[-270, -223], [-272, -214], [-280, -247], [-303, -241.6], [-306, -242.6], [-275.5, -250.2], [-234, -260.8], [-232, -258], [-239.6, -258], [-275, -249]] }, // lane between the KC and MG blocks, and the strip behind them
    { kind: 'uni', poly: [[-240, -166], [-228, -158], [-219, -138], [-201, -140], ...rim(1.8), [-100, -160], [-94, -164], [-105, -206], [-108, -229], [-128, -220], [-180, -207], [-262, -183], [-262, -168]] },
    { kind: 'lawn', poly: [[-126, -223], [-125.6, -221.5], [-145.9, -216], [-146.3, -217.5]] }, // grass strips between the MT Block and the road kerb
    { kind: 'lawn', poly: [[-156.4, -214.8], [-156, -213.2], [-173.6, -208.5], [-174, -210]] },
    { kind: 'uni', poly: [[-135, -219], [-108, -226], [-114, -250], [-131, -252]] }, // yard at the east end of the MT Block
    { kind: 'turf', poly: [[-180, -31], [-135, -30], [-104, -45], [-96, -75], [-98.7, BOWL.north], [-198.3, BOWL.north], [-198.3, -90], [-195, -50]] },
    { kind: 'turf', dip: true, poly: [[-198.3, BOWL.north], [-98.7, BOWL.north], [-104.7, -149], [-198.3, -149]] }, // dip = drawn by the sunken part of scene.js, listed here for the map
    { kind: 'clay', dip: true, poly: rim(0) },
    { kind: 'redearth', poly: [[-218.5, -117], [-210, -118.5], [-207.5, -127], [-211, -128.5], [-216.5, -125]] }, // kabaddi ground
    { kind: 'uni', poly: [[-221.5, -65], [-218.5, -62.6], [-200, -62.6], [-200, -73], [-219.5, -73.5]] }, // tree island between the parking and the basketball court
    { kind: 'lawn', poly: [[-257.5, -75.5], [-246, -80], [-227.8, -79], [-225.6, -88], [-225.4, -111], [-262, -106], [-262, -97]] }, // one lawn on both sides of the walk, with "I love MLRIT" on its own grass island. Traced from satellite.
    { kind: 'weave', poly: [[-232.6, -78.6], [-234.3, -83.6], [-235.4, -88], [-236.7, -91.5], [-237.1, -97.8], [-238.7, -100.5], [-239.4, -105.7], [-239.3, -110.5], [-235, -111], [-234.3, -108], [-235, -105], [-234.3, -102], [-233.6, -99], [-233.3, -94], [-234, -89], [-232.4, -85.4], [-230.9, -78.6]] },
    { kind: 'weave', poly: [[-244.3, -88.2], [-235, -89.3], [-236, -90.9], [-244.4, -89.8]] }, // strips leading to the granite blocks
    { kind: 'weave', poly: [[-249.6, -95.4], [-236.6, -98.2], [-238, -100.6], [-250.2, -98.4]] },
    { kind: 'weave', poly: [[-234.4, -99.2], [-225.4, -100.4], [-225.4, -102.4], [-234.4, -101.9]] },
    { kind: 'lawn', poly: [fr(-10.2, 1), fr(-10.2, 9.1), fr(-27, 7), fr(-40.5, 5), fr(-40.5, 1)] }, // front gardens, from the wall right up to the kerb
    { kind: 'lawn', poly: [fr(10.2, 1), fr(10.5, 8), fr(13.8, 15.6), [-234, -175.2], [-245, -172.3], [-256, -173.8], fr(40.5, 1)] },
    { kind: 'lawn', poly: [jc(jM - 23, -3), jc(jM - 11.2, -3), jc(jM - 17, -12), jc(jM - 18.5, -20), jc(jM - 25, -18)] },
    { kind: 'lawn', poly: [jc(jM + 11.2, -3), jc(jM + 21, -3), jc(jM + 19, -19), jc(jM + 17, -12)] },
    { kind: 'lawn', poly: [[-254, -161], [-236, -160], [-234, -168], [-254, -171]] },
    { kind: 'lawn', poly: [jc(jM - 19, -11), jc(jM - 18, -24.5), jc(jM, -28.8), jc(jM + 17, -29), jc(jM + 18, -11)] },
    { kind: 'slab', poly: [jc(jM - 17, -15.5), jc(jM - 16, -17.8), jc(jM - 14.2, -20.2), jc(jM - 10.5, -22.6), jc(jM - 4, -24.4), jc(jM + 4, -25), jc(jM + 10, -24.6), jc(jM + 15, -21.8), jc(jM + 16.2, -17)] }, // stage floor of the open auditorium, level with the lawn. The strip between it and the seats is almost a metre lower: see AU in scene.js
    { kind: 'asphalt', poly: [[-225, -150], [-217.5, -150], [-213.5, -161.5], fr(-8.5, 28.5), fr(-12.6, 20), fr(-12.8, 14), fr(-10.2, 9.2), fr(-10.2, 0.2), fr(10.2, 0.2), fr(10.5, 8), fr(13.8, 15.6), [-231.5, -173.4], [-229.5, -165]] }, // forecourt round the fountain
    { kind: 'footpath', poly: [[-225, -64], [-223.2, -63.5], [-216.9, -87.5], [-216.9, -112], [-218.6, -112], [-218.6, -88]] }, // red walk east of the drive
    { kind: 'uni', poly: [tl(-1, -3.6), tl(tl.L + 1.6, -3.6), tl(tl.L + 1.6, -10.6), tl(-1, -10.6)] }, // TEALS lane, wall to kerb
    { kind: 'uni', poly: [tl(23, 0), tl(31.2, 0), tl(31.2, -3.6), tl(23, -3.6)] },
    { kind: 'redearth', poly: [tl(0, 0), tl(23, 0), tl(23, -3.6), tl(0, -3.6)] }, // planted strip along the TEALS Block, open at its porch
    { kind: 'redearth', poly: [tl(31.2, 0), tl(tl.L, 0), tl(tl.L, -3.6), tl(31.2, -3.6)] },
    { kind: 'uni', poly: [[-131, -250], [-114, -248.5], [-111, -251], [-60, -265], [-60.5, -267.4], [-93, -258.7], [-97, -262], [-133, -252]] }, // paved lane behind it
    { kind: 'concrete', poly: [main(-5.6, -0.8), main(0, -0.8), main(0.6, 14), main(-6.3, 14)] }, // covered passage between the main block and the library
    { kind: 'stamp', poly: [fr(-5.1, 0), fr(5.1, 0), fr(5.1, 13.6), fr(-5.1, 13.6)] }, // brown paving under the porch, up to the fountain garden
    { kind: 'stamp', poly: [fr(-10.2, 0), fr(-5.1, 0), fr(-5.1, 1.7), fr(-10.2, 1.7)] },
    { kind: 'stamp', poly: [fr(5.1, 0), fr(10.2, 0), fr(10.2, 1.7), fr(5.1, 1.7)] },
  ],
  // The college's own 360 photos (mlrit.ac.in > Discover MLR), shown through Google's embed. [title, group, Google embed code, place id]
  panos: [
    ["Main Block", "Campus", "!4v1665325084925!6m8!1m7!1sCAoSLEFGMVFpcE9EWFlEMTNqYXYyZ1lvR1RGdUhJaFhuQUp1SmJ0dk9SUW9HcGtt!2m2!1d17.594524910812!2d78.44135726940141!3f111.84743!4f-4.22578!5f0.4000000000000002", "mlrit"],
    ["Director & Principal Chamber", "Campus", "!4v1665366665437!6m8!1m7!1sCAoSLEFGMVFpcE5ZbC1xQXl5amJaUUFCN3VkQmtXbTh2aEgtMGJPTUZGU1prNUN3!2m2!1d17.59447927926697!2d78.44139867841977!3f109.839645!4f-5.861469999999997!5f0.4000000000000002", "lobby"],
    ["Administrative Office", "Campus", "!4v1665366412037!6m8!1m7!1sCAoSLEFGMVFpcE5rRjYyTTdjNlNmZjdmV0tCaExhR0J6dWN2V0VUUm5QdjV6RnBC!2m2!1d17.59455368866001!2d78.44143184020649!3f111.44516!4f3.3629459999999938!5f0.4000000000000002", "lobby"],
    ["Conference Room", "Campus", "!4v1665366551100!6m8!1m7!1sCAoSLEFGMVFpcE0wak1uRkxrN1Y5eFpMY1Q4enNwNjhISS1BTUhHMUJVclpndW9h!2m2!1d17.59445822601202!2d78.44145436883561!3f18.644022!4f-11.184359999999998!5f0.4000000000000002", "lobby"],
    ["Center of Innovation & Entrepreneurship Cell", "Campus", "!4v1665367855272!6m8!1m7!1sCAoSLEFGMVFpcE5KcDAxakQweG1uQkhKQ2J0LWVOM2hqVzByd1J3VkxRMW53dzc0!2m2!1d17.59441819442004!2d78.44118758732753!3f3.293519!4f-3.2401200000000046!5f0.4000000000000002", "library"],
    ["Career Development Center", "Campus", "!4v1665368386194!6m8!1m7!1sCAoSLEFGMVFpcFA3NVlweXpDRURTNFI4MzBkVzFuM184WWw0YURtNC1BT3ZocU5m!2m2!1d17.59444638958327!2d78.44118133221974!3f248.3611!4f-4.018529999999998!5f0.4000000000000002", ""],
    ["Campus Recruitment & Training Block", "Campus", "!4v1665368191990!6m8!1m7!1sCAoSLEFGMVFpcE85YmRVZngyQTlaSG1HOUxXeXA0RWg4TmF5SzkyQ0tENi1EaV9f!2m2!1d17.59441861650087!2d78.44118396537621!3f106.78493!4f-2.267089999999996!5f0.4000000000000002", ""],
    ["Aeronautical Department", "Departments", "!4v1665367605463!6m8!1m7!1sCAoSLEFGMVFpcE81bHR4MnlweUQ5Z1VDTHc5SVBxbWZIcTdVejhwQlFiRTJ1UUdu!2m2!1d17.5944451!2d78.4411892!3f11.62699!4f3.9700399999999973!5f0.4000000000000002", ""],
    ["CSE Department", "Departments", "!4v1665366939436!6m8!1m7!1sCAoSLEFGMVFpcFBhdGpTdi1CY0p2V3RkNWVwZmFxemxoNDJHR3ZOYnlsYk44eW1W!2m2!1d17.5944451!2d78.4411892!3f134.10452!4f-3.668526!5f0.4000000000000002", ""],
    ["CSE – AI & ML Department", "Departments", "!4v1665367032395!6m8!1m7!1sCAoSLEFGMVFpcE5CdWc0Ujd3STdrSnZ4YllUYVVSUkozYURucTQ4VWhDcXJQOEJi!2m2!1d17.5944451!2d78.4411892!3f49.30874!4f-2.094695999999999!5f0.4000000000000002", ""],
    ["CSE – Cyber Security Department", "Departments", "!4v1665367101075!6m8!1m7!1sCAoSLEFGMVFpcE5XOV85amtYMXdoSnFyS0YzSTJ0S0xLZkw5OEh6SGI0bWtjQkpO!2m2!1d17.5944451!2d78.4411892!3f189.89525!4f-5.388756000000001!5f0.4000000000000002", ""],
    ["CSE – Data Science Department", "Departments", "!4v1665367208764!6m8!1m7!1sCAoSLEFGMVFpcFBRVFdfRXJJZ3JoX0V6Y1gzek5keEM4M1VYcFRKR3kzSGYtcFNk!2m2!1d17.5944451!2d78.4411892!3f197.88542!4f-3.157730000000001!5f0.4000000000000002", ""],
    ["CSIT Department", "Departments", "!4v1665367272243!6m8!1m7!1sCAoSLEFGMVFpcE4wWlRuY181SDJlR1pzRDFfS2hNNHBJS0lZTUtLZFBuTDFPeWlr!2m2!1d17.5944451!2d78.4411892!3f171.25098!4f-6.232919999999993!5f0.4000000000000002", ""],
    ["ECE Department", "Departments", "!4v1665367473941!6m8!1m7!1sCAoSLEFGMVFpcE9icjNFcFJBZzNtYU1fWXd0Vm5wNUJ1LUVWOG216OHB6bVVVQ21v!2m2!1d17.5944451!2d78.4411892!3f3.886003!4f-0.32079000000000235!5f0.4000000000000002", ""],
    ["EEE Department", "Departments", "!4v1665367326749!6m8!1m7!1sCAoSLEFGMVFpcE0xSWFCaWJmazh3a19rQUZZQ3phOXUwbm8xZk52SzlHY0FIdXJ6!2m2!1d17.5944451!2d78.4411892!3f172.72867!4f-4.218010000000007!5f0.4000000000000002", ""],
    ["IT Department", "Departments", "!4v1665367543299!6m8!1m7!1sCAoSLEFGMVFpcE9XQll2SWs2Y0pnb2J6bU5FRkUzcmt2M2VkNWZEMENGVzZITTdY!2m2!1d17.5944451!2d78.4411892!3f346.5866!4f-2.6824299999999965!5f0.4000000000000002", ""],
    ["Mechanical Department", "Departments", "!4v1665367711254!6m8!1m7!1sCAoSLEFGMVFpcE1jWGs4MmJFZTE4OXBvaDIxanFXdEt4TEVJcWx4X0NtXzRWOVM0!2m2!1d17.59447726172302!2d78.44117046676043!3f258.45465!4f-1.098595000000003!5f0.4000000000000002", ""],
    ["MBA Department", "Departments", "!4v1665325318725!6m8!1m7!1sCAoSLEFGMVFpcE03QjQwcVRmZzRFZ2FFV2ttbjk0MWlEQXZQWW42bU1mSzJzZG8w!2m2!1d17.5944451!2d78.4411892!3f177.42152!4f-6.594350000000006!5f0.4000000000000002", ""],
    ["Indoor Stadium", "Sports and events", "!4v1665368704159!6m8!1m7!1sCAoSLEFGMVFpcE4tcWlBQm5kYUtmajluQ2s5ZmN2RU1SVzhUdmJEZzFIQ0ZoSWtT!2m2!1d17.5944451!2d78.4411892!3f353.76337!4f-11.924639999999997!5f0.4000000000000002", "stadium"],
    ["Sports Achievements", "Sports and events", "!4v1665366154604!6m8!1m7!1sCAoSLEFGMVFpcFBDeEdYQ0Q3TlVhcDhqek5tR2FvR0F4emVtalBSVVFsaTV3djVZ!2m2!1d17.59442056652378!2d78.44124797262555!3f349.69992!4f-4.659180000000006!5f0.4000000000000002", "stadium"],
    ["Snooker Room", "Sports and events", "!4v1665368604126!6m8!1m7!1sCAoSLEFGMVFpcFAxWS1Hc2lnS0dheWpkNU5aRUFwamNCXzBFM3lCaDhHdk1zTE5R!2m2!1d17.59450071239213!2d78.44121419828382!3f84.189575!4f-0.1525400000000019!5f0.4000000000000002", "stadium"],
    ["Table Tennis Court", "Sports and events", "!4v1665368651981!6m8!1m7!1sCAoSLEFGMVFpcFBQQmRCNmdJVDFzYXR5M1dJNV9MN0RNQk42TDluSmJXYnFXODlJ!2m2!1d17.59447381406491!2d78.4412159390255!3f87.04698!4f5.016914!5f0.4000000000000002", "stadium"],
    ["Gym", "Sports and events", "!4v1665368748573!6m8!1m7!1sCAoSLEFGMVFpcE9FRXgxb3hza0pscUx5U2c0LXoyTXM0OGpnMDVQeEc3cjVUR1VH!2m2!1d17.5944451!2d78.4411892!3f2.224606!4f1.8428650000000033!5f0.4000000000000002", "stadium"],
    ["Basketball Court", "Sports and events", "!4v1665366798811!6m8!1m7!1sCAoSLEFGMVFpcE9wWFFoejBYZldoaG1IN0NaRTRaQjh5UUpsTlFreHR1RTVaQWxx!2m2!1d17.59453518844612!2d78.44124212122102!3f55.40589!4f3.794390000000007!5f0.4000000000000002", "bball1"],
    ["Campus Playground", "Sports and events", "!4v1665366333117!6m8!1m7!1sCAoSLEFGMVFpcE5XQjRpNTJxTFRsbURaVUNhbWx3U3QtM0Q2UGVqSlBsdlFOUWhm!2m2!1d17.59452592580098!2d78.44119078863959!3f41.835537!4f-8.740584999999996!5f0.4000000000000002", "cricket"],
    ["Library", "Facilities", "!4v1665369164607!6m8!1m7!1sCAoSLEFGMVFpcE9WQTB1NTNvUXplYUgxWTRyVXhuc1E2Q0tBbnZxVUZydVZSUEdM!2m2!1d17.59441825849064!2d78.44118667203438!3f5.78328!4f-2.4746399999999937!5f0.4000000000000002", "library"],
    ["Digital Classroom", "Facilities", "!4v1665367764229!6m8!1m7!1sCAoSLEFGMVFpcE5zUFh0dXZzanh4TWE1aVJEU2VGWlVBM3lYNzFJWEdjSFF0WkFo!2m2!1d17.59444616742859!2d78.44116095016129!3f3.484458!4f-6.689514000000003!5f0.4000000000000002", ""],
    ["Humanities & Sciences", "Facilities", "!4v1665366862596!6m8!1m7!1sCAoSLEFGMVFpcE9IaWRnSUlqWlRMbnlKSThZVGppVW5nRmZrX2hROHIxYlhLVUJY!2m2!1d17.5944451!2d78.4411892!3f164.45975!4f-1.507639999999995!5f0.4000000000000002", ""],
    ["Cafeteria", "Facilities", "!4v1665368558573!6m8!1m7!1sCAoSLEFGMVFpcE9yUnFHMHh0dWdQc2xhdmpqTkdBYWxaV0JKaXQ4dGhTZERraE5s!2m2!1d17.5944451!2d78.4411892!3f348.42618!4f-13.022605999999996!5f0.4000000000000002", "canteen"],
    ["Hostel Room", "Facilities", "!4v1665368841360!6m8!1m7!1sCAoSLEFGMVFpcE1tbVU1ZHFNTUVBVk9KQzZtMDlZR2xLOWRkVzFwZHAwMTY3QW9O!2m2!1d17.59441828519632!2d78.4411920226996!3f80.0125!4f-3.126279999999994!5f0.4000000000000002", ""],
    ["Hostel Mess", "Facilities", "!4v1665368927212!6m8!1m7!1sCAoSLEFGMVFpcFBXZzFMN0NNSExWcE9hdnZvbXRwdU5xcDluMm9sVzRTdDd6T2Ns!2m2!1d17.5944451!2d78.4411892!3f200.29245!4f-11.485275000000001!5f0.4000000000000002", ""],
    ["Hospital", "Facilities", "!4v1665368803769!6m8!1m7!1sCAoSLEFGMVFpcFBmdEpLQlllQlpUcVdOVzRqNVVqOG9XMkpBWTNvamZUYXB6Qlc3!2m2!1d17.5944451!2d78.4411892!3f183.81375!4f-12.889229999999998!5f0.4000000000000002", "hospital"],
    ["MLRIT Entrance", "Facilities", "!4v1665366014502!6m8!1m7!1sCAoSLEFGMVFpcE9Mbk9pRVotOVltUTFtaVVTenhkdHZoT3kyajlLMUNOZzVSQ1dk!2m2!1d17.59441815123146!2d78.44118899769138!3f352.0214!4f-8.169470000000004!5f0.4000000000000002", "gate"],
    ["Research & Development Cell", "Student spaces", "!4v1665325558258!6m8!1m7!1sCAoSLEFGMVFpcE5yc1ZtZGlYQWRySlo1X1RBaFBUYlNCanB1REJzam1CM19hQmMz!2m2!1d17.59452890366131!2d78.4414207389584!3f140.59183!4f-3.0932540000000017!5f0.4000000000000002", "lobby"],
    ["Student Clubs", "Student spaces", "!4v1665368330879!6m8!1m7!1sCAoSLEFGMVFpcE43YVp5YXk5dUJOQXEtc3lycW1LTm1DclMzQXQySjd6bWtEeXIz!2m2!1d17.5944451!2d78.4411892!3f131.60223!4f-10.796530000000004!5f0.4000000000000002", ""],
    ["Auditorium", "Student spaces", "!4v1665368034202!6m8!1m7!1sCAoSLEFGMVFpcE1sUjZLeV9xaDlsMng2ODRBS1NuTHBKWVJuV2FDQkpwdmFNMl9Q!2m2!1d17.5944184620495!2d78.44119348620396!3f347.23996!4f-3.7720900000000057!5f0.4000000000000002", "library"],
    ["Seminar Hall", "Student spaces", "!4v1665368498257!6m8!1m7!1sCAoSLEFGMVFpcE1UR1d4YXZoS2tIQUFnczkycjV1ZW5GLW8weFB3RnNCLXc0dUlv!2m2!1d17.59438142569758!2d78.44115228935172!3f310.8817!4f-1.7646900000000016!5f0.4000000000000002", ""],
  ],
  // Street furniture seen in the college's 360 photos.
  // Polished black granite: L benches, square rings round a tree, blue-tiled lily pools. [kind, east, north, degrees]
  seats: [['L', -158, -197.4, -15], ['L', -164.6, -195.4, 165], ['ring', -174, -192.4, -15], ['ring', -188.5, -186.6, -18], ['L', -146, -200.8, -15], ['L', -139.6, -198.6, 165], ['ring', -152, -187.4, -12],
    ['pool', -207.4, -149.6, 20], ['L', -206.4, -158.6, -10], ['pair', -200.5, -164.2, 24], ['pair', -197.6, -172.4, 20], ['L', -209.4, -141, 170], ['ring', -213.5, -67.6, -12], ['ring', -205.5, -67.8, -12], ['block', -107, -171.5, 72], ['block', -103.6, -178.5, 72], ['block', -248.2, -104, -9], ['slab', -238.9, -83.4, -9], ['slab', -245.9, -88.6, -9], ['slab', -251.3, -96.7, -12],
    ['L', -243.2, -218, 166], ['L', -249.5, -218.7, 346], ['L', -254.8, -215.1, 166], ['L', -261.2, -215.8, 346]], // KC Block court. A fifth number would be the height of the ground there
  cart: [-169.6, -197.6, -15], // steel snack cart by the library road
  stall: [10.6, -53.6, -20], // tea stall on Hospital Lane
  boards: [[-226.6, -141, 60, 'Welcome to MLRIT', '#1f6fb5', '#2f5fa8'], [-226.4, -108, 40, '15 CENTRES OF EXCELLENCE', '#26262a'], [-217.6, -99, 0, 'UG / PG ADMISSIONS', '#e0662f']], // [east, north, heading, text, colour, posts]
  bins: [[-227, -138.5], [-227, -111]],
  direction: { at: [-222.6, -65.1, 268], blades: [ // blue board at the start of the drive: [block, second line, third line, arrow]
    ['MAHATMA GANDHI BLOCK', 'DEPT. OF HUMANITIES & SCIENCES', 'BOYS HOSTEL', '←'], ['SAROJINI DEVI BLOCK', 'GIRLS HOSTEL', '', '→'], ['SRINIVASA RAMANUJAN BLOCK', 'ADMINISTRATIVE OFFICE', 'DEPT. OF COMPUTER SCIENCE & ENGINEERING, EXAM BRANCH', '→'],
    ['ABDUL KALAM BLOCK', 'DEPT. OF AERONAUTICAL ENGINEERING', 'DEPT. OF MECHANICAL ENGINEERING', '→'], ['JAGADISH CHANDRA BOSE BLOCK', 'DEPT. OF ELECTRONICS & COMMUNICATION', 'ENGINEERING', '→'], ['MOTHER TERESA BLOCK', 'AUDITORIUM, LIBRARY INFORMATION CENTER', 'HOSTEL MESS', '→'],
    ['SIR C.V. RAMAN BLOCK', 'CANTEEN, TRAINING & PLACEMENT CENTRE', '', '→'], ['VIKRAM SARABHAI BLOCK', 'SPORTS & INDOOR STADIUM', '', '→']] },
  merit: [-222.5, -69, 268], // big placements board beside it
  panels: [ // name boards on posts: at [east, north, heading], size [wide, high], y = middle, first line is the largest
    { at: [-231.4, -168.2, 186], size: [1.5, 1], y: 1.9, bg: '#1f3f7d', fg: '#f4f4f1', lines: ['ABDUL KALAM BLOCK', 'DEPT. OF AERONAUTICAL ENGG.', 'DEPT. OF MECHANICAL ENGG.'] },
    { at: [-144.6, -216.9, 164], size: [1.5, 1.2], y: 1.75, bg: '#1c4c93', fg: '#f4f4f1', lines: ['MOTHER TERESA', 'BLOCK', 'AUDITORIUM', 'LIBRARY INFORMATION CENTER', 'HOSTEL MESS'] },
    { at: [-238.4, -164.6, 152], size: [1.9, 3], y: 2.5, bg: '#f3f3f0', fg: '#2a2d33', lines: ['MLR INSTITUTE OF TECHNOLOGY', 'OFFICE OF CHAIRMAN, SECRETARY & PRINCIPAL', 'RESEARCH AND DEVELOPMENT', 'ADMINISTRATIVE OFFICE', 'COMPUTER CENTRE', 'IT SEMINAR HALL', 'LIBRARY & INFORMATION CENTRE', 'HOD - ECE', 'ECE LABS', 'HOD - AERONAUTICAL', 'HOD - IT', 'IT LABS', 'HOD - EEE', 'HOD - MECHANICAL', 'MECHANICAL LABS', 'EXAMINATION BRANCH', 'CSE DEPARTMENT', 'MBA DEPARTMENT'] },
  ],
  terrace: { // bare red earth behind a low granite wall between the main gate and the walk, from youtu.be/kIQ7lQBwMzY at 0:45-0:52 and 5:57: five wide granite steps in the corner by the walk, beside a tall granite bed
    poly: TR, h: 0.62, steps: { edge: 1, at: 4.5, wide: 3.2, count: 5, tread: 0.36 },
    tier: { poly: [tr(tr.L - 8.8, 0), tr(tr.L, 0), tr(tr.L, 2.7), tr(tr.L - 8.8, 2.7)], h: 1.2 },
    boxes: [ // [outline, height, kind of soil]
      [[[-247.6, -73.6], [-243.8, -74.4], [-244.5, -77.8], [-248.3, -77]], 1.5, 'soil'], // big square bed with the clump of palms
      [[[-246.9, -78.6], [-243.2, -79.2], [-243.7, -82.4], [-247.4, -81.8]], 0.74, 'soil'], // low box round the spreading tree
      [[[-233.35, -68.3], [-232.95, -68.4], [-232.35, -65.3], [-232.75, -65.2]], 0.45, 'slab'], // low wall between the walk and the bed
    ],
    bank: { poly: [[-257.6, -77], [-262, -96.5], [-268.4, -97], [-263.5, -77.6]], h: 0.36 } }, // grass bank with a granite edge along the compound wall
  boom: [-229.7, -75.6], // raised road barrier at the start of the drive
  umbrellas: [[-113.2, -208, 20], [-109.2, -207.5, 14], [-115.6, -210.8, 20], [-111.6, -211.7, 14], [-107.6, -180.3, 16], [-106.6, -175.2, 10], [-151.8, -198.5, -15], [-142.4, -193.6, 15]], // red canteen umbrellas
  kiosks: [ // food stalls: left end of the counter, heading of the counter
    { type: 'juice', at: [-141.5, -203.2, -70] }, { type: 'coffee', at: [-148.2, -196.6, 15] }, { type: 'container', at: [-97.3, -179.5, -107] },
  ],
  roller: [-117, -157, 200], // pitch roller on the red earth
  love: [-238.3, -94.3, 78], // I love MLRIT: middle of the letters, and the way they face
  limit: [-217.6, -112.5], // 20 km/h sign
  chain: [[-216.6, -70], [-216.7, -88], [-216.6, -113], [-213, -124]], // chain-link fence between the red footpath and the courts
  kerbLine: [[-199.6, -66], [-198.9, -100], [-198.6, -148.5]], // red kerb along the west side of the cricket ground
  courts: [
    { type: 'basketball', poly: [[124, 58], [143, 54], [136.6, 24], [117.7, 28.4]], base: '#7d8794', key: '#c8694a' },
    { type: 'basketball', poly: [[-219, -74], [-202, -73], [-200.3, -100.5], [-217.4, -101.6]], base: '#a9574e', key: '#6d7b75' },
    ...[[-174.1, -158.8], [-160.1, -161.7], [-146, -164.5]].map(([e, n]) => ({ type: 'volleyball', base: '#cc9a6c', poly: [[-5.5, 10], [5.5, 10], [5.5, -10], [-5.5, -10]].map(([x, y]) => [e + x * 0.982 + y * 0.191, n - x * 0.191 + y * 0.982]) })), // 9 x 18 m plus a metre all round
  ],
  track: { center: [197, 100], halfWidth: 35, halfLength: 75, lane: 8 },
  fountain: { at: fr(0.3, 18.7), r: 6.5 }, // the porch reaches almost to its edge
  bowl: { ...BOWL, rim },
  joints: [[-265.5, -57, 3, 10.5], [-264.5, -162.2, 1.5, 7], [...fr(0, 5), 12, 16.5], [-121, -217.6, 2.5, 8]], // where the sunken roads rise to the ground beside them: [east, north, level within, down again at]
  gates: [ // at -> to = the clear opening, north side first
    { at: [-254, -53.6], to: [-252.7, -59.7], style: 'mlr' },
    { at: [-55, -29.5], to: [-57, -36], style: 'aims' },
    { at: [-24.7, 84.6], to: [-23.8, 91], style: 'service' },
  ],
  // Compound wall, from Street View (April 2026) and satellite. cream = plaster with yellow piers, grey = concrete panels, fence = low wall with posts.
  walls: [
    { style: 'cream', pts: [[-95, -262], [-97.5, -286.5], [-136.5, -281], [-145.5, -279.8], [-193, -270.5], [-234, -261.2], [-275.5, -250.5], [-312.5, -241.5], [-309, -226], [-298.5, -206], [-293.5, -189], [-280.2, -141], [-272.5, -110], [-263.6, -75.5], [-261, -69.5]] },
    { style: 'fence', pts: [[-261, -69.5], [-250.9, -68.1]] },
    { style: 'cream', pts: [[-255.6, -46], [-240.5, 9.5], [-236, 16], [-230, 18.5], [-222, 14.5], [-194, 4.7], [-163, -5.3], [-136.7, -14], [-100.7, -26.7], [-82, -30.5], [-76, -33.2], [-58, -40], [-57.2, -36.5]] },
    { style: 'grey', pts: [[-54.8, -29], [-57.5, -21], [-55.5, -7], [-52, 15], [-38, 60], [-29.5, 83.5], [-24.9, 84.2]] },
    { style: 'grey', pts: [[-23.6, 91.4], [-19.5, 97], [-15, 100], [8, 209], [131, 181], [160, 212], [243, 209], [250, -4], [254, -76], [192, -70], [178, -50], [53.5, -29], [54, -19]] },
    { style: 'grey', pts: [[60, 24], [54.5, 3]] },
    { style: 'grey', pts: [[53.5, -29], [40, -47], [33, -67], [26, -90], [14.8, -132], [1.8, -187], [-10, -231], [-20.5, -245], [-32, -262], [-38, -269], [-60, -267.6], [-93.5, -258.6], [-95, -262]] },
  ],

  // Walkways and roads. Points shared by two lines are junctions. w = width, kind: asphalt | concrete | path | none (route only)
  paths: [
    { name: 'the public road', w: 4.6, kind: 'worn', verge: 4.6, pts: [[-329, -233], [-315, -214.5], [-304, -198], [-300, -188], [-285.7, -140], [-269, -74.5], [-264.4, -57], [-262.5, -50], [-245, 12], [-238, 22], [-230, 26], [-222, 23], [-156, -2], [-100, -20], [-78, -23], [-66, -10], [-57.5, 15], [-43.5, 60], [-33, 91], [-30, 100], [-18, 140], [-8, 180], [4, 220], [16, 260]] },
    { name: 'Hospital Lane', w: 5, kind: 'asphalt', pts: [[-78, -23], [-68, -28], [-56, -32.7], [-47, -36.5], [-36, -42], [3, -56], [27, -65]] },
    { name: 'the north service road', w: 4, kind: 'path', pts: [[-33, 91], [-24.2, 87.8], [-14.6, 81.5], [15, 74.5], [40, 68.5], [64, 62]] },
    { name: 'the cricket ground road', w: 4.5, kind: 'dust', pts: [[-214, -35], [-199, -13.6], [-186, -10], [-174, -15], [-130, -30.5], [-92, -43], [-72, -48], [-62, -46]] },
    { name: 'the main avenue', w: 6, kind: 'concrete', pts: [[65, 71], [64, 62], [62, 44], [61, 33], [56, 24], [49, 0], [41, -23], [34, -45], [27, -65], [20, -88], [9, -130], [-4, -185], [-16, -228], [-24, -240], [-38, -243]] },
    { name: 'the TEALS lane', w: 5, kind: 'uni', pts: [[-38, -243], tl(1, -6.4), tl(TM, -6.4), tl(tl.L - 1, -6.4), [-112.4, -226], [-116, -219]] },
    { name: 'the MT Block yard', w: 0, kind: 'none', pts: [[-116, -219], [-121, -217.6]] },
    { name: 'the hospital drive', w: 5, kind: 'paver', pts: [[56, 24], [40, 27], [30, 22], [23.5, 3], [24, -16], [31, -27], [41, -23]] },
    { name: 'the hospital entrance', w: 0, kind: 'none', pts: [[23.5, 3], [17.5, 4.8]] },
    { name: 'East Road', w: 7.5, kind: 'concrete', pts: [[61, 33], [110, 22], [150, 13], [190, 4], [215, -4], [238, -6]] },
    { name: 'the East Towers entrance', w: 3, kind: 'concrete', pts: [[215, -4], [226, -14], [226.5, -22]] },
    { name: 'the sports path', w: 2.5, kind: 'path', pts: [[110, 22], [113, 40], [121, 66], [152, 72]] },
    { name: 'the bus yard track', w: 5, kind: 'path', pts: [[65, 71], [62, 88], [36, 105], [16, 114]] },
    { name: 'the AIMS front drive', w: 5, kind: 'concrete', pts: [[-79, -109], [-75, -110], [-40.5, -118], [-6, -126.5], [9, -130]] },
    { name: 'the AIMS portal', w: 0, kind: 'none', pts: [[-40.5, -118], aims(aM, 0), aims(aM, 25)] },
    { name: 'the car park', w: 0, kind: 'none', pts: [[20, -88], [5, -92], [-25, -93], [-40.5, -118]] },
    { name: 'the car park', w: 0, kind: 'none', pts: [[-25, -93], [-71, -76]] },
    { name: 'the tree walk', w: 2.6, kind: 'uni', pts: [[-47, -36.5], [-53, -43], [-62, -46], [-71, -76], [-79, -109], [-93, -162], [-100.2, -181], [-100.2, -190], [-104.5, -203], [-111, -216], [-116, -219]] },
    { name: 'the stadium entrance', w: 0, kind: 'none', pts: [[-100.2, -190], [-97.3, -190.5]] },
    { name: 'the gate forecourt', w: 9, kind: 'concrete', sunk: true, pts: [[-264.4, -57], [-253.4, -56.7]] },
    { name: 'the MLRIT drive', w: 6, kind: 'asphalt', kerb: true, pts: [[-253.4, -56.7], [-246, -58], [-229, -62], [-222, -88], [-222, -105], [-221, -150], [-217.8, -166], fr(10.2, 18.7), fr(8.2, 9.8)] },
    { name: 'the fountain circle', w: 4, kind: 'asphalt', kerb: true, pts: [[-217.8, -166], fr(-9.6, 19.5), fr(-9.9, 12.4)] },
    { name: 'the porch', w: 0, kind: 'none', pts: [fr(8.2, 9.8), fr(0, 5.8), fr(-9.9, 12.4)] }, // cars pass under it
    { name: 'the MLRIT front road', w: 6.6, kind: 'asphalt', kerb: true, pts: [fr(-9.9, 12.4), fr(-27, 10.4), [-180, -200.6], [-169.1, -206.2], [-150.4, -211.3], [-136.3, -215.1], [-129, -216.9], [-121, -217.6]] },
    { name: 'the main block lobby', w: 0, kind: 'none', pts: [fr(0, 5.8), main(mM, 0), main(mM, 1.6), main(mM, 3.9)] },
    { name: 'the main block corridor', w: 0, kind: 'none', pts: [main(mM, 1.6), main(-2.8, 1.6)] },
    { name: 'the main block corridor', w: 0, kind: 'none', pts: [main(mM, 1.6), main(mM + 22.9, 1.6)] },
    { name: 'the covered passage', w: 2.2, kind: 'concrete', pts: [[-180, -200.6], main(-2.8, 1.6), main(-2.8, 11), main(0.2, 13.6), [-190, -229.5]] },
    { name: 'the hostel street', w: 4.4, kind: 'zig', pts: [[-271, -212.4], [-262.2, -219.8], [-251, -222.5], [-240, -224.6], [-230, -222.4], [-208, -227.3], [-190, -229.5], [-183.5, -238], [-160, -244], [-137.5, -249.7], [-131, -250.2], [-126.4, -235], [-123.9, -226], [-121, -217.6]] },
    { name: 'the stadium back lane', w: 4, kind: 'concrete', pts: [[-116, -219], [-105.4, -219.4], [-73.4, -228.8], [-41, -238.4], [-38, -243]] },
    { name: 'the garden path', w: 2.5, kind: 'slab', pts: [[-221, -150], jc(jM + 13, -24.8)] },
    { name: 'the open auditorium walk', w: 0, kind: 'none', pts: [jc(jM, -26.3), jc(jM, -21.5)] },
    ...[-1, 1].map((g) => ({ name: 'the auditorium steps', w: 0, kind: 'none', pts: [jc(jM + g * 13, g < 0 ? -24 : -24.8), jc(jM + g * 11.33, -20.9), jc(jM + g * 9, -18.55), jc(jM + g * 5.5, -16.4), jc(jM, -16.4)] })), // down the small steps at either end of the sunken strip
    { name: 'the hall ramp', w: 0, kind: 'none', pts: [jc(jM, -16.4), jc(jM, -1), jc(jM, 4)] },
    { name: 'the garden walk', w: 2.2, kind: 'weave', pts: [[-229, -62], [-231.2, -70], [-231.8, -79], [-233.3, -85], [-234.8, -90], [-235.2, -96], [-236.9, -103], [-237.1, -110], [-232, -124], jc(jM - 13, -24), jc(jM, -26.3), jc(jM + 13, -24.8), [-241, -157.5], [-245, -170]] },
    { name: 'the AK Block road', w: 3.6, kind: 'asphalt', sunk: true, pts: [fr(10.2, 18.7), [-232, -173], [-245, -170], [-252, -166.3], [-259, -163.5], [-264.5, -162.2]] },
    { name: 'the AK Block path', w: 2.5, kind: 'path', pts: [[-245, -170], [-259, -172]] },
    { name: 'the parking area', w: 0, kind: 'none', pts: [[-229, -62], [-214, -35]] },
    { name: 'the cricket ground path', w: 0, kind: 'none', pts: [[-229, -62], [-212, -54.6], [-200, -55], [-197, -62]] },
    { name: 'the basketball court path', w: 2, kind: 'path', pts: [[-222, -88], [-218, -88]] },
    { name: 'the volleyball path', w: 0, kind: 'none', pts: [fr(-9.6, 19.5), fr(-14.5, 21), [-203, -169.5], [-194, -165.6]] },
    { name: 'the seat garden', w: 0, kind: 'none', pts: [[-194, -165.6], [-180, -179.5], [-163, -187], [-150.4, -211.3]] },
    { name: 'the entrance', w: 0, kind: 'none', pts: [[-271, -212.4], [-283.5, -209.6], [-284, -211.8]] },
    { name: 'the entrance', w: 0, kind: 'none', pts: [[-251, -222.5], [-251.9, -226.2]] },
    { name: 'the entrance', w: 0, kind: 'none', pts: [[-208, -227.3], [-208.7, -230.3]] },
    { name: 'the entrance', w: 0, kind: 'none', pts: [[-160, -244], [-160.5, -247]] },
    { name: 'the entrance', w: 0, kind: 'none', pts: [[-131, -250.2], [-116, -255.5]] },
    { name: 'the entrance', w: 0, kind: 'none', pts: [[-150.4, -211.3], lb(24.8, -1.2), lb(24.8, 5.6)] }, // up the library stairs
    { name: 'the entrance', w: 0, kind: 'none', pts: [[-136.3, -215.1], [-135.9, -211], [-133.7, -209.2]] },
    { name: 'the entrance', w: 0, kind: 'none', pts: [[-126.4, -235], [-124, -235.4]] },
    { name: 'the TEALS porch', w: 0, kind: 'none', pts: [tl(TM, -6.4), tl(TM, -1.6)] },
  ],

  // Destinations. at = route end point (on a path above). view = where you stand when you jump there. look = what you then face (default: the building).
  places: [
    { id: 'hospital', cat: 'Arundathi', name: 'Arundathi Hospital', at: [17.5, 4.8], view: [55, -6], info: 'Main hospital block with the covered porch and garden. Casualty is open 24 hours; OPD runs Monday to Saturday, 9 AM to 4 PM. The Central Lab is on the ground floor. Radiology, the lab and the pharmacy are next to casualty.' },
    { id: 'aims', cat: 'Arundathi', name: 'Arundathi Institute of Medical Sciences', short: 'AIMS Medical College', at: aims(aM, 0), view: [-30, -72], info: 'Medical college block, facing the car park. Walk through the portal to reach the inner courtyard.', confirm: 'Photos show the fifth floor under construction; it is modelled as finished.' },
    { id: 'courtyard', cat: 'Arundathi', name: 'AIMS Courtyard', at: aims(aM, 25), view: aims(aM + 3, 29.5), look: aims(aM, 15), info: 'Open-air courtyard in the middle of the medical college.' },
    { id: 'towers', cat: 'Arundathi', name: 'East Towers', at: [226.5, -22], view: [185, 24], info: 'Twin high-rise wings at the end of East Road, joined by a link block.', confirm: 'No public map names this building. Its name, use and floor count (modelled as 8) need your confirmation.' },
    { id: 'carpark', cat: 'Arundathi', name: 'AIMS Car Park', at: [-25, -93], view: [-25, -93], info: 'Paved parking between the hospital and the medical college.' },
    { id: 'busyard', cat: 'Arundathi', name: 'Bus Parking', at: [36, 105], view: [50, 98], info: 'Yard for the college buses, north of the hospital.' },
    { id: 'transport', cat: 'Arundathi', name: 'Bus Yard Shed', at: [16, 114], view: [36, 105], info: 'Large sheet-roofed shed beside the bus yard.', confirm: 'The use of this shed is not stated publicly.' },
    { id: 'track', cat: 'Sports', name: 'Athletics Track', at: [152, 72], view: [152, 72], info: 'Running track with a grass infield.' },
    { id: 'bball2', cat: 'Sports', name: 'AIMS Basketball Court', at: [113, 40], view: [113, 40], info: 'Outdoor court beside East Road.' },
    { id: 'stadium', cat: 'Sports', name: 'Indoor Stadium (Vikram Sarabhai Block)', at: [-97.3, -190.5], view: [-108, -181], look: [-95, -186], rooms: [['stadium', 'Badminton hall']], info: 'Vikram Sarabhai Block: sports block with the indoor stadium and table tennis complex, with badminton courts and seating.' },
    { id: 'cricket', cat: 'Sports', name: 'Cricket Ground', at: [-197, -62], view: [-197, -62], info: 'Main grass ground with floodlights.' },
    { id: 'bball1', cat: 'Sports', name: 'MLRIT Basketball Court', at: [-218, -88], view: [-222, -88], info: 'Outdoor court near the MLRIT gate.' },
    { id: 'volley', cat: 'Sports', name: 'Volleyball Courts', at: [-194, -165.6], view: [-190, -170.5], look: [-165, -160], info: 'Three red-earth courts at the south end of the cricket ground, ringed by black granite steps where students sit and watch.' },
    { id: 'gate', cat: 'MLRIT', name: 'MLRIT Main Gate', at: [-253.4, -56.7], view: [-266.5, -58], look: [-253.4, -56.6], info: 'Blue gate with the curved steel crown, name wall and security room.' },
    { id: 'mlrit', cat: 'MLRIT', name: 'MLRIT Main Building', short: 'SR Block (Srinivasa Ramanujan)', at: main(mM, 0), view: [-216.5, -156], look: [-222, -196], rooms: [['classroom', 'Digital classroom']], goes: [['lobby', 'Walk into the main block'], ['mainup', 'First floor']], info: 'Srinivasa Ramanujan Block: administrative office, Computer Science and Engineering and the exam branch, with the glass tower, fountain and Saraswati Devi statue in front. Its low rear part runs right back to the lane behind. Walk in through the porch: the lobby, both corridors, the offices and the first floor are all open.' },
    { id: 'lobby', cat: 'MLRIT', name: 'Main Block Lobby', at: main(mM, 3.9), view: main(mM, 1), look: main(mM, 9), info: 'Entrance hall of the main building: admissions help desks, the granite staircase, and corridors to the R&D Cell on one side and the Principal\'s chamber, conference room and Administrative Office on the other. Take the stairs to the first floor.' },
    { id: 'mainup', cat: 'MLRIT', name: 'Main Block First Floor', at: main(mM, 3.9), view: main(mM + 4.6, 1.3), look: main(mM - 12, 3.2), floor: 3.52, info: 'Up the granite staircase: the hall behind the glass tower, the classroom corridor, two computer labs, and the open balcony that joins the main block to the library.' },
    { id: 'openaudi', cat: 'MLRIT', name: 'Open Auditorium', at: jc(jM, -21.5), view: jc(jM + 1.5, -24), look: jc(jM, 0), info: 'Open-air auditorium in front of the JC Block: nine white steps in a wide C, starting on a wide brick floor about a metre below the stage and the lawn. Small steps at both ends lead down to it, a brick ramp through the middle climbs to the hall terrace, and dark granite seats face the building on the far side. You can climb the steps.' },
    { id: 'jc', cat: 'MLRIT', name: 'JC Block', short: 'Jagadish Chandra Bose Block', at: jc(jM, 4), view: jc(jM, -20.4), look: jc(jM, 5), info: 'Jagadish Chandra Bose Block: Electronics and Communication Engineering, behind the open auditorium. Its two-storey entrance hall is open to walk into.' },
    { id: 'ak', cat: 'MLRIT', name: 'AK Block', short: 'Abdul Kalam Block', at: [-259, -172], view: [-238, -170], info: 'Abdul Kalam Block: Aeronautical and Mechanical Engineering. It joins the west end of the main building. An open passage under its upper floors links it to the JC Block.' },
    { id: 'library', cat: 'MLRIT', name: 'MT Block: Library and Auditorium', at: lb(24.8, 5.6), view: [-160, -194], look: [-150, -216], rooms: [['library', 'Library entrance'], ['auditorium', 'Auditorium']], info: 'Mother Teresa Block: the hostel mess, the Marri Balreddy Library, the MLR Auditorium and the Centre for Innovation and Entrepreneurship.' },
    { id: 'cvraman', cat: 'MLRIT', name: 'C.V. Raman (T&P) Block', at: [-133.7, -209.2], view: [-137.8, -214], look: [-133.6, -205.5], info: 'Canteen on the ground floor, Training and Placement Centre upstairs. The wide dark steps under the "Training & Placements" sign lead up to it. Two sloping bridges join its upper floors to the MT Block.' },
    { id: 'canteen', cat: 'MLRIT', name: 'Canteen', at: [-107, -208], view: [-104.6, -208.6], look: [-113, -203], rooms: [['cafeteria', 'Cafeteria']], info: 'Glass-fronted canteen on the ground floor of the C.V. Raman Block, with round tables under white tents and red umbrellas between it and the stadium. More food stalls stand on the other side, by the library road.' },
    { id: 'teals', cat: 'MLRIT', name: 'TEALS Block', at: tl(TM, -1.6), view: tl(51, -8.2), look: tl(24, -1), info: 'Pale yellow block with yellow piers on a shaded lane behind the Indoor Stadium. A railed porch bridges the lane at its middle bay, where the entrance is.' },
    { id: 'mg', cat: 'MLRIT', name: 'MG Block', short: 'Mahatma Gandhi Block', at: [-284, -211.8], view: [-268.5, -211.6], look: [-280, -216], info: 'Humanities and Sciences, with a boys hostel. Six storeys at the west end of the lane behind the main building.' },
    { id: 'kc', cat: 'MLRIT', name: 'KC Block', short: 'Kalpana Chawla Block', at: [-251.9, -226.2], view: [-268.8, -210.9], look: [-259, -226.5], info: 'Teaching block with a row of black granite seats in the paved court in front of it.', confirm: 'The "Department of Computer Science and Engineering" entrance is copied from a student video that does not name its building; this is the best match.' },
    { id: 'parking1', cat: 'MLRIT', name: 'MLRIT Parking', at: [-214, -35], view: [-222, -50], info: 'Vehicle parking beside the cricket ground.' },
    { id: 'girlshostel', cat: 'Hostels', name: 'Marri Laxman Reddy Girls Hostel', at: [-160.5, -247], view: [-183.5, -238], look: [-160, -247], info: "Sarojini Devi Block: girls' hostel on the hostel street." },
    { id: 'mlrhostel', cat: 'Hostels', name: 'MLRIT Hostel', at: [-208.7, -230.3], view: [-231, -222.6], look: [-203, -234], info: 'Hostel behind the main building. Google Maps currently lists it as temporarily closed.' },
    { id: 'mess', cat: 'Hostels', name: 'MLRIT Mess', at: [-124, -235.4], view: [-122.5, -221.5], look: [-121, -236], info: 'Dining hall for the hostels.' },
    { id: 'south5', cat: 'Hostels', name: 'Boys Hostel A Block', at: [-116, -255.5], view: [-137.5, -249.5], look: [-115, -258], info: 'Hostel at the east end of the hostel street, across the lane from the TEALS Block.' },
  ],

  // Tree belts: n trees scattered in each area, kept off roads and buildings automatically.
  woods: [
    { n: 75, poly: [[-62, -20], [-49, -20], [-27, 60], [-22, 98], [-34, 98], [-56, 20]] },
    { n: 34, poly: [[-20, 92], [52, 80], [60, 62], [28, 50], [-18, 63]] },
    { n: 30, poly: [[4, -38], [18, -8], [28, -32], [33, -44], [24, -60], [4, -52]] },
    { n: 26, poly: [[-46, -23], [3, -39], [3, -52], [-56, -33]] },
    { n: 22, poly: [[-62, -42], [2, -62], [14, -70], [-56, -56]] },
    { n: 16, poly: [[6, -76], [15, -74], [4, -124], [-3, -122]] },
    { n: 85, poly: [[-98, -46], [-66, -52], [-78, -112], [-92, -164], [-103, -160], [-90, -100]], gold: true },
    { n: 60, poly: [[-203, -165], [-185, -169], [-135, -178], [-110, -166], [-118, -183], [-140, -200], [-196, -188]] },
    { n: 90, poly: [[-272, -58], [-300, -140], [-320, -200], [-296, -200], [-282, -156], [-266, -90], [-258, -62]] },
    { n: 46, poly: [[-217, -102], [-200, -102], [-199, -145], [-204, -160], [-216, -152]], gold: true },
    { n: 9, poly: [[-221, -64], [-201, -63], [-201, -73], [-219, -73]] },
    { n: 12, poly: [[-213, -146], [-201, -150], [-196, -166], [-196, -180], [-207, -184], [-208, -170]] },
    { n: 17, poly: [[-229, -80], [-226.4, -77], [-226, -150], [-236, -118], [-229, -104]] },
    { n: 16, poly: [[-248, -118], [-233, -112], [-233, -133], [-246, -127]] },
    { n: 16, poly: [[-250, -148], [-236, -150], [-228, -158], [-256, -163]] },
    { n: 9, poly: [[-261, -176], [-236, -181], [-240, -174], [-250, -172]] },
    { n: 16, poly: [[-24, -192], [-10, -196], [-22, -234], [-34, -234]] },
        { n: 150, poly: [[84, -42], [186, -56], [204, -78], [206, -170], [100, -150], [84, -104]] },
    { n: 45, poly: [[78, 74], [88, 84], [160, 205], [150, 206], [100, 128]] },
    { n: 40, poly: [[-242, 210], [-232, 212], [-230, 40], [-242, 40]] },
    { n: 45, poly: [[-225, 32], [-105, -8], [-78, -12], [-80, -4], [-222, 42]] },
    { n: 30, poly: [[-14, 100], [-4, 122], [-9, 130], [-24, 104]] },
    { n: 24, poly: [[-236, 200], [-60, 160], [-80, 20], [-230, 50]], bush: true },
    { n: 60, poly: [[-50, -290], [150, -290], [240, -90], [200, -80], [90, -150], [0, -250]] },
  ],
  palms: [[27, 34], [24.5, 26], [21, -6], [18.5, -14], [16, -22], [13.5, -30], [33, 12], [40, 14], [38, -10], [43, 4],
    [165, 88], [172, 84], [184, 90], [208, 86], [216, 84], [232, 84]],
  shrubs: [ // little trees in front of AIMS
    [-70, -115], [-64, -116.5], [-58, -118], [-52, -119.3], [-30, -124.5], [-24, -126], [-18, -127.3], [-12, -128.7]],
  // Vehicles: [east, north, heading in degrees counter-clockwise from east, colour if known]. Rows follow the satellite photos.
  bougainvillea: [[-249.8, -30], [-247.6, -22], [-242.6, -2], [-153.4, -9.6], [-147.4, -11.6], [-115.4, -22.8], [-289.2, -178], [-284.4, -160], [-262, -74.6]],
  buses: [[97, -31, 78], [101.5, -31.3, 78], [109, -32.6, 80], [113.6, -33.4, 80], [121, -34.7, 82], [125.4, -35.4, 82], [135.5, -36.5, 84], [144.4, -38.5, 86], [148.6, -39, 84], [152.8, -39.7, 84], [157, -40.4, 84], [161.2, -41, 84], [165.6, -41.5, 82],
    [70, 0.6, -9], [70.6, 4.4, -9], [74, 8.6, -12], [87, 15.6, -8], [100, 5.8, -8], [100.6, 9.6, -8],
    [30, 128, 105], [34.4, 126.9, 105], [38.8, 125.8, 105], [43.2, 124.7, 105], [47.6, 123.6, 105], [52, 122.5, 105], [52, 160, 165], [70, 155, 165]],
  cars: [[-7, -68.6, 75], [-4, -69.4, 75], [-1.2, -70, 75], [4.4, -71.6, 75], [7.2, -72.3, 75], [10, -73, 75], [-60, -66, 165], [-60.7, -69, 165], [-61.4, -72, 165], [-21.6, -102.2, 75], [-18.8, -102.9, 75], [-16, -103.6, 75], [-10.4, -105.1, 75], [-7.6, -105.8, 75],
    [-48, -79.6, 75], [-45.2, -80.3, 75], [-39.6, -84.2, 75], [-22.4, -80, 75], [-16.8, -81.5, 75], [-14, -82.2, 75], [30.8, -20.6, 100], [45, 30.6, 170], [48.6, 8, 72],
    [-194.4, -21, -21], [-195.5, -23.8, -21], [-196.6, -26.6, -21], [-198.8, -32.2, -21], [-199.9, -35, -21], [-202.1, -40.6, -21], [-203.2, -43.4, -21], [-204.3, -46.2, -21], [-205.4, -49, -21],
    [-214.1, -59.4, 270, '#c4261d'], [-211.2, -59.6, 90, '#f3f3f1'], [-208.3, -59.5, 88, '#6d6f6c'], [-205.4, -59.4, 271, '#f3f3f1']],
  bikes: [...Array.from({ length: 26 }, (_, i) => [-235 - i * 0.08, 0 - i * 0.92 - (i > 12 ? 2.4 : 0), 8]), ...Array.from({ length: 9 }, (_, i) => [-3 + i * 0.95, -49.6 - i * 0.36, 72]), ...Array.from({ length: 8 }, (_, i) => [-26 + i * 0.95, -63.4 - i * 0.12, 80]), [-248, -53.6, 20], [-247.6, -52.6, 20]],
  autos: [[-262.5, -65, 78], [-73, -20.6, 28], [-56.6, 30, 74], [-243.6, 6, 74]],
  ambulance: [[24.5, 18.5, 74]],
};
// Every vehicle, once: [kind, east, north, degrees, colour]. Its place in this list is its number in the game, so the server and every player mean the same one.
CAMPUS.fleet = [
  ...[['hatch', [0, 2, 4]], ['mpv', [1, 5]], ['sedan', [3, 6]]].flatMap(([kind, at]) => CAMPUS.cars.filter((_, i) => at.includes(i % 7)).map((v) => [kind, ...v])),
  ...[['bus', 'buses'], ['ambulance', 'ambulance'], ['auto', 'autos']].flatMap(([kind, k]) => CAMPUS[k].map((v) => [kind, ...v])),
  ...['bike', 'scooter'].flatMap((kind, s) => CAMPUS.bikes.filter((_, i) => (i % 5 > 2) === !!s).map((v) => [kind, ...v])),
];
if (typeof module !== 'undefined') module.exports = CAMPUS;
