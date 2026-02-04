export const DEFAULT_CLASS_COLORS = ['#2E7D32', '#66BB6A', '#FDD835', '#FB8C00', '#D32F2F']

// EF (Enrichment Factor) specific configuration
export const EF_CLASSES = [
  { max: 1, label: '未富集', color: '#00E400' },      // Green
  { max: 2, label: '轻微富集', color: '#FFFF00' },    // Yellow
  { max: 5, label: '中度富集', color: '#FF7E00' },    // Orange
  { max: 20, label: '显著富集', color: '#FF0000' },   // Red
  { max: 40, label: '强烈富集', color: '#99004C' },   // Purple
  { max: Infinity, label: '极强富集', color: '#7E0023' } // Dark Maroon
]

// RI (Potential Ecological Risk Index) specific configuration
export const RI_CLASSES = [
  { max: 100, label: '轻微生态风险', color: '#00E400' },      // Green
  { max: 200, label: '中等生态风险', color: '#FFFF00' },      // Yellow
  { max: 400, label: '较高生态风险', color: '#FF7E00' },      // Orange
  { max: Infinity, label: '高生态风险', color: '#FF0000' }    // Red
]

export function getManualClasses(field) {
  let config = null
  if (field === 'EF') {
    config = EF_CLASSES
  } else if (field === 'RI') {
    config = RI_CLASSES
  }

  if (config) {
    // Convert simplified config to standard class structure
    const classes = []
    let prevMax = -Infinity
    for (const item of config) {
      classes.push({
        min: prevMax === -Infinity ? -Infinity : prevMax, // Handle first range
        max: item.max,
        color: item.color,
        label: item.label
      })
      prevMax = item.max
    }
    return classes
  }
  return null
}

export function computeStats(values) {
  const finite = values.filter((v) => Number.isFinite(v))
  if (finite.length === 0) {
    return { count: 0, min: null, max: null }
  }
  let min = finite[0]
  let max = finite[0]
  for (const v of finite) {
    if (v < min) min = v
    if (v > max) max = v
  }
  return { count: finite.length, min, max }
}

export function buildEqualIntervalClasses(values, { classCount = 5, colors = DEFAULT_CLASS_COLORS } = {}) {
  const { count, min, max } = computeStats(values)
  if (count === 0 || min === null || max === null) return []

  const n = Math.max(1, Math.floor(classCount))
  const palette = colors.length >= n ? colors.slice(0, n) : [...colors, ...DEFAULT_CLASS_COLORS].slice(0, n)

  if (min === max) {
    return [
      {
        min,
        max,
        color: palette[palette.length - 1]
      }
    ]
  }

  const step = (max - min) / n
  const classes = []
  for (let i = 0; i < n; i += 1) {
    const a = min + step * i
    const b = i === n - 1 ? max : min + step * (i + 1)
    classes.push({
      min: a,
      max: b,
      color: palette[i]
    })
  }
  return classes
}

export function getColorForValue(value, classes) {
  if (!Number.isFinite(value)) return 'rgba(255,255,255,0.15)'
  if (!classes || classes.length === 0) return DEFAULT_CLASS_COLORS[0]

  for (let i = 0; i < classes.length; i += 1) {
    const c = classes[i]
    if (i === classes.length - 1) {
      if (value >= c.min && value <= c.max) return c.color
    } else if (value >= c.min && value < c.max) {
      return c.color
    }
  }
  return classes[classes.length - 1].color
}

export function formatRange(min, max, digits = 4) {
  const f = (v) => {
    if (!Number.isFinite(v)) return '-'
    if (v === -Infinity) return '-∞'
    if (v === Infinity) return '∞'
    // Avoid scientific notation for small numbers, but keep precision
    if (Math.abs(v) < 1e-6) return '0' 
    return Number(v.toFixed(digits)).toString()
  }
  return `${f(min)} ~ ${f(max)}`
}

