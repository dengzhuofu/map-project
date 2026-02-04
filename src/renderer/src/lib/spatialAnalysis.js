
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
