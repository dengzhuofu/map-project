
/**
 * Spatial Analysis Library
 * Contains algorithms for spatial interpolation (IDW) and geometry processing (Convex Hull).
 */

/**
 * Computes the Convex Hull of a set of points using the Monotone Chain algorithm.
 * @param {Array<{lng: number, lat: number}>} points - Input points
 * @returns {Array<{lng: number, lat: number}>} - Ordered vertices of the convex hull (clockwise)
 */
export function computeConvexHull(points) {
  if (points.length < 3) return points;

  // Sort points by lng, then lat
  const sorted = points.slice().sort((a, b) => {
    return a.lng === b.lng ? a.lat - b.lat : a.lng - b.lng;
  });

  const crossProduct = (o, a, b) => {
    return (a.lng - o.lng) * (b.lat - o.lat) - (a.lat - o.lat) * (b.lng - o.lng);
  };

  // Build lower hull
  const lower = [];
  for (const p of sorted) {
    while (lower.length >= 2 && crossProduct(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) {
      lower.pop();
    }
    lower.push(p);
  }

  // Build upper hull
  const upper = [];
  for (let i = sorted.length - 1; i >= 0; i--) {
    const p = sorted[i];
    while (upper.length >= 2 && crossProduct(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) {
      upper.pop();
    }
    upper.push(p);
  }

  // Concatenate (remove duplicate start/end points)
  upper.pop();
  lower.pop();
  return lower.concat(upper);
}

/**
 * Smooths a polygon using Chaikin's algorithm.
 * @param {Array<{lng: number, lat: number}>} points - Polygon vertices
 * @param {number} iterations - Number of smoothing iterations (default 3)
 * @returns {Array<{lng: number, lat: number}>} - Smoothed vertices
 */
export function smoothPolygon(points, iterations = 3) {
  if (points.length < 3) return points;

  // Use Catmull-Rom splines for interpolation that passes through control points
  // This avoids shrinking the hull unlike Chaikin's
  
  // Helper to calculate point distance
  const dist = (p1, p2) => Math.sqrt((p1.lng - p2.lng)**2 + (p1.lat - p2.lat)**2);

  // Helper to add points
  const add = (p1, p2) => ({ lng: p1.lng + p2.lng, lat: p1.lat + p2.lat });
  const sub = (p1, p2) => ({ lng: p1.lng - p2.lng, lat: p1.lat - p2.lat });
  const mul = (p, s) => ({ lng: p.lng * s, lat: p.lat * s });

  let result = [];
  const len = points.length;
  
  // Need closed loop with extra points for spline calculation
  // P(-1), P0, P1, P2...
  
  const tension = 0.5;
  const segments = 10; // segments per edge

  for (let i = 0; i < len; i++) {
    const p0 = points[(i - 1 + len) % len];
    const p1 = points[i];
    const p2 = points[(i + 1) % len];
    const p3 = points[(i + 2) % len];

    for (let t = 0; t < segments; t++) {
      const st = t / segments;
      
      // Catmull-Rom spline formula
      // q(t) = 0.5 * ( (2*P1) + (-P0 + P2)*t + (2*P0 - 5*P1 + 4*P2 - P3)*t^2 + (-P0 + 3*P1 - 3*P2 + P3)*t^3 )
      
      const t2 = st * st;
      const t3 = t2 * st;

      // c0 = P1
      // c1 = 0.5 * (P2 - P0)
      // c2 = P0 - 2.5*P1 + 2*P2 - 0.5*P3
      // c3 = 0.5 * (P3 - P0) + 1.5 * (P1 - P2)
      
      // Expanded form:
      // P0 * (-0.5*t + t^2 - 0.5*t^3) +
      // P1 * (1 - 2.5*t^2 + 1.5*t^3) +
      // P2 * (0.5*t + 2*t^2 - 1.5*t^3) +
      // P3 * (-0.5*t^2 + 0.5*t^3)

      const b0 = -0.5*st + t2 - 0.5*t3;
      const b1 = 1 - 2.5*t2 + 1.5*t3;
      const b2 = 0.5*st + 2*t2 - 1.5*t3;
      const b3 = -0.5*t2 + 0.5*t3;

      const lng = p0.lng*b0 + p1.lng*b1 + p2.lng*b2 + p3.lng*b3;
      const lat = p0.lat*b0 + p1.lat*b1 + p2.lat*b2 + p3.lat*b3;
      
      result.push({ lng, lat });
    }
  }

  return result;
}

/**
 * Performs Inverse Distance Weighting (IDW) interpolation.
 * @param {Array<{lng: number, lat: number, value: number}>} points - Sample points
 * @param {Object} bounds - { west, south, east, north }
 * @param {number} width - Grid width (resolution X)
 * @param {number} height - Grid height (resolution Y)
 * @param {number} power - IDW power parameter (default 2)
 * @returns {Float32Array} - Interpolated values in row-major order
 */
export function computeIDW(points, bounds, width, height, power = 2) {
  const grid = new Float32Array(width * height);
  const { west, south, east, north } = bounds;
  const stepX = (east - west) / width;
  const stepY = (north - south) / height;

  for (let y = 0; y < height; y++) {
    // Latitude decreases from North to South (image coordinates usually top-down)
    // But for map projection, we can iterate from South to North or vice versa.
    // Let's align with texture coordinates: (0,0) is usually top-left.
    // So row 0 corresponds to North.
    const lat = north - (y + 0.5) * stepY; 
    
    for (let x = 0; x < width; x++) {
      const lng = west + (x + 0.5) * stepX;
      
      let numerator = 0;
      let denominator = 0;
      let exactMatch = false;

      for (const p of points) {
        // Euclidean distance (approximation for small areas is fine)
        const d2 = (lng - p.lng) ** 2 + (lat - p.lat) ** 2;
        
        if (d2 < 1e-10) {
          grid[y * width + x] = p.value;
          exactMatch = true;
          break;
        }

        const w = 1 / (d2 ** (power / 2));
        numerator += w * p.value;
        denominator += w;
      }

      if (!exactMatch) {
        grid[y * width + x] = denominator !== 0 ? numerator / denominator : 0;
      }
    }
  }
  return grid;
}

function solveLinearSystem(A, b) {
  const n = b.length
  const M = new Array(n)
  for (let i = 0; i < n; i++) {
    M[i] = A[i].slice()
    M[i].push(b[i])
  }

  for (let i = 0; i < n; i++) {
    let maxRow = i
    let maxVal = Math.abs(M[i][i])
    for (let r = i + 1; r < n; r++) {
      const v = Math.abs(M[r][i])
      if (v > maxVal) {
        maxVal = v
        maxRow = r
      }
    }
    if (maxVal < 1e-12) return null
    if (maxRow !== i) {
      const tmp = M[i]
      M[i] = M[maxRow]
      M[maxRow] = tmp
    }

    const pivot = M[i][i]
    for (let c = i; c <= n; c++) M[i][c] /= pivot
    for (let r = 0; r < n; r++) {
      if (r === i) continue
      const f = M[r][i]
      if (Math.abs(f) < 1e-16) continue
      for (let c = i; c <= n; c++) M[r][c] -= f * M[i][c]
    }
  }

  const x = new Array(n)
  for (let i = 0; i < n; i++) x[i] = M[i][n]
  return x
}

function invertMatrix(A) {
  const n = A.length
  const inv = new Array(n)
  for (let i = 0; i < n; i++) inv[i] = new Array(n).fill(0)
  for (let i = 0; i < n; i++) inv[i][i] = 1

  for (let col = 0; col < n; col++) {
    const b = new Array(n)
    for (let i = 0; i < n; i++) b[i] = inv[i][col]
    const x = solveLinearSystem(A, b)
    if (!x) return null
    for (let i = 0; i < n; i++) inv[i][col] = x[i]
  }
  return inv
}

function variogramModel(model, h, range, sill, nugget) {
  const x = h / Math.max(1e-9, range)
  if (model === 'exponential') {
    return nugget + sill * (1.0 - Math.exp(-3.0 * x))
  }
  if (model === 'spherical') {
    if (x >= 1.0) return nugget + sill
    return nugget + sill * (1.5 * x - 0.5 * x * x * x)
  }
  const g = 1.0 - Math.exp(-3.0 * x * x)
  return nugget + sill * g
}

function lngLatToXY(points) {
  const R = 6371000
  let lat0 = 0
  for (const p of points) lat0 += p.lat
  lat0 /= points.length
  const cos0 = Math.cos((lat0 * Math.PI) / 180)
  return points.map((p) => {
    const x = (p.lng * Math.PI / 180) * R * cos0
    const y = (p.lat * Math.PI / 180) * R
    return { x, y }
  })
}

function fitVariogram(pointsXY, values, model) {
  const n = values.length
  const pairs = []
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const dx = pointsXY[i].x - pointsXY[j].x
      const dy = pointsXY[i].y - pointsXY[j].y
      const h = Math.sqrt(dx * dx + dy * dy)
      const g = 0.5 * (values[i] - values[j]) * (values[i] - values[j])
      pairs.push({ h, g })
    }
  }
  pairs.sort((a, b) => a.h - b.h)
  const maxH = pairs.length ? pairs[pairs.length - 1].h : 1
  const nugget = 0
  let sill = 0
  for (const p of pairs) sill = Math.max(sill, p.g)
  sill = Math.max(1e-9, sill - nugget)

  let bestRange = Math.max(1, maxH * 0.6)
  let bestErr = Infinity
  const steps = 20
  for (let s = 1; s <= steps; s++) {
    const range = Math.max(1, (maxH * s) / steps)
    let err = 0
    for (const p of pairs) {
      const pred = variogramModel(model, p.h, range, sill, nugget)
      const d = pred - p.g
      err += d * d
    }
    if (err < bestErr) {
      bestErr = err
      bestRange = range
    }
  }
  return { range: bestRange, sill, nugget }
}

export function computeKriging(points, bounds, width, height, options = {}) {
  const model = options.model || 'gaussian'
  const samples = points.map((p) => ({ lng: p.lng, lat: p.lat }))
  const values = points.map((p) => p.value)
  const ptsXY = lngLatToXY(samples)
  const { range, sill, nugget } = fitVariogram(ptsXY, values, model)
  const n = points.length
  const K = new Array(n + 1)
  for (let i = 0; i < n + 1; i++) K[i] = new Array(n + 1).fill(0)
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const dx = ptsXY[i].x - ptsXY[j].x
      const dy = ptsXY[i].y - ptsXY[j].y
      const h = Math.sqrt(dx * dx + dy * dy)
      K[i][j] = variogramModel(model, h, range, sill, nugget)
    }
    K[i][n] = 1
    K[n][i] = 1
  }
  K[n][n] = 0
  const invK = invertMatrix(K)
  if (!invK) throw new Error('kriging matrix not invertible')

  const grid = new Float32Array(width * height)
  const { west, south, east, north } = bounds
  const stepX = (east - west) / width
  const stepY = (north - south) / height
  const R = 6371000
  let lat0 = 0
  for (const p of samples) lat0 += p.lat
  lat0 /= samples.length
  const cos0 = Math.cos((lat0 * Math.PI) / 180)

  for (let y = 0; y < height; y++) {
    const lat = north - (y + 0.5) * stepY
    const yM = (lat * Math.PI / 180) * R
    for (let x = 0; x < width; x++) {
      const lng = west + (x + 0.5) * stepX
      const xM = (lng * Math.PI / 180) * R * cos0

      const k = new Array(n + 1)
      for (let i = 0; i < n; i++) {
        const dx = xM - ptsXY[i].x
        const dy = yM - ptsXY[i].y
        const h = Math.sqrt(dx * dx + dy * dy)
        k[i] = variogramModel(model, h, range, sill, nugget)
      }
      k[n] = 1

      let z = 0
      for (let i = 0; i < n; i++) {
        let w = 0
        for (let j = 0; j < n + 1; j++) w += invK[i][j] * k[j]
        z += w * values[i]
      }
      grid[y * width + x] = z
    }
  }
  return grid
}

/**
 * Generates a heatmap texture (Canvas) from grid data.
 * @param {Float32Array} grid - Interpolated values
 * @param {number} width - Texture width
 * @param {number} height - Texture height
 * @param {number} min - Min value for color scaling (ignored if classes provided)
 * @param {number} max - Max value for color scaling (ignored if classes provided)
 * @param {Array<string>|Array<Object>} colorsOrClasses - Either array of hex colors OR array of class objects {min, max, color}
 * @returns {HTMLCanvasElement}
 */
export function generateHeatmapCanvas(grid, width, height, min, max, colorsOrClasses) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  const imgData = ctx.createImageData(width, height);
  
  let getColor;

  // Check if we have class-based configuration (array of objects with 'max' property)
  if (colorsOrClasses.length > 0 && typeof colorsOrClasses[0] === 'object' && 'max' in colorsOrClasses[0]) {
    // Discrete Classification Mode
    const classes = colorsOrClasses;
    
    // Pre-parse colors to [r,g,b]
    const parsedClasses = classes.map(c => {
      const hex = c.color;
      const bigint = parseInt(hex.slice(1), 16);
      return {
        min: c.min,
        max: c.max,
        rgb: [(bigint >> 16) & 255, (bigint >> 8) & 255, bigint & 255]
      };
    });

    // Also prepare rgbColors for the gradient logic fallback
    const rgbColors = parsedClasses.map(c => c.rgb);

    getColor = (val) => {
      // Linear interpolation based on value relative to classes ranges
      // We want to map val to color stops defined by classes.
      // Assuming classes are sorted by value (min to max).
      // We can map each class's center/min/max to a color stop.
      
      // Better approach for gradient from classes:
      // Map minVal -> color[0]
      // Map maxVal -> color[last]
      // And distribute other colors evenly or based on class thresholds?
      // Since 'min' and 'max' passed to function are the global data min/max.
      // And 'colors' passed here is just an array of hex strings extracted from classes.
      
      const range = max - min || 1;
      let t = (val - min) / range;
      
      // Clamp t
      if (t < 0) t = 0;
      if (t > 1) t = 1;
      
      const scaled = t * (rgbColors.length - 1);
      const idx = Math.floor(scaled);
      const rem = scaled - idx;
      
      const c1 = rgbColors[idx];
      const c2 = rgbColors[idx + 1] || c1;
      
      return [
        Math.round(c1[0] + (c2[0] - c1[0]) * rem),
        Math.round(c1[1] + (c2[1] - c1[1]) * rem),
        Math.round(c1[2] + (c2[2] - c1[2]) * rem)
      ];
    };

  } else {
    // Continuous Gradient Mode (Legacy or Forced Smooth)
    const colors = colorsOrClasses; // Assume array of strings
    
    // Parse colors to RGB
    const rgbColors = colors.map(hex => {
      const bigint = parseInt(hex.slice(1), 16);
      return [(bigint >> 16) & 255, (bigint >> 8) & 255, bigint & 255];
    });

    getColor = (val) => {
      const range = max - min || 1;
      let t = (val - min) / range;
      
      if (t < 0) t = 0;
      if (t > 1) t = 1;
      
      const scaled = t * (rgbColors.length - 1);
      const idx = Math.floor(scaled);
      const rem = scaled - idx;
      
      const c1 = rgbColors[idx];
      const c2 = rgbColors[idx + 1] || c1;
      
      return [
        Math.round(c1[0] + (c2[0] - c1[0]) * rem),
        Math.round(c1[1] + (c2[1] - c1[1]) * rem),
        Math.round(c1[2] + (c2[2] - c1[2]) * rem)
      ];
    };
  }

  for (let i = 0; i < grid.length; i++) {
    const val = grid[i];
    
    // In discrete mode, we pass raw value. In gradient mode, we pass raw value (norm logic inside)
    // Actually my gradient logic above used norm inside. Let's unify.
    // The gradient logic above takes 'val' but expects 'min/max' to be available in scope.
    // The discrete logic takes 'val' and uses classes.
    
    const [r, g, b] = getColor(val);
    
    // Pixel index in ImageData (RGBA)
    const px = i * 4;
    imgData.data[px] = r;
    imgData.data[px + 1] = g;
    imgData.data[px + 2] = b;
    imgData.data[px + 3] = 180; // Alpha (0-255), slightly more transparent for better map visibility
  }

  ctx.putImageData(imgData, 0, 0);
  return canvas;
}
