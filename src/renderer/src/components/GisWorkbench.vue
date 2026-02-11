<template>
  <div class="workbench-shell">
    <!-- 地图背景层 -->
    <main class="map-view">
      <div class="map-view__canvas" ref="viewerContainer"></div>
      <div class="map-view__overlay">
        <div class="export-north-arrow" :style="{ transform: `rotate(${northArrowDeg}deg)` }">
          <div class="export-north-arrow__n">N</div>
          <div class="export-north-arrow__arrow"></div>
        </div>

        <div v-if="scaleBar.visible" class="export-scale-bar">
          <div class="export-scale-bar__ticks" :style="{ width: scaleBar.px + 'px' }">
            <span class="tick-label">0</span>
            <span class="tick-label">{{ scaleBar.midLabel }}</span>
            <span class="tick-label">{{ scaleBar.endLabel }}</span>
          </div>
          <div class="export-scale-bar__bar" :style="{ width: scaleBar.px + 'px' }">
            <div class="bar-seg bar-seg--left" :style="{ width: scaleBar.px / 2 + 'px' }"></div>
            <div class="bar-seg bar-seg--right" :style="{ width: scaleBar.px / 2 + 'px' }"></div>
          </div>
        </div>
      </div>
    </main>

    <!-- 顶部导航栏 -->
    <header class="top-nav" v-if="!exporting">
      <div class="brand-group">
        <div class="logo-icon">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
            <circle cx="12" cy="10" r="3" />
          </svg>
        </div>
        <div class="brand-text">
          <div class="brand-text__main">公式驱动 GIS</div>
          <div class="brand-text__sub">SPATIAL ANALYTICS</div>
        </div>
      </div>
      <div class="action-group">
        <button class="ui-btn ui-btn--primary" @click="recalculateAndRender">
          <span class="icon">▶</span>
          <span>计算并更新</span>
        </button>
        <button class="ui-btn ui-btn--glass" :disabled="exporting" @click="exportAtlasMap">
          <span class="icon">🌏</span>
          <span>专业出图</span>
        </button>
        <button class="ui-btn ui-btn--glass" :disabled="exporting" @click="exportPng">
          <span class="icon">↓</span>
          <span>导出为图片</span>
        </button>
      </div>
    </header>

    <!-- 侧边栏展开按钮 -->
    <transition name="fade-scale">
      <button 
        v-if="!isSidebarOpen && !exporting" 
        class="sidebar-trigger" 
        @click="isSidebarOpen = true"
        title="展开侧边栏"
      >
        <svg viewBox="0 0 24 24" width="20" height="20" stroke="currentColor" stroke-width="2" fill="none">
          <polyline points="9 18 15 12 9 6"></polyline>
        </svg>
      </button>
    </transition>

    <!-- 左侧控制面板 -->
    <transition name="slide-left">
      <aside class="control-panel" v-if="isSidebarOpen && !exporting">
        <div class="panel-header">
          <span class="panel-title">控制面板</span>
          <button class="icon-btn" @click="isSidebarOpen = false" title="收起">
            <svg viewBox="0 0 24 24" width="18" height="18" stroke="currentColor" stroke-width="2" fill="none">
              <polyline points="15 18 9 12 15 6"></polyline>
            </svg>
          </button>
        </div>
        
        <div class="panel-body custom-scrollbar">
          <!-- 数据源卡片 -->
          <section class="ui-card">
            <div class="ui-card__header">
              <div class="ui-card__title">
                <span class="status-dot status-dot--blue"></span>
                数据源
              </div>
              <div class="ui-card__actions">
                <label class="link-btn upload-wrapper">
                  导入
                  <input type="file" accept=".xlsx, .xls" @change="handleDataUpload" hidden />
                </label>
                <button class="link-btn" @click="loadSample">示例</button>
                <button class="link-btn" @click="formatJson">格式化</button>
              </div>
            </div>
            <div class="ui-card__content">
              <div class="editor-wrapper">
                <textarea v-model="jsonText" class="code-editor" spellcheck="false" placeholder="JSON 数据..."></textarea>
              </div>
              <div class="helper-text">{{ jsonHint }}</div>
            </div>
          </section>

          <!-- 可视化设置 -->
          <section class="ui-card">
            <div class="ui-card__header">
              <div class="ui-card__title">
                <span class="status-dot status-dot--cyan"></span>
                可视化设置
              </div>
            </div>
            <div class="ui-card__content">
              <label class="ui-checkbox">
                <input type="checkbox" v-model="showInterpolation">
                <span class="checkmark"></span>
                <span class="label-text">启用空间插值 (热力图)</span>
              </label>
            </div>
          </section>

          <!-- 全局常量 -->
          <section class="ui-card">
            <div class="ui-card__header">
              <div class="ui-card__title">
                <span class="status-dot status-dot--purple"></span>
                行政区划 (Atlas)
              </div>
            </div>
            <div class="ui-card__content">
              <div class="form-row">
                 <input type="text" v-model="adminRegionQuery" class="ui-input" placeholder="输入省/市/区县名称..." @keyup.enter="fetchAdminBoundary">
                 <button class="ui-btn ui-btn--sm ui-btn--primary" :disabled="fetchingBoundary" @click="fetchAdminBoundary">
                   {{ fetchingBoundary ? '查询中...' : '获取边界' }}
                 </button>
                 <button class="ui-btn ui-btn--sm ui-btn--glass" :disabled="fetchingBoundary || inferringBoundary || !computedPoints.length" @click="inferAdminBoundaryFromPoints">
                   {{ inferringBoundary ? '推断中...' : '自动推断' }}
                 </button>
              </div>
              <div v-if="adminBoundaryError" class="ui-alert ui-alert--error mt-2">{{ adminBoundaryError }}</div>
              <div v-if="adminBoundaryName" class="ui-alert ui-alert--success mt-2">
                 已加载: {{ adminBoundaryName }}
                 <button class="link-btn link-btn--xs" @click="clearAdminBoundary">清除</button>
              </div>
            </div>
          </section>

          <!-- 全局常量 (背景值) -->
          <section class="ui-card">
            <div class="ui-card__header">
              <div class="ui-card__title">
                <span class="status-dot status-dot--purple"></span>
                全局常量 (背景值)
              </div>
              <div class="ui-card__actions">
                <label class="link-btn upload-wrapper">
                  导入
                  <input type="file" accept=".xlsx, .xls" @change="handleBackgroundUpload" hidden />
                </label>
              </div>
            </div>
            <div class="ui-card__content">
              <div class="editor-wrapper">
                <textarea v-model="bgGlobalsText" class="code-editor code-editor--sm" spellcheck="false" placeholder='{ "Al_bg": 8000, "Ni_bg": 40 }'></textarea>
              </div>
            </div>
          </section>

          <!-- 计算公式 -->
          <section class="ui-card">
            <div class="ui-card__header">
              <div class="ui-card__title">
                <span class="status-dot status-dot--green"></span>
                计算公式
              </div>
              <div class="ui-card__actions">
                 <button class="link-btn" @click="showFormulaBuilder = !showFormulaBuilder">
                  {{ showFormulaBuilder ? '隐藏生成器' : '打开生成器' }}
                </button>
              </div>
            </div>
            
            <div class="ui-card__content">
              <div class="mode-switch">
                <button class="switch-item" :class="{active: formulaMode==='EF'}" @click="formulaMode='EF'">EF (富集因子)</button>
                <button class="switch-item" :class="{active: formulaMode==='RI'}" @click="formulaMode='RI'">RI (潜在生态风险)</button>
              </div>

              <transition name="expand">
                <div v-if="showFormulaBuilder" class="formula-builder">
                   <!-- EF Mode -->
                   <template v-if="formulaMode === 'EF'">
                     <div class="form-row">
                       <label>目标 ($C_i$)</label>
                       <div class="select-wrapper">
                         <select v-model="fbTarget" class="ui-select">
                           <option v-for="f in dataFields" :key="f" :value="f">{{ f }}</option>
                         </select>
                       </div>
                     </div>
                     <div class="form-row">
                       <label>参考 ($C_n$)</label>
                       <div class="select-wrapper">
                         <select v-model="fbRef" class="ui-select">
                           <option v-for="f in availableElements" :key="f" :value="f">{{ f }}</option>
                         </select>
                       </div>
                     </div>
                     <button class="ui-btn ui-btn--xs ui-btn--primary ui-btn--full" :disabled="!fbTarget || !fbRef" @click="applyEfFormula">
                       生成 EF 公式
                     </button>
                   </template>
      
                   <!-- RI Mode -->
                   <template v-if="formulaMode === 'RI'">
                     <div class="builder-header">
                       <span>选择重金属元素</span>
                       <label class="link-btn upload-wrapper">
                         导入毒性因子
                         <input type="file" accept=".xlsx, .xls" @change="handleTrUpload" hidden />
                       </label>
                     </div>
                     <div class="checkbox-grid custom-scrollbar">
                        <label v-for="el in availableRiElements" :key="el.key" class="ui-checkbox ui-checkbox--sm">
                           <input type="checkbox" :value="el.name" v-model="riSelectedElements">
                           <span class="checkmark"></span>
                           <span class="label-text">{{ el.name }} <span class="sub-info">(Tr={{ el.tr }})</span></span>
                        </label>
                     </div>
                     <div v-if="trGlobalsText && trGlobalsText !== '{}'" class="tr-viewer">
                       <div class="tr-label">当前毒性因子数据:</div>
                       <textarea v-model="trGlobalsText" class="code-editor code-editor--xs" readonly></textarea>
                     </div>
                     <div v-if="!availableRiElements.length" class="empty-state">
                       未检测到可用元素（需有_bg背景值）
                     </div>
                     <button class="ui-btn ui-btn--xs ui-btn--primary ui-btn--full" :disabled="!riSelectedElements.length" @click="applyRiFormula">
                       生成 RI 公式
                     </button>
                   </template>
                </div>
              </transition>
  
              <div class="formula-editor-box">
                <div class="formula-preview" v-html="formulaPreviewHtml"></div>
                <textarea v-model="formula" class="code-editor code-editor--formula" spellcheck="false" placeholder="输入 MathJS 公式..."></textarea>
                <div class="meta-info">
                  <span class="meta-label">可用字段:</span>
                  <span class="meta-value">{{ availableFieldsText }}</span>
                </div>
              </div>
              <div v-if="formulaError" class="ui-alert ui-alert--error">{{ formulaError }}</div>
            </div>
          </section>

          <!-- 计算状态 -->
          <section class="ui-card">
            <div class="ui-card__header">
              <div class="ui-card__title">
                <span class="status-dot status-dot--orange"></span>
                计算状态
              </div>
            </div>
            <div class="ui-card__content">
              <div class="stats-matrix">
                <div class="matrix-item">
                  <div class="matrix-label">点数</div>
                  <div class="matrix-value">{{ stats.pointCount }}</div>
                </div>
                <div class="matrix-item">
                  <div class="matrix-label">有效值</div>
                  <div class="matrix-value">{{ stats.valueCount }}</div>
                </div>
                <div class="matrix-item">
                  <div class="matrix-label">最小值</div>
                  <div class="matrix-value">{{ formatValue(stats.min) }}</div>
                </div>
                <div class="matrix-item">
                  <div class="matrix-label">最大值</div>
                  <div class="matrix-value">{{ formatValue(stats.max) }}</div>
                </div>
              </div>
              
              <div v-if="calcErrors.length" class="log-panel">
                <div class="log-panel__header">错误日志 ({{ calcErrors.length }})</div>
                <div class="log-panel__body custom-scrollbar">
                  <div v-for="(e, idx) in calcErrors.slice(0, 8)" :key="idx" class="log-item">
                    <span class="log-id">{{ e.id ?? '-' }}</span>
                    <span class="log-msg">{{ e.message }}</span>
                  </div>
                </div>
              </div>
            </div>
          </section>

          <!-- 历史记录 -->
          <section class="ui-card">
            <div class="ui-card__header">
              <div class="ui-card__title">历史记录</div>
              <div class="ui-card__actions">
                <button class="link-btn" @click="clearHistory">清空</button>
              </div>
            </div>
            <div class="ui-card__content">
              <div class="history-list custom-scrollbar">
                 <div v-if="history.length === 0" class="empty-hint">暂无记录</div>
                 <div v-else v-for="item in history" :key="item.id" class="history-item" @click="restoreHistory(item)">
                    <div class="history-item__top">
                      <span class="mode-tag" :class="item.formulaMode === 'RI' ? 'mode-tag--green' : 'mode-tag--blue'">
                        {{ item.formulaMode || 'EF' }}
                      </span>
                      <span class="timestamp">{{ item.timestamp }}</span>
                    </div>
                    <div class="history-item__formula" :title="item.formula">{{ item.formula }}</div>
                    <div class="history-item__bottom" v-if="item.stats">
                      {{ item.stats.pointCount }}点 / Max: {{ item.stats.max }}
                    </div>
                 </div>
              </div>
            </div>
          </section>
          
          <div class="panel-footer">
              <div class="copyright">GIS Workbench v1.0</div>
          </div>
        </div>
      </aside>
    </transition>

    <!-- 导出模式下的图例 (打印用) -->
    <div class="export-legend-print" v-if="exporting && classes.length" :style="exportLegendStyle">
      <div class="legend-title">
        {{ getExportTitle() }}
      </div>
      <div class="legend-body">
        <!-- 统一垂直柱状图图例 -->
        <div class="vertical-legend">
           <div class="legend-val top">{{ formatValue(stats.max) }}</div>
           
           <div class="legend-bar">
             <div 
               v-for="(c, idx) in [...classes].reverse()" 
               :key="idx" 
               class="legend-block"
               :style="{ background: c.color }"
             >
               <!-- 离散图例显示等级标签 -->
               <span v-if="c.label" class="block-label">{{ c.label }}</span>
             </div>
           </div>
           
           <div class="legend-val bottom">{{ formatValue(stats.min) }}</div>
        </div>
      </div>
    </div>

    <!-- 悬浮图例 (交互用) -->
    <transition name="fade">
      <div class="floating-panel legend-panel" v-if="classes.length && !exporting">
        <div class="floating-panel__header" @click="isLegendOpen = !isLegendOpen">
          <div class="panel-title">图例分布</div>
          <button class="icon-btn icon-btn--xs">
            <svg :class="{ 'rotate-180': !isLegendOpen }" viewBox="0 0 24 24" width="16" height="16" stroke="currentColor" stroke-width="2" fill="none">
              <polyline points="6 9 12 15 18 9"></polyline>
            </svg>
          </button>
        </div>
        <div class="floating-panel__content" v-show="isLegendOpen">
          <div class="legend-subtitle" v-if="classes[0].label">
             <span v-if="formulaMode==='EF'">
               {{ fbTarget ? `${fbTarget} 富集程度` : '富集程度等级' }}
             </span>
             <span v-else-if="formulaMode==='RI'">风险程度</span>
             <span v-else>等级</span>
          </div>
          <div class="legend-list">
            <div v-for="(c, idx) in classes" :key="idx" class="legend-row">
              <div class="color-swatch" :style="{ background: c.color }"></div>
              <div class="legend-info">
                 <div class="range-text" v-if="classes[0].label">{{ c.label }}</div>
                 <div class="value-text">{{ formatRange(c.min, c.max) }}</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </transition>

    <!-- 数据预览悬浮窗 -->
    <transition name="fade">
      <div class="floating-panel table-panel" v-if="computedPoints.length && !exporting">
        <div class="floating-panel__header" @click="isTableOpen = !isTableOpen">
          <div class="panel-title">数据预览 ({{ computedPoints.length }})</div>
          <button class="icon-btn icon-btn--xs">
            <svg :class="{ 'rotate-180': !isTableOpen }" viewBox="0 0 24 24" width="16" height="16" stroke="currentColor" stroke-width="2" fill="none">
              <polyline points="6 9 12 15 18 9"></polyline>
            </svg>
          </button>
        </div>
        <div class="floating-panel__content" v-show="isTableOpen">
          <div class="data-table-wrapper custom-scrollbar">
            <table class="data-table">
              <thead>
                <tr>
                  <th>ID</th>
                  <th class="text-right">Result</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="p in previewRows" :key="p.id">
                  <td class="col-id">{{ p.id }}</td>
                  <td class="col-val">{{ formatValue(p.value) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </transition>

    <!-- 截图裁剪框与控制栏 -->
    <div v-if="exporting" class="crop-layer">
      <!-- 裁剪框 -->
      <div 
        class="crop-box" 
        :style="{ left: cropRect.x + 'px', top: cropRect.y + 'px', width: cropRect.width + 'px', height: cropRect.height + 'px' }"
        @mousedown.self="startMove"
      >
        <!-- 尺寸显示 -->
        <div class="size-label">{{ Math.round(cropRect.width) }} x {{ Math.round(cropRect.height) }}</div>
        
        <!-- 拖拽手柄 -->
        <div class="handle handle-nw" @mousedown.stop="startResize('nw', $event)"></div>
        <div class="handle handle-ne" @mousedown.stop="startResize('ne', $event)"></div>
        <div class="handle handle-sw" @mousedown.stop="startResize('sw', $event)"></div>
        <div class="handle handle-se" @mousedown.stop="startResize('se', $event)"></div>
      </div>

      <!-- 操作按钮 -->
      <div class="export-controls">
        <div class="control-tip">拖拽调整导出区域</div>
        <div class="btn-group">
          <button class="ui-btn ui-btn--primary" @click="confirmExport">
            <span class="icon">✓</span> 确认导出
          </button>
          <button class="ui-btn ui-btn--glass" @click="cancelExport">
            <span class="icon">✕</span> 取消
          </button>
        </div>
      </div>
    </div>

  </div>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { Cartesian2, Cartesian3, Color, EllipsoidGeodesic, Math as CesiumMath, Rectangle, SceneTransforms, SingleTileImageryProvider, UrlTemplateImageryProvider, Viewer, ImageMaterialProperty, PolygonHierarchy } from 'cesium'
import * as XLSX from 'xlsx'
import katex from 'katex'
import 'katex/dist/katex.min.css'
import { buildEqualIntervalClasses, computeStats, formatRange, getColorForValue, getManualClasses } from '../lib/classify'
import { buildFormulaEvaluator, toTex } from '../lib/formulaEngine'
import { computeConvexHull, computeIDW, generateHeatmapCanvas, smoothPolygon } from '../lib/spatialAnalysis'

// UI State
const isSidebarOpen = ref(true)
const isLegendOpen = ref(true)
const isTableOpen = ref(true)
const showInterpolation = ref(true)

const DEFAULT_JSON = JSON.stringify(
  {
    points: [
      { id: 'S1', lng: 107.12, lat: 26.45, data: { Ni: 42.18, Zn: 97.92, Cd: 0.12, Pb: 23.06, Cu: 47.33, As: 4.64, Al: 5000 } },
      { id: 'S2', lng: 107.2, lat: 26.5, data: { Ni: 19.91, Zn: 57.56, Cd: 0.10, Pb: 24.02, Cu: 16.19, As: 8.55, Al: 5200 } },
      { id: 'S3', lng: 107.05, lat: 26.42, data: { Ni: 17.78, Zn: 63.49, Cd: 0.09, Pb: 32.79, Cu: 14.34, As: 18.64, Al: 4800 } }
    ]
  },
  null,
  2
)

const DEFAULT_GLOBALS = JSON.stringify({
  Al_bg: 8000,
  Ni_bg: 30,
  Zn_bg: 60,
  Cd_bg: 0.08
}, null, 2)

const jsonText = ref(DEFAULT_JSON)
const bgGlobalsText = ref(DEFAULT_GLOBALS)
const trGlobalsText = ref('{}')
const formula = ref('(Ni / Al) / (Ni_bg / Al_bg)')
const formulaPreviewHtml = ref('')
const viewerContainer = ref(null)
const exporting = ref(false)
const cropRect = ref({ x: 0, y: 0, width: 0, height: 0 })
const isResizing = ref(false)
const isMoving = ref(false)
const resizeHandle = ref('')
const startPos = ref({ x: 0, y: 0 })
const startRect = ref({ x: 0, y: 0, width: 0, height: 0 })

// Admin Boundary State
const adminRegionQuery = ref('')
const fetchingBoundary = ref(false)
const inferringBoundary = ref(false)
const adminBoundaryError = ref('')
const adminBoundaryName = ref('')
const adminBoundaryGeoJSON = ref(null)
const adminBoundaryEntityIds = ref([])

const northArrowDeg = ref(0)
const scaleBar = ref({ visible: false, px: 120, midLabel: '', endLabel: '' })

// Formula Builder State
const showFormulaBuilder = ref(false)
const fbTarget = ref('')
const fbRef = ref('')

// 新增 RI 公式相关状态
const formulaMode = ref('EF') // 'EF' | 'RI'
const riSelectedElements = ref([])
const history = ref([])
const exportLegendStyle = ref({})

const niceScaleLengthMeters = (meters) => {
  if (!Number.isFinite(meters) || meters <= 0) return 0
  const pow = Math.pow(10, Math.floor(Math.log10(meters)))
  const n = meters / pow
  const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10
  return step * pow
}

const updateNorthAndScale = () => {
  if (!viewer) return
  northArrowDeg.value = -CesiumMath.toDegrees(viewer.camera.heading)

  const canvas = viewer.scene.canvas
  const w = canvas.clientWidth
  const h = canvas.clientHeight
  if (!w || !h) return

  const barBasePx = 160
  const y = h - 40
  const x1 = w / 2 - barBasePx / 2
  const x2 = w / 2 + barBasePx / 2

  const p1 = viewer.camera.pickEllipsoid(new Cartesian2(x1, y), viewer.scene.globe.ellipsoid)
  const p2 = viewer.camera.pickEllipsoid(new Cartesian2(x2, y), viewer.scene.globe.ellipsoid)
  if (!p1 || !p2) {
    scaleBar.value = { visible: false, px: barBasePx, midLabel: '', endLabel: '' }
    return
  }

  const c1 = viewer.scene.globe.ellipsoid.cartesianToCartographic(p1)
  const c2 = viewer.scene.globe.ellipsoid.cartesianToCartographic(p2)
  const geodesic = new EllipsoidGeodesic(c1, c2)
  const meters = geodesic.surfaceDistance
  const niceMeters = niceScaleLengthMeters(meters)
  if (!niceMeters) {
    scaleBar.value = { visible: false, px: barBasePx, midLabel: '', endLabel: '' }
    return
  }

  const px = Math.max(80, Math.min(220, Math.round((barBasePx * niceMeters) / meters)))
  const mid = niceMeters / 2
  const formatDist = (m) => {
    if (m >= 1000) return `${Math.round(m / 1000)}km`
    return `${Math.round(m)}m`
  }

  scaleBar.value = {
    visible: true,
    px,
    midLabel: formatDist(mid),
    endLabel: formatDist(niceMeters)
  }
}

const adminGeoCache = new Map()

const sanitizeFileUrl = (url) => {
  if (!url) return ''
  return String(url).trim().replace(/[.\u3002]+$/, '')
}

const readGeoJsonFromFileUrl = async (fileUrl) => {
  const cleanUrl = sanitizeFileUrl(fileUrl)
  if (!cleanUrl) throw new Error('fileUrl 为空')
  // @ts-ignore
  const readRes = await window.api.callTool('FileUrlContentReader', { fileUrl: cleanUrl })
  if (!readRes?.success) throw new Error(readRes?.error || '读取边界文件失败')

  const readText = readRes?.result?.content?.find((c) => c.type === 'text')?.text
  if (!readText) throw new Error('读取边界文件返回为空')

  const readObj = JSON.parse(readText)
  const content = readObj?.content
  if (!content) throw new Error('边界文件内容为空')
  return JSON.parse(content)
}

const pointInRing = (lng, lat, ring) => {
  if (!Array.isArray(ring) || ring.length < 3) return false
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0]
    const yi = ring[i][1]
    const xj = ring[j][0]
    const yj = ring[j][1]
    const intersect = yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi + 0.0) + xi
    if (intersect) inside = !inside
  }
  return inside
}

const pointInPolygonCoords = (lng, lat, polygonCoords) => {
  if (!Array.isArray(polygonCoords) || polygonCoords.length === 0) return false
  const outer = polygonCoords[0]
  if (!pointInRing(lng, lat, outer)) return false
  for (let i = 1; i < polygonCoords.length; i++) {
    if (pointInRing(lng, lat, polygonCoords[i])) return false
  }
  return true
}

const pointInGeometry = (lng, lat, geom) => {
  if (!geom) return false
  if (geom.type === 'Polygon') return pointInPolygonCoords(lng, lat, geom.coordinates)
  if (geom.type === 'MultiPolygon') {
    for (const poly of geom.coordinates || []) {
      if (pointInPolygonCoords(lng, lat, poly)) return true
    }
    return false
  }
  return false
}

const geometryBounds = (geom) => {
  let minLng = Infinity
  let minLat = Infinity
  let maxLng = -Infinity
  let maxLat = -Infinity

  const walk = (coords) => {
    if (!coords) return
    if (typeof coords[0] === 'number') {
      const lng = coords[0]
      const lat = coords[1]
      if (Number.isFinite(lng) && Number.isFinite(lat)) {
        minLng = Math.min(minLng, lng)
        minLat = Math.min(minLat, lat)
        maxLng = Math.max(maxLng, lng)
        maxLat = Math.max(maxLat, lat)
      }
      return
    }
    if (Array.isArray(coords)) coords.forEach(walk)
  }

  walk(geom.coordinates)
  if (minLng === Infinity) return null
  return { minLng, minLat, maxLng, maxLat }
}

const fetchGeoJsonByAdcodes = async (adcodes) => {
  if (adminGeoCache.has(adcodes)) return adminGeoCache.get(adcodes)
  // @ts-ignore
  const geoRes = await window.api.callTool('AdcodeToGeojson', { adcodes })
  if (!geoRes?.success) throw new Error(geoRes?.error || '获取边界失败')
  const geoText = geoRes?.result?.content?.find((c) => c.type === 'text')?.text
  if (!geoText) throw new Error('边界数据返回为空')
  const geoObj = JSON.parse(geoText)
  if (geoObj?.isError) throw new Error(geoObj?.message || '获取边界失败')

  let geojson = null
  const fileUrl = geoObj?.data?.fileUrl

  if (fileUrl) {
    geojson = await readGeoJsonFromFileUrl(fileUrl)
  } else if (geoObj?.type) {
    geojson = geoObj
  } else if (geoObj?.data?.type) {
    geojson = geoObj.data
  }

  if (!geojson) throw new Error('边界数据格式不支持')
  adminGeoCache.set(adcodes, geojson)
  return geojson
}

const findContainingFeature = (lng, lat, fc, precomputed) => {
  const list = precomputed || (fc?.features || []).map((f) => ({
    feature: f,
    bbox: geometryBounds(f.geometry),
    adcode: f?.properties?.adcode,
    name: f?.properties?.name
  }))

  for (const item of list) {
    const b = item.bbox
    if (!b) continue
    if (lng < b.minLng || lng > b.maxLng || lat < b.minLat || lat > b.maxLat) continue
    if (pointInGeometry(lng, lat, item.feature.geometry)) return item
  }
  return null
}

const allSame = (arr) => {
  if (!arr.length) return false
  const first = arr[0]
  if (first == null) return false
  return arr.every((x) => x === first)
}

const inferAdminBoundaryFromPoints = async () => {
  if (!computedPoints.value.length) return
  inferringBoundary.value = true
  adminBoundaryError.value = ''

  try {
    const points = computedPoints.value.slice(0, 80)
    const provinces = await fetchGeoJsonByAdcodes('100000_full')
    const provinceIndex = (provinces.features || []).map((f) => ({
      feature: f,
      bbox: geometryBounds(f.geometry),
      adcode: f?.properties?.adcode,
      name: f?.properties?.name
    }))

    const provinceHits = points.map((p) => findContainingFeature(p.lng, p.lat, provinces, provinceIndex))
    if (provinceHits.some((x) => !x?.adcode)) throw new Error('无法推断省级行政区（点位可能不在中国范围或坐标异常）')
    const provinceAdcodes = provinceHits.map((x) => x.adcode)
    if (!allSame(provinceAdcodes)) throw new Error('点位跨省，无法用单一省/市/县边界包含全部点位')
    const provinceAdcode = String(provinceAdcodes[0])
    const provinceName = provinceHits[0].name

    const cities = await fetchGeoJsonByAdcodes(`${provinceAdcode}_full`)
    const cityIndex = (cities.features || []).map((f) => ({
      feature: f,
      bbox: geometryBounds(f.geometry),
      adcode: f?.properties?.adcode,
      name: f?.properties?.name
    }))
    const cityHits = points.map((p) => findContainingFeature(p.lng, p.lat, cities, cityIndex))
    const cityAdcodes = cityHits.map((x) => x?.adcode).filter((x) => x != null)
    if (!cityAdcodes.length) {
      const finalGeo = await fetchGeoJsonByAdcodes(provinceAdcode)
      adminBoundaryName.value = provinceName
      adminBoundaryGeoJSON.value = finalGeo
      renderAdminBoundaryOnMap(finalGeo)
      return
    }
    if (!allSame(cityAdcodes)) {
      const finalGeo = await fetchGeoJsonByAdcodes(provinceAdcode)
      adminBoundaryName.value = provinceName
      adminBoundaryGeoJSON.value = finalGeo
      renderAdminBoundaryOnMap(finalGeo)
      return
    }

    const cityAdcode = String(cityAdcodes[0])
    const anyCityHit = cityHits.find((x) => x?.adcode === cityAdcodes[0])
    const cityName = anyCityHit?.name || provinceName

    const districts = await fetchGeoJsonByAdcodes(`${cityAdcode}_full`)
    const districtIndex = (districts.features || []).map((f) => ({
      feature: f,
      bbox: geometryBounds(f.geometry),
      adcode: f?.properties?.adcode,
      name: f?.properties?.name
    }))
    const districtHits = points.map((p) => findContainingFeature(p.lng, p.lat, districts, districtIndex))
    const districtAdcodes = districtHits.map((x) => x?.adcode).filter((x) => x != null)

    let finalAdcode = cityAdcode
    let finalName = cityName

    if (districtAdcodes.length && allSame(districtAdcodes)) {
      finalAdcode = String(districtAdcodes[0])
      const anyDistrictHit = districtHits.find((x) => x?.adcode === districtAdcodes[0])
      finalName = anyDistrictHit?.name || cityName
    }

    const finalGeo = await fetchGeoJsonByAdcodes(finalAdcode)
    adminBoundaryName.value = finalName
    adminBoundaryGeoJSON.value = finalGeo
    renderAdminBoundaryOnMap(finalGeo)
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    adminBoundaryError.value = msg
  } finally {
    inferringBoundary.value = false
  }
}

const clearAdminBoundaryEntities = () => {
  if (!viewer) return
  for (const id of adminBoundaryEntityIds.value) {
    try {
      viewer.entities.removeById(id)
    } catch (e) {}
  }
  adminBoundaryEntityIds.value = []
}

const getGeoJsonBounds = (geojson) => {
  let minLng = Infinity
  let minLat = Infinity
  let maxLng = -Infinity
  let maxLat = -Infinity

  const walk = (coords) => {
    if (!coords) return
    if (typeof coords[0] === 'number') {
      const lng = coords[0]
      const lat = coords[1]
      if (Number.isFinite(lng) && Number.isFinite(lat)) {
        minLng = Math.min(minLng, lng)
        minLat = Math.min(minLat, lat)
        maxLng = Math.max(maxLng, lng)
        maxLat = Math.max(maxLat, lat)
      }
      return
    }
    if (Array.isArray(coords)) coords.forEach(walk)
  }

  if (geojson?.type === 'FeatureCollection' && Array.isArray(geojson.features)) {
    geojson.features.forEach((f) => walk(f?.geometry?.coordinates))
  } else if (geojson?.type === 'Feature') {
    walk(geojson?.geometry?.coordinates)
  } else {
    walk(geojson?.coordinates)
  }

  if (minLng === Infinity) return null
  return { minLng, minLat, maxLng, maxLat }
}

const renderAdminBoundaryOnMap = (geojson) => {
  if (!viewer || !geojson) return
  clearAdminBoundaryEntities()

  const addRing = (ring, colorCss) => {
    if (!Array.isArray(ring) || ring.length < 3) return
    const flat = []
    for (const p of ring) {
      if (!p || p.length < 2) continue
      flat.push(p[0], p[1])
    }
    if (flat.length < 6) return
    const id = `admin_boundary_${Date.now()}_${Math.random().toString(16).slice(2)}`
    viewer.entities.add({
      id,
      polyline: {
        positions: Cartesian3.fromDegreesArray(flat),
        width: 2,
        material: Color.fromCssColorString(colorCss).withAlpha(0.9)
      }
    })
    adminBoundaryEntityIds.value.push(id)
  }

  const handleGeom = (geom) => {
    if (!geom) return
    if (geom.type === 'Polygon') {
      const outer = geom.coordinates?.[0]
      addRing(outer, '#ff003c')
    } else if (geom.type === 'MultiPolygon') {
      for (const poly of geom.coordinates || []) {
        const outer = poly?.[0]
        addRing(outer, '#ff003c')
      }
    }
  }

  if (geojson.type === 'FeatureCollection') {
    for (const f of geojson.features || []) handleGeom(f?.geometry)
  } else if (geojson.type === 'Feature') {
    handleGeom(geojson.geometry)
  } else {
    handleGeom(geojson)
  }

  const b = getGeoJsonBounds(geojson)
  if (b) {
    const padLng = Math.max(0.01, (b.maxLng - b.minLng) * 0.15)
    const padLat = Math.max(0.01, (b.maxLat - b.minLat) * 0.15)
    const rect = Rectangle.fromDegrees(b.minLng - padLng, b.minLat - padLat, b.maxLng + padLng, b.maxLat + padLat)
    viewer.camera.flyTo({ destination: rect, duration: 0.9 })
  }
}

const fetchAdminBoundary = async () => {
  if (!adminRegionQuery.value.trim()) return
  adminBoundaryError.value = ''
  fetchingBoundary.value = true

  try {
    // @ts-ignore
    const lookupRes = await window.api.callTool('LexicalAdminLookup', { query: adminRegionQuery.value })
    if (!lookupRes?.success) throw new Error(lookupRes?.error || '查询行政区划失败')

    const lookupText = lookupRes?.result?.content?.find((c) => c.type === 'text')?.text
    if (!lookupText) throw new Error('行政区划查询返回为空')
    const lookupObj = JSON.parse(lookupText)
    const info = Array.isArray(lookupObj) ? lookupObj[0] : lookupObj
    if (!info?.adcode) throw new Error('未获取到 adcode')
    const resolvedName = info?.name || adminRegionQuery.value

    // @ts-ignore
    const geoRes = await window.api.callTool('AdcodeToGeojson', { adcodes: String(info.adcode) })
    if (!geoRes?.success) throw new Error(geoRes?.error || '获取边界失败')

    const geoText = geoRes?.result?.content?.find((c) => c.type === 'text')?.text
    if (!geoText) throw new Error('边界数据返回为空')
    const geoObj = JSON.parse(geoText)
    if (geoObj?.isError) throw new Error(geoObj?.message || '获取边界失败')

    let geojson = null
    const fileUrl = geoObj?.data?.fileUrl

    if (fileUrl) {
      geojson = await readGeoJsonFromFileUrl(fileUrl)
    } else if (geoObj?.type) {
      geojson = geoObj
    } else if (geoObj?.data?.type) {
      geojson = geoObj.data
    }

    if (!geojson) throw new Error('边界数据格式不支持')

    adminBoundaryName.value = resolvedName
    adminBoundaryGeoJSON.value = geojson
    renderAdminBoundaryOnMap(geojson)
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    adminBoundaryError.value = msg
  } finally {
    fetchingBoundary.value = false
  }
}

const clearAdminBoundary = () => {
  adminBoundaryName.value = ''
  adminBoundaryGeoJSON.value = null
  adminBoundaryError.value = ''
  adminRegionQuery.value = ''
  clearAdminBoundaryEntities()
}

const exportAtlasMap = async () => {
  await exportPng()
}

const TOXICITY_FACTORS = {
  Pb: 5, Cd: 30, Cr: 2, As: 10, Hg: 40, Ni: 5, Mn: 1, Cu: 5, Zn: 1
}

// 可用元素：基于背景值文件（全局变量）中存在的元素 (_bg 结尾)
const availableElements = computed(() => {
  let globals = {}
  try {
    globals = JSON.parse(bgGlobalsText.value || '{}')
  } catch (e) {
    return []
  }
  
  const bgElements = new Set()
  
  // 遍历所有全局变量，寻找以 _bg 结尾的键
  for (const key of Object.keys(globals)) {
    if (key.endsWith('_bg')) {
       bgElements.add(key)
    }
  }
  
  return Array.from(bgElements).sort()
})

// RI模式下的可用元素列表（带毒性因子）
const availableRiElements = computed(() => {
  let globals = {}
  let trGlobals = {}
  try {
    // 毒性因子可能来自导入的文件，也可能使用默认
    trGlobals = JSON.parse(trGlobalsText.value || '{}')
  } catch (e) {
    // ignore
  }

  return availableElements.value.map(f => {
    const name = f.replace('_bg', '')
    let tr = '?'
    let hasCustomTr = false
    
    // Check for custom toxicity factor in trGlobals
    if (trGlobals[`${name}_tr`] !== undefined) {
      tr = trGlobals[`${name}_tr`]
      hasCustomTr = true
    } else if (TOXICITY_FACTORS[name] !== undefined) {
      tr = TOXICITY_FACTORS[name]
    }

    return {
      name: name,
      key: f,
      tr: tr,
      hasCustomTr
    }
  }).filter(item => {
    // 必须有毒性因子 (tr !== '?')
    // 且必须在数据源中存在 (dataFields.includes)，否则公式生成后计算会找不到变量
    return item.tr !== '?' && dataFields.value.includes(item.name)
  })
})

let viewer = null

const computedPoints = ref([])
const calcErrors = ref([])
const classes = ref([])
const formulaError = ref('')

const jsonHint = computed(() => {
  return '要求：{ "points": [ { id,lng,lat,data:{...} } ] }'
})

const dataFields = computed(() => {
  const keys = new Set()
  for (const p of computedPoints.value) {
    const data = p?.data
    if (!data || typeof data !== 'object') continue
    for (const k of Object.keys(data)) keys.add(k)
  }
  return Array.from(keys).sort()
})

const availableFieldsText = computed(() => {
  const keys = new Set(dataFields.value)
  // Add global fields
  try {
    const bgGlobals = JSON.parse(bgGlobalsText.value || '{}')
    for (const k of Object.keys(bgGlobals)) keys.add(k)
    const trGlobals = JSON.parse(trGlobalsText.value || '{}')
    for (const k of Object.keys(trGlobals)) keys.add(k)
  } catch (e) {}
  
  return keys.size ? Array.from(keys).sort().join(' / ') : '-'
})

const stats = computed(() => {
  const values = computedPoints.value.map((p) => p.value)
  const { count, min, max } = computeStats(values)
  return {
    pointCount: computedPoints.value.length,
    valueCount: count,
    min,
    max
  }
})

const previewRows = computed(() => {
  // Sort by ID naturally (numeric if possible, otherwise string)
  const rows = computedPoints.value
    .filter((p) => p && p.id)
    .slice()
    .sort((a, b) => {
      // Try to extract numbers from ID for sorting (e.g., S1, S2, S10)
      const numA = parseInt(String(a.id).replace(/\D/g, ''), 10)
      const numB = parseInt(String(b.id).replace(/\D/g, ''), 10)
      
      if (!isNaN(numA) && !isNaN(numB) && numA !== numB) {
        return numA - numB
      }
      return String(a.id).localeCompare(String(b.id), undefined, { numeric: true })
    })
  return rows
})

// Watch formula to update LaTeX preview
watch(formula, (newVal) => {
  try {
    if (!newVal.trim()) {
      formulaPreviewHtml.value = ''
      return
    }
    const tex = toTex(newVal)
    formulaPreviewHtml.value = katex.renderToString(tex, {
      throwOnError: false,
      displayMode: true
    })
  } catch (e) {
    formulaPreviewHtml.value = '<span style="color:rgba(255,255,255,0.3)">公式预览失败</span>'
  }
}, { immediate: true })

watch(showInterpolation, () => {
  recalculateAndRender(false)
})

function formatValue(v, digits = 6) {
  if (!Number.isFinite(v)) return '-'
  if (v === 0) return '0'
  
  // Use standard formatting with fixed precision
  // If value is very small, we might want scientific, but user requested not to use e-4
  // So we just use toFixed with enough digits or toString
  if (Math.abs(v) < 0.0001) {
     return v.toFixed(digits)
  }
  return Number(v.toFixed(digits)).toString()
}

function parsePointsFromJson(text) {
  const raw = JSON.parse(text)
  if (!raw || typeof raw !== 'object') throw new Error('JSON 根对象必须是对象')
  if (!Array.isArray(raw.points)) throw new Error('必须包含 points 数组')

  const points = raw.points.map((p, idx) => {
    if (!p || typeof p !== 'object') throw new Error(`points[${idx}] 必须是对象`)
    const { id, lng, lat, data } = p
    
    // Allow id to be number or string
    const idStr = String(id || `P${idx}`)
    
    if (!Number.isFinite(parseFloat(lng)) || !Number.isFinite(parseFloat(lat))) {
      throw new Error(`points[${idx}] lng/lat 必须是数字`)
    }
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      throw new Error(`points[${idx}].data 必须是对象`)
    }
    return {
      id: idStr,
      lng: parseFloat(lng),
      lat: parseFloat(lat),
      data: { ...data }
    }
  })

  return points
}

const cleanKey = (k) => {
  if (!k) return ''
  let s = String(k)
  // Remove content in parentheses/brackets e.g. "Fe (mg/kg)" -> "Fe"
  s = s.replace(/\s*[（\(].*?[）\)]/g, '')
  s = s.replace(/\s*[\[].*?[\]]/g, '')
  // Remove invisible characters
  s = s.replace(/[\u200B-\u200D\uFEFF]/g, '')
  return s.trim()
}

async function handleBackgroundUpload(event) {
  const file = event.target.files[0]
  if (!file) return

  try {
    const arrayBuffer = await file.arrayBuffer()
    const workbook = XLSX.read(arrayBuffer)
    const firstSheetName = workbook.SheetNames[0]
    const worksheet = workbook.Sheets[firstSheetName]
    
    // Read as 2D array
    const rawData = XLSX.utils.sheet_to_json(worksheet, { header: 1 })
    if (!rawData || rawData.length < 2) throw new Error('背景值文件内容为空或格式不正确')

    const newGlobals = {}
    let headerRowIdx = -1
    let colNameIdx = -1
    let colValueIdx = -1
    let colTrIdx = -1

    // 1. Find Header Row
    for (let i = 0; i < Math.min(rawData.length, 10); i++) {
      const row = rawData[i]
      if (!row) continue
      
      for (let c = 0; c < row.length; c++) {
        const val = String(row[c]).trim()
        if (val === '元素' || val === 'Element') colNameIdx = c
        else if (val === '背景值' || val === 'Value' || val === 'Background') colValueIdx = c
        else if (['毒性因子', '毒性', 'Toxicity', 'Tr', 'Factor', '响应因子'].some(k => val.includes(k))) colTrIdx = c
      }

      if (colNameIdx !== -1 && colValueIdx !== -1) {
        headerRowIdx = i
        break
      }
    }

    if (headerRowIdx === -1) {
      // Fallback: Assume first row is header if not found, or just assume Col 0 is Name, Col 1 is Value
      // Check if row 0 has "元素"
      const row0 = rawData[0]
      if (row0 && String(row0[0]).includes('元素')) {
         headerRowIdx = 0
         colNameIdx = 0
         colValueIdx = 1
      } else {
         throw new Error('无法找到包含“元素”和“背景值”的表头')
      }
    }

    // 2. Parse Rows
    for (let i = headerRowIdx + 1; i < rawData.length; i++) {
      const row = rawData[i]
      if (!row) continue
      
      const key = row[colNameIdx]
      const val = row[colValueIdx]
      
      if (key && (typeof key === 'string' || typeof key === 'number') && Number.isFinite(Number(val))) {
         const k = cleanKey(key)
         // Add _bg suffix if not present
         const globalKey = k.endsWith('_bg') ? k : `${k}_bg`
         newGlobals[globalKey] = Number(val)

         // Handle Toxicity Factor
         // Background file upload should NOT update Tr values anymore
         /*
         if (colTrIdx !== -1) {
           const trVal = row[colTrIdx]
           if (trVal !== undefined && trVal !== null && Number.isFinite(Number(trVal))) {
             newGlobals[`${k}_tr`] = Number(trVal)
           }
         }
         */
      }
    }
    
    if (Object.keys(newGlobals).length > 0) {
      // Merge with existing globals
      let currentGlobals = {}
      try {
        currentGlobals = JSON.parse(bgGlobalsText.value || '{}')
      } catch (e) {}
      
      const merged = { ...currentGlobals, ...newGlobals }
      bgGlobalsText.value = JSON.stringify(merged, null, 2)
      recalculateAndRender() // Re-render to update available fields
    } else {
      throw new Error('未提取到有效的背景值数据')
    }

  } catch (e) {
    alert(`背景值导入失败: ${e.message}`)
  } finally {
    event.target.value = ''
  }
}

async function handleTrUpload(event) {
  const file = event.target.files[0]
  if (!file) return

  try {
    const arrayBuffer = await file.arrayBuffer()
    const workbook = XLSX.read(arrayBuffer)
    const firstSheetName = workbook.SheetNames[0]
    const worksheet = workbook.Sheets[firstSheetName]
    
    // Read as 2D array
    const rawData = XLSX.utils.sheet_to_json(worksheet, { header: 1 })
    if (!rawData || rawData.length < 2) throw new Error('毒性因子文件内容为空或格式不正确')

    const newGlobals = {}
    let headerRowIdx = -1
    let colNameIdx = -1
    let colValueIdx = -1

    // 1. Find Header Row
    for (let i = 0; i < Math.min(rawData.length, 10); i++) {
      const row = rawData[i]
      if (!row) continue
      
      for (let c = 0; c < row.length; c++) {
        const val = String(row[c]).trim()
        if (val === '元素' || val === 'Element' || val === 'Name' || val === '重金属') colNameIdx = c
        else if (['毒性因子', '毒性', 'Toxicity', 'Tr', 'Factor', '响应因子', 'Value', '数值', '值'].some(k => val.includes(k))) colValueIdx = c
      }

      if (colNameIdx !== -1 && colValueIdx !== -1) {
        headerRowIdx = i
        break
      }
    }

    if (headerRowIdx === -1) {
       // Fallback: 假设第一列是元素，第二列是数值
       headerRowIdx = 0
       colNameIdx = 0
       colValueIdx = 1
    }

    // 2. Parse Rows
    let count = 0
    for (let i = headerRowIdx + 1; i < rawData.length; i++) {
      const row = rawData[i]
      if (!row) continue
      
      const key = row[colNameIdx]
      const val = row[colValueIdx]
      
      if (key && (typeof key === 'string' || typeof key === 'number') && Number.isFinite(Number(val))) {
         const k = cleanKey(key)
         // Store as {Element}_tr
         const globalKey = `${k}_tr`
         newGlobals[globalKey] = Number(val)
         count++
      }
    }
    
    if (count > 0) {
      // Merge with existing globals
      let currentGlobals = {}
      try {
        currentGlobals = JSON.parse(trGlobalsText.value || '{}')
      } catch (e) {}
      
      const merged = { ...currentGlobals, ...newGlobals }
      trGlobalsText.value = JSON.stringify(merged, null, 2)
      recalculateAndRender()
      alert(`成功导入 ${count} 个毒性因子数据`)
    } else {
      throw new Error('未提取到有效的毒性因子数据')
    }

  } catch (e) {
    alert(`毒性因子导入失败: ${e.message}`)
  } finally {
    event.target.value = ''
  }
}

async function handleDataUpload(event) {
  const file = event.target.files[0]
  if (!file) return

  try {
    const isNumber = (v) => {
      if (typeof v === 'number') return true
      if (typeof v === 'string' && v.trim() !== '') {
         return !isNaN(parseFloat(v))
      }
      return false
    }

    const arrayBuffer = await file.arrayBuffer()
    const workbook = XLSX.read(arrayBuffer)
    const firstSheetName = workbook.SheetNames[0]
    const worksheet = workbook.Sheets[firstSheetName]
    
    const rawData = XLSX.utils.sheet_to_json(worksheet, { header: 1 })
    if (!rawData || rawData.length < 2) throw new Error('Excel 文件内容为空或格式不正确')

    // Find Header Rows (look for lng/lat)
    let headerRowIdx = -1
    let subHeaderRowIdx = -1

    for (let i = 0; i < rawData.length; i++) {
      const row = rawData[i]
      if (!row) continue
      const rowStr = JSON.stringify(row).toLowerCase()
      if (rowStr.includes('lng') || rowStr.includes('lat') || rowStr.includes('经度') || rowStr.includes('纬度')) {
        headerRowIdx = i
        // Check if next row contains element names (likely sub-headers)
        if (i + 1 < rawData.length) {
           subHeaderRowIdx = i + 1
        }
        break
      }
    }

    if (headerRowIdx === -1) throw new Error('无法找到包含经纬度的表头行 (需包含 lng/lat/经度/纬度)')

    // Check if next row is sub-header or data
    // Heuristic: If next row contains numbers in lng/lat columns or mostly numbers, it is a data row
    if (headerRowIdx + 1 < rawData.length) {
      const headerRow = rawData[headerRowIdx]
      const nextRow = rawData[headerRowIdx + 1]
      
      let isDataRow = false
      let lngCol = -1
      let latCol = -1
      let idCol = -1

      // Locate cols temporarily
      for (let c = 0; c < headerRow.length; c++) {
        const val = String(headerRow[c] || '').toLowerCase()
        if (val.includes('lng') || val.includes('经度')) lngCol = c
        if (val.includes('lat') || val.includes('纬度')) latCol = c
        if (val === 'id' || val === 'point' || val === '点位') idCol = c
      }

      // Check values in next row
      // 只要 ID、Lng、Lat 任一列有有效值，就认为是数据行
      if (lngCol !== -1 && isNumber(nextRow[lngCol])) isDataRow = true
      else if (latCol !== -1 && isNumber(nextRow[latCol])) isDataRow = true
      else if (idCol !== -1 && nextRow[idCol]) isDataRow = true // ID 可以是字符串，只要有值
      else {
        // Fallback: Check number density
        let numCount = 0
        let totalCount = 0
        for (const cell of nextRow) {
          if (cell !== undefined && cell !== null && cell !== '') {
             totalCount++
             if (isNumber(cell)) numCount++
          }
        }
        if (totalCount > 0 && (numCount / totalCount) > 0.4) isDataRow = true
      }

      if (!isDataRow) {
        subHeaderRowIdx = headerRowIdx + 1
      } else {
        subHeaderRowIdx = -1
      }
    }

    // Build Column Mapping
    const headerRow = rawData[headerRowIdx]
    const subHeaderRow = subHeaderRowIdx !== -1 ? rawData[subHeaderRowIdx] : []
    
    const colMap = [] // [{ index: 0, prop: 'lng' }, ...]
    
    for (let c = 0; c < headerRow.length; c++) {
      let mainHead = String(headerRow[c] || '').trim()
      let subHead = String(subHeaderRow[c] || '').trim()
      
      let propName = null
      const lowerMain = mainHead.toLowerCase()
      
      if (lowerMain === 'lng' || lowerMain === 'longitude' || lowerMain === '经度' || lowerMain === '经线') {
        propName = 'lng'
      } else if (lowerMain === 'lat' || lowerMain === 'latitude' || lowerMain === '纬度' || lowerMain === '纬线') {
        propName = 'lat'
      } else if (lowerMain === 'id' || lowerMain === 'point' || lowerMain === '点位') {
        propName = 'id'
      } else {
        // Data columns
        // Ignore subHead if it looks like a number (likely a data row misidentified as subheader)
        const isSubHeadNumeric = subHead && isNumber(subHead)
        
        if (subHead && subHead !== 'undefined' && subHead !== 'null' && !isSubHeadNumeric) {
           propName = cleanKey(subHead)
        } else if (mainHead) {
           propName = cleanKey(mainHead)
        }
      }
      
      if (propName) {
        colMap.push({ index: c, prop: propName })
      }
    }

    // Parse Data Rows
    const startRow = subHeaderRowIdx !== -1 ? subHeaderRowIdx + 1 : headerRowIdx + 1
    const points = []
    
    for (let i = startRow; i < rawData.length; i++) {
      const row = rawData[i]
      if (!row || row.length === 0) continue
      
      let lng, lat, id
      const data = {}
      
      colMap.forEach(map => {
        const val = row[map.index]
        if (val === undefined || val === null || val === '') return

        if (map.prop === 'lng') lng = parseFloat(val)
        else if (map.prop === 'lat') lat = parseFloat(val)
        else if (map.prop === 'id') id = String(val)
        else {
           const num = parseFloat(val)
           if (Number.isFinite(num)) {
             data[map.prop] = num
           }
        }
      })
      
      if (Number.isFinite(lng) && Number.isFinite(lat)) {
         points.push({
           id: id || `R${i}`,
           lng,
           lat,
           data
         })
      }
    }

    jsonText.value = JSON.stringify({ points }, null, 2)
    recalculateAndRender()
  } catch (e) {
    alert(`数据导入失败: ${e.message}`)
  } finally {
    event.target.value = ''
  }
}

function ensureViewer() {
  if (viewer) return viewer
  if (!viewerContainer.value) return null

  const whiteTileUrl =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+8YuoAAAAASUVORK5CYII='
  const whiteProvider = new SingleTileImageryProvider({ url: whiteTileUrl, tileWidth: 256, tileHeight: 256 })
  const amapLightProvider = new UrlTemplateImageryProvider({
    url: 'https://webrd02.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=1&style=8&x={x}&y={y}&z={z}',
    credit: '© 高德地图',
    maximumLevel: 18
  })

  viewer = new Viewer(viewerContainer.value, {
    infoBox: false,
    selectionIndicator: false,
    navigationHelpButton: false,
    animation: false,
    timeline: false,
    fullscreenButton: false,
    geocoder: false,
    homeButton: false,
    sceneModePicker: false,
    baseLayerPicker: false
  })

  viewer.imageryLayers.removeAll()
  viewer.imageryLayers.addImageryProvider(whiteProvider)
  const baseLayer = viewer.imageryLayers.addImageryProvider(amapLightProvider)
  baseLayer.brightness = 1.25
  baseLayer.contrast = 1.08
  baseLayer.saturation = 0.75
  baseLayer.gamma = 1.0
  viewer.scene.backgroundColor = Color.WHITE
  viewer.scene.globe.baseColor = Color.WHITE
  viewer.scene.globe.depthTestAgainstTerrain = false

  return viewer
}

function setCameraToPoints(points) {
  if (!viewer || !points.length) return
  let west = points[0].lng
  let east = points[0].lng
  let south = points[0].lat
  let north = points[0].lat
  for (const p of points) {
    if (p.lng < west) west = p.lng
    if (p.lng > east) east = p.lng
    if (p.lat < south) south = p.lat
    if (p.lat > north) north = p.lat
  }
  const padLng = Math.max(0.01, (east - west) * 0.2)
  const padLat = Math.max(0.01, (north - south) * 0.2)
  const rect = Rectangle.fromDegrees(west - padLng, south - padLat, east + padLng, north + padLat)
  viewer.camera.flyTo({ destination: rect, duration: 0.9 })
}

function renderPoints(points, valueClasses) {
  if (!viewer) return
  // viewer.entities.removeAll() // Moved to recalculateAndRender
  for (const p of points) {
    const colorCss = getColorForValue(p.value, valueClasses)
    viewer.entities.add({
      id: String(p.id),
      position: Cartesian3.fromDegrees(p.lng, p.lat),
      point: {
        pixelSize: 11,
        color: Color.fromCssColorString(colorCss).withAlpha(0.95),
        outlineColor: Color.fromCssColorString('#0B0F19').withAlpha(0.85),
        outlineWidth: 2
      }
    })
  }
}

function renderInterpolationLayer(points, valueClasses) {
  if (!viewer || !points.length || !valueClasses.length) return

  // 1. Prepare data
  const validPoints = points.filter(p => Number.isFinite(p.value))
  if (validPoints.length < 3) return

  // 2. Compute Convex Hull (Boundary)
  const hull = computeConvexHull(validPoints.map(p => ({ lng: p.lng, lat: p.lat })))
  // Use Catmull-Rom smoothing which passes through all control points (no shrinking)
  const smoothedHull = smoothPolygon(hull)
  
  const hierarchy = new PolygonHierarchy(
    smoothedHull.map(p => Cartesian3.fromDegrees(p.lng, p.lat))
  )

  // 3. Compute IDW Grid
  let minLng = validPoints[0].lng, maxLng = validPoints[0].lng
  let minLat = validPoints[0].lat, maxLat = validPoints[0].lat
  for (const p of validPoints) {
    if (p.lng < minLng) minLng = p.lng
    if (p.lng > maxLng) maxLng = p.lng
    if (p.lat < minLat) minLat = p.lat
    if (p.lat > maxLat) maxLat = p.lat
  }
  
  // Add some padding to grid bounds to ensure coverage
  const padX = (maxLng - minLng) * 0.1 || 0.01
  const padY = (maxLat - minLat) * 0.1 || 0.01
  const bounds = {
    west: minLng - padX,
    south: minLat - padY,
    east: maxLng + padX,
    north: maxLat + padY
  }

  // Increase resolution for smoother visuals
  const width = 512
  const height = 512
  const grid = computeIDW(validPoints, bounds, width, height, 2.5) // Slightly higher power for tighter hotspots

  // 4. Generate Texture
  // Check if we are using manual classes (EF) which have specific thresholds
  // If so, pass the classes directly to generateHeatmapCanvas for discrete rendering
  // Otherwise, pass colors for gradient rendering
  
  let canvas
  
  // 决定渲染模式：
  // 1. 如果没有开启，且是离散数据 (classes[0].label 存在)，使用 Discrete Mode
  // 2. 否则使用 Gradient Mode
  
  if (valueClasses[0] && valueClasses[0].label) {
     // Gradient Mode (Force smooth)
     // 对于离散分级数据，我们也提取颜色进行线性插值渲染
     let minVal, maxVal, colors
     
     // EF/RI 模式：使用数据的统计极值作为渐变范围，以保证颜色铺满
     // 不依赖全局 stats，直接从当前有效点计算，避免时序问题
     const validValues = validPoints.map(p => p.value)
     if (validValues.length > 0) {
        minVal = Math.min(...validValues)
        maxVal = Math.max(...validValues)
     } else {
        minVal = 0
        maxVal = 1
     }

     // 提取颜色 (注意顺序)
     colors = valueClasses.map(c => c.color)
     
     canvas = generateHeatmapCanvas(grid, width, height, minVal, maxVal, colors)
  } else {
     // Gradient mode (Default for auto-classes)
     const minVal = valueClasses[0].min
     const maxVal = valueClasses[valueClasses.length - 1].max
     const colors = valueClasses.map(c => c.color)
     canvas = generateHeatmapCanvas(grid, width, height, minVal, maxVal, colors)
  }

  // 5. Add to Cesium
  viewer.entities.add({
    polygon: {
      hierarchy: hierarchy,
      material: new ImageMaterialProperty({
        image: canvas,
        transparent: true
      }),
      outline: true,
      outlineColor: Color.WHITE.withAlpha(0.5),
      height: 0, // Clamped to ground if terrain exists, but here using flat
    }
  })
}

function saveHistory() {
  // Only save if we have computed points
  if (computedPoints.value.length === 0) return

  const item = {
    id: Date.now(),
    timestamp: new Date().toLocaleString(),
    formulaMode: formulaMode.value,
    formula: formula.value,
    jsonText: jsonText.value,
    bgGlobalsText: bgGlobalsText.value,
    trGlobalsText: trGlobalsText.value,
    stats: { 
      pointCount: stats.value.pointCount, 
      max: formatValue(stats.value.max) 
    }
  }
  
  const newHistory = [item, ...history.value].slice(0, 20)
  history.value = newHistory
  localStorage.setItem('gis_workbench_history', JSON.stringify(newHistory))
}

function clearHistory() {
  if(!confirm('确定清空历史记录？')) return
  history.value = []
  localStorage.removeItem('gis_workbench_history')
}

function restoreHistory(item) {
  if (!confirm(`确定恢复这条记录吗？(${item.timestamp})\n当前未保存的内容将丢失。`)) return
  jsonText.value = item.jsonText
  bgGlobalsText.value = item.bgGlobalsText || item.globalsText // Fallback for old history
  trGlobalsText.value = item.trGlobalsText || '{}'
  formula.value = item.formula
  formulaMode.value = item.formulaMode || 'EF'
  
  // Restore without saving again
  setTimeout(() => recalculateAndRender(false), 10)
}

function recalculateAndRender(shouldSave = true) {
  formulaError.value = ''
  calcErrors.value = []
  classes.value = []

  let points
  try {
    points = parsePointsFromJson(jsonText.value)
  } catch (e) {
    formulaError.value = (e instanceof Error ? e.message : String(e)) || 'JSON 解析失败'
    computedPoints.value = []
    if (viewer) viewer.entities.removeAll()
    return
  }

  // Parse Globals (Merge Background and Toxicity)
  let globals = {}
  try {
    const bg = JSON.parse(bgGlobalsText.value || '{}')
    const tr = JSON.parse(trGlobalsText.value || '{}')
    globals = { ...bg, ...tr }
  } catch (e) {
    formulaError.value = '全局常量 JSON 解析失败'
    return
  }

  let evaluator
  try {
    evaluator = buildFormulaEvaluator(formula.value)
  } catch (e) {
    formulaError.value = (e instanceof Error ? e.message : String(e)) || '公式解析失败'
    computedPoints.value = points.map((p) => ({ ...p, value: null }))
    return
  }

  const computed = []
  const errors = []
  
  // Track unique errors to avoid flooding
    // const uniqueErrorMsgs = new Set()

    for (const p of points) {
      // Merge globals into data scope
      const scope = { ...globals, ...p.data }
      
      let value = null
      let v = null
      try {
        v = evaluator(scope)
        value = Number.isFinite(v) ? v : null
      } catch (e) {
        let msg = (e instanceof Error ? e.message : String(e)) || '计算错误'
        // Improve error message for undefined symbols
        if (msg.includes('Undefined symbol')) {
           const symbol = msg.split('Undefined symbol')[1].trim()
           const available = Object.keys(scope).filter(k => !k.startsWith('_')).slice(0, 20).join(', ') // Filter internal keys if any, limit length
           msg = `找不到变量 "${symbol}"。当前可用变量: ${available}${Object.keys(scope).length > 20 ? '...' : ''}`
        }

        if (errors.length < 50) {
           errors.push({ id: p.id, message: msg })
        }
      }

      if (value === null && !errors.find(e => e.id === p.id)) {
          // Try to diagnose why it is null
          let detail = '计算结果不是有效数字'
          
          if (v === Infinity || v === -Infinity) {
            detail = '计算结果为无穷大 (Infinity)'
            // Check for zeros
            const zeros = Object.entries(scope).filter(([k, val]) => val === 0).map(([k]) => k)
            if (zeros.length) detail += ` (可能除数为0: ${zeros.join(', ')})`
          } else if (Number.isNaN(v)) {
            detail = '计算结果为非数字 (NaN)'
             // Check for zeros (0/0)
            const zeros = Object.entries(scope).filter(([k, val]) => val === 0).map(([k]) => k)
            if (zeros.length) detail += ` (可能 0/0: ${zeros.join(', ')})`
          }

          try {
             // Check for missing vars or bad values
             if (errors.length === 0) {
                console.warn('First calculation error scope:', scope)
             }
             
             const badKeys = []
             for (const [k, val] of Object.entries(scope)) {
               if (val === undefined || val === null || (typeof val === 'number' && !Number.isFinite(val))) {
                 badKeys.push(k)
               }
             }
             if (badKeys.length) {
               detail += `. 变量异常: ${badKeys.join(', ')}`
             }
          } catch(e) {}
          
          if (errors.length < 50) {
            errors.push({ id: p.id, message: detail })
          }
      }
      computed.push({ ...p, value })
    }

  computedPoints.value = computed
  calcErrors.value = errors

  const values = computed.map((p) => p.value).filter((v) => Number.isFinite(v))
  
  // Determine classes based on formula mode or manual detection
  let valueClasses = []
  
  // Check for EF mode specific classes
  const manualClasses = getManualClasses(formulaMode.value)
  if (manualClasses) {
    valueClasses = manualClasses
  } else {
    valueClasses = buildEqualIntervalClasses(values, { classCount: 5 })
  }
  
  classes.value = valueClasses

  ensureViewer()
  viewer.entities.removeAll() // Clear all entities before rendering new layers
  
  if (showInterpolation.value) {
    if (computed.length < 3) {
      alert('点位数量少于3个，无法进行空间插值。请添加更多数据。')
      renderPoints(computed, valueClasses)
    } else {
      renderInterpolationLayer(computed, valueClasses)
    }
  } else {
    renderPoints(computed, valueClasses)
  }
  
  setCameraToPoints(computed)
  
  if (shouldSave && computed.length > 0 && errors.length < computed.length) {
    saveHistory()
  }
}

function loadSample() {
  jsonText.value = DEFAULT_JSON
  bgGlobalsText.value = DEFAULT_GLOBALS
  trGlobalsText.value = '{}'
  recalculateAndRender(false)
}

function formatJson() {
  try {
    const obj = JSON.parse(jsonText.value)
    jsonText.value = JSON.stringify(obj, null, 2)
  } catch {
    formulaError.value = 'JSON 解析失败，无法格式化'
  }
}

function loadSampleFormula() {
  formula.value = '(Ni / Al) / (Ni_bg / Al_bg)'
  recalculateAndRender()
}

function applyEfFormula() {
  if (!fbTarget.value || !fbRef.value) return
  const t = fbTarget.value
  const r = fbRef.value // e.g. "Fe_bg"
  
  // EF = (Ci / Cn)_sample / (Ci / Cn)_background
  // Cn_background is r (e.g. Fe_bg)
  // Cn_sample needs to be derived. Try removing _bg.
  // If the derived name exists in data fields, use it. Otherwise use r (assuming constant/background as proxy).
  let r_sample = r.endsWith('_bg') ? r.slice(0, -3) : r
  if (!dataFields.value.includes(r_sample)) {
    r_sample = r
  }
  
  // EF = (Ci / Cn)_sample / (Ci / Cn)_background
  formula.value = `(${t} / ${r_sample}) / (${t}_bg / ${r})`
  recalculateAndRender()
}

function applyRiFormula() {
  if (riSelectedElements.value.length === 0) return
  
  // RI = Sum( Tr * (Cn / C0) )
  // C0即背景值，对应变量名 Cn_bg
  const parts = riSelectedElements.value.map(el => { 
    // el is name e.g. "Ni"
    const elementObj = availableRiElements.value.find(e => e.name === el)
    let trPart = '1'

    if (elementObj && elementObj.hasCustomTr) {
      // Use the imported variable if available
      trPart = `${el}_tr`
    } else {
      // Fallback to hardcoded value
      const tr = TOXICITY_FACTORS[el] || 1
      trPart = tr.toString()
    }
    
    return `${trPart} * (${el} / ${el}_bg)`
  })
  
  formula.value = parts.join(' + ')
  recalculateAndRender()
}

async function exportPng() {
  // @ts-ignore
  if (!window?.api?.exportPng) return
  if (!viewerContainer.value || !viewer) return

  exporting.value = true
  
  // 1. Initial render to ensure element exists (but hide it initially)
  exportLegendStyle.value = { opacity: 0 }
  
  // Wait for UI to hide
  await new Promise(resolve => setTimeout(resolve, 100))
  
  // 2. Calculate Heatmap/Content Bounds
  let contentBounds = null
  try {
      // Method A: Try to find Heatmap Polygon
      const polygonEntity = viewer.entities.values.find(e => e.polygon)
      let positions = []
      
      if (polygonEntity && polygonEntity.polygon) {
          const hierarchy = polygonEntity.polygon.hierarchy.getValue(viewer.clock.currentTime)
          if (hierarchy && hierarchy.positions) {
             positions = hierarchy.positions
          }
      } 
      
      // Method B: Fallback to Points if no polygon (e.g. interpolation off)
      if (positions.length === 0) {
         const pointEntities = viewer.entities.values.filter(e => e.point)
         positions = pointEntities.map(e => e.position.getValue(viewer.clock.currentTime)).filter(p => p)
      }

      if (positions.length > 0) {
         let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
         
         positions.forEach(pos => {
             const windowPos = SceneTransforms.wgs84ToWindowCoordinates(viewer.scene, pos)
             if (windowPos) {
                 if (windowPos.x < minX) minX = windowPos.x
                 if (windowPos.x > maxX) maxX = windowPos.x
                 if (windowPos.y < minY) minY = windowPos.y
                 if (windowPos.y > maxY) maxY = windowPos.y
             }
         })
         
         if (minX !== Infinity) {
             contentBounds = { x: minX, y: minY, width: maxX - minX, height: maxY - minY }
         }
      }
  } catch(e) {
      console.error('Failed to calc bounds', e)
  }

  // 3. Determine Legend Position
  const containerRect = viewerContainer.value.getBoundingClientRect()
  
  // Default Position (Center-ish) if bounds fail
  let targetX = containerRect.width * 0.2
  let targetY = containerRect.height * 0.20
  
  if (contentBounds) {
      // Position at Top-Left of Content (Heatmap)
      targetX = contentBounds.x
      // Move legend up to avoid overlap with map content
      targetY = contentBounds.y - 60 
      
      // Safety padding to ensure it's not off-screen
      // We allow it to overlap the map, as requested (near heatmap)
      // But keep it within the container
      if (targetX < 20) targetX = 20
      if (targetY < 20) targetY = 20
      
      // Also ensure it doesn't go too far right/bottom (though unlikely for top-left)
      if (targetX > containerRect.width - 200) targetX = containerRect.width - 200
  }
  
  // Apply position
  exportLegendStyle.value = {
      top: `${targetY}px`,
      left: `${targetX}px`,
      opacity: 1
  }
  
  // Wait for Legend to Render at new position
  await new Promise(resolve => setTimeout(resolve, 100))
  
  // 4. Calculate Final Crop Rect
  try {
      // Get actual rendered legend bounds
      const legendEl = document.querySelector('.export-legend-print')
      const legendRect = legendEl ? legendEl.getBoundingClientRect() : null
      const northEl = document.querySelector('.export-north-arrow')
      const northRect = northEl ? northEl.getBoundingClientRect() : null
      const scaleEl = document.querySelector('.export-scale-bar')
      const scaleRect = scaleEl ? scaleEl.getBoundingClientRect() : null
      
      let finalX = containerRect.x
      let finalY = containerRect.y
      let finalW = containerRect.width
      let finalH = containerRect.height
      
      if (contentBounds && (legendRect || northRect || scaleRect)) {
          // contentBounds is relative to Canvas (which we assume is at containerRect.x/y)
          // Let's use containerRect to be safe.
          const cX = containerRect.x
          const cY = containerRect.y
          
          // Heatmap Rect (Global Screen Coords)
          const hX = cX + contentBounds.x
          const hY = cY + contentBounds.y
          const hW = contentBounds.width
          const hH = contentBounds.height
          
          // Union Rect
          const rects = [{ x: hX, y: hY, w: hW, h: hH }]
          if (legendRect) rects.push({ x: legendRect.x, y: legendRect.y, w: legendRect.width, h: legendRect.height })
          if (northRect) rects.push({ x: northRect.x, y: northRect.y, w: northRect.width, h: northRect.height })
          if (scaleRect) rects.push({ x: scaleRect.x, y: scaleRect.y, w: scaleRect.width, h: scaleRect.height })

          const minX = Math.min(...rects.map(r => r.x))
          const minY = Math.min(...rects.map(r => r.y))
          const maxRight = Math.max(...rects.map(r => r.x + r.w))
          const maxBottom = Math.max(...rects.map(r => r.y + r.h))
          
          // Padding
          const padding = 30
          
          finalX = Math.max(0, minX - padding)
          finalY = Math.max(0, minY - padding)
          finalW = (maxRight - minX) + (padding * 2)
          finalH = (maxBottom - minY) + (padding * 2)
      } else {
         // Fallback default: center 60%
         finalW = containerRect.width * 0.6
         finalH = containerRect.height * 0.6
         finalX = containerRect.x + (containerRect.width - finalW) / 2
         finalY = containerRect.y + (containerRect.height - finalH) / 2
      }
      
      // Limit initial size to max 80% of container
      const maxW = containerRect.width * 0.8
      const maxH = containerRect.height * 0.8
      
      if (finalW > maxW) {
        const cx = finalX + finalW / 2
        finalW = maxW
        finalX = cx - finalW / 2
      }
      if (finalH > maxH) {
        const cy = finalY + finalH / 2
        finalH = maxH
        finalY = cy - finalH / 2
      }
      
      // Boundary check
      if (finalX < containerRect.x) finalX = containerRect.x
      if (finalY < containerRect.y) finalY = containerRect.y
      if (finalX + finalW > containerRect.x + containerRect.width) finalX = containerRect.x + containerRect.width - finalW
      if (finalY + finalH > containerRect.y + containerRect.height) finalY = containerRect.y + containerRect.height - finalH

      // Initialize Crop Box instead of exporting directly
      cropRect.value = { x: finalX, y: finalY, width: finalW, height: finalH }
      
  } catch(e) {
    console.error(e)
    exporting.value = false
  }
}

async function confirmExport() {
  const layer = document.querySelector('.crop-layer')
  if (layer) layer.style.display = 'none'
  
  // Hide Legend? No, legend should be in the screenshot.
  // The crop box border is hidden by hiding layer.
  
  await new Promise(r => setTimeout(r, 100)) // Increase wait time slightly
  
  try {
    const rect = {
      x: Math.round(cropRect.value.x),
      y: Math.round(cropRect.value.y),
      width: Math.round(cropRect.value.width),
      height: Math.round(cropRect.value.height)
    }
    console.log('Exporting with rect:', rect)
    
    // @ts-ignore
    await window.api.exportPng(rect)
  } finally {
    exporting.value = false
    if (layer) layer.style.display = ''
  }
}

function cancelExport() {
  exporting.value = false
}

function startMove(e) {
  if (isResizing.value) return
  isMoving.value = true
  startPos.value = { x: e.clientX, y: e.clientY }
  startRect.value = { ...cropRect.value }
  document.addEventListener('mousemove', onMove)
  document.addEventListener('mouseup', stopInteraction)
}

function startResize(handle, e) {
  isResizing.value = true
  resizeHandle.value = handle
  startPos.value = { x: e.clientX, y: e.clientY }
  startRect.value = { ...cropRect.value }
  document.addEventListener('mousemove', onResize)
  document.addEventListener('mouseup', stopInteraction)
}

function onMove(e) {
  if (!isMoving.value) return
  const dx = e.clientX - startPos.value.x
  const dy = e.clientY - startPos.value.y
  cropRect.value.x = startRect.value.x + dx
  cropRect.value.y = startRect.value.y + dy
}

function onResize(e) {
  if (!isResizing.value) return
  const dx = e.clientX - startPos.value.x
  const dy = e.clientY - startPos.value.y
  const s = startRect.value
  
  if (resizeHandle.value.includes('e')) cropRect.value.width = Math.max(50, s.width + dx)
  if (resizeHandle.value.includes('s')) cropRect.value.height = Math.max(50, s.height + dy)
  if (resizeHandle.value.includes('w')) {
    const w = Math.max(50, s.width - dx)
    // Only update x if width change is valid
    if (w >= 50) {
        cropRect.value.x = s.x + (s.width - w)
        cropRect.value.width = w
    }
  }
  if (resizeHandle.value.includes('n')) {
    const h = Math.max(50, s.height - dy)
    if (h >= 50) {
        cropRect.value.y = s.y + (s.height - h)
        cropRect.value.height = h
    }
  }
}

function stopInteraction() {
  isMoving.value = false
  isResizing.value = false
  document.removeEventListener('mousemove', onMove)
  document.removeEventListener('mousemove', onResize)
  document.removeEventListener('mouseup', stopInteraction)
}

function getExportTitle() {
  if (formulaMode.value === 'EF') {
    return fbTarget.value ? `${fbTarget.value} (EF)` : '富集因子 (EF)'
  }
  if (formulaMode.value === 'RI') {
    return '生态风险 (RI)'
  }
  return '数值分布'
}

onMounted(() => {
  ensureViewer()
  if (viewer) {
    viewer.camera.changed.addEventListener(updateNorthAndScale)
    updateNorthAndScale()
  }
  // Load History
  try {
    const raw = localStorage.getItem('gis_workbench_history')
    if (raw) history.value = JSON.parse(raw)
  } catch(e) {}
  
  recalculateAndRender(false)
})

onUnmounted(() => {
  if (viewer) {
    try {
      viewer.camera.changed.removeEventListener(updateNorthAndScale)
    } catch (e) {}
    viewer.destroy()
    viewer = null
  }
})
</script>

<style lang="scss" scoped>
/* ------------------------------------------------------------------
   Design Tokens - Orbital HUD (Tech-Utilitarian)
   ------------------------------------------------------------------ */

// 调色板 - 黑曜石与霓虹
$c-bg-app: #020405;        // Deepest Black
$c-bg-panel: rgba(5, 8, 10, 0.92); // High Opacity HUD Background
$c-bg-card: rgba(15, 20, 25, 0.6); // Dark Technical Block
$c-border: rgba(0, 240, 255, 0.15); // Subtle Cyan Tint
$c-border-hover: rgba(0, 240, 255, 0.4);
$c-border-active: #00f0ff; // Cyber Cyan

// 品牌色 & 状态色
$c-primary: #00f0ff;       // Neon Cyan - 赛博青
$c-primary-hover: #80f7ff; 
$c-primary-dim: rgba(0, 240, 255, 0.08);

$c-accent: #ff003c;        // Critical Red - 警示红
$c-success: #00ff9d;       // Bio Green - 生物绿
$c-warning: #ffbd2e;       // Industrial Yellow

// 文本色
$c-text-main: #e0f7fa;     // Cyan-tinted White
$c-text-muted: #647a80;    // Desaturated Cyan Grey
$c-text-dim: #354a50;      // Dark Cyan Grey

// 视觉效果
$s-blur: 4px;              // Sharp blur
$s-glow: 0 0 10px rgba(0, 240, 255, 0.2);
$s-shadow-panel: 0 0 0 1px $c-border, 0 10px 30px rgba(0,0,0,0.9);
$s-scanline: linear-gradient(to bottom, rgba(255,255,255,0), rgba(255,255,255,0) 50%, rgba(0,0,0,0.2) 50%, rgba(0,0,0,0.2));

// 倒角 - 硬朗风格
$r-radius-xs: 0px;
$r-radius-sm: 0px;
$r-radius-md: 2px;
$r-radius-lg: 0px;

// 字体 - 优先使用紧凑型字体
$f-sans: 'Rajdhani', 'Bahnschrift', 'Roboto Condensed', 'Segoe UI', sans-serif; 
$f-mono: 'JetBrains Mono', 'Consolas', monospace;

/* ------------------------------------------------------------------
   Layout & Shell
   ------------------------------------------------------------------ */
.workbench-shell {
  position: relative;
  width: 100vw;
  height: 100vh;
  overflow: hidden;
  background: $c-bg-app;
  color: $c-text-main;
  font-family: $f-sans;
  -webkit-font-smoothing: antialiased;
  
  // 1. 网格背景
  &::before {
    content: '';
    position: absolute;
    inset: 0;
    background-image: 
      linear-gradient($c-border 1px, transparent 1px),
      linear-gradient(90deg, $c-border 1px, transparent 1px);
    background-size: 60px 60px;
    background-position: center;
    opacity: 0.04;
    pointer-events: none;
    z-index: 1;
  }
  
  // 2. 扫描线纹理 (Scanlines)
  &::after {
    content: '';
    position: absolute;
    inset: 0;
    background: $s-scanline;
    background-size: 100% 4px;
    opacity: 0.15;
    pointer-events: none;
    z-index: 9999;
    pointer-events: none;
  }
}

.map-view {
  position: absolute;
  inset: 0;
  z-index: 0;

  &__canvas {
    width: 100%;
    height: 100%;
    filter: none;
  }

  &__overlay {
    position: absolute;
    inset: 0;
    pointer-events: none;
    z-index: 5;
  }
}

.export-north-arrow {
  position: absolute;
  top: 16px;
  right: 16px;
  width: 56px;
  height: 56px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-start;
  color: rgba(255, 255, 255, 0.92);
  text-shadow: 0 1px 4px rgba(0, 0, 0, 0.8);
  transform-origin: 50% 50%;

  &__n {
    font-size: 14px;
    line-height: 14px;
    font-weight: 700;
    margin-bottom: 6px;
  }

  &__arrow {
    width: 0;
    height: 0;
    border-left: 10px solid transparent;
    border-right: 10px solid transparent;
    border-bottom: 18px solid rgba(255, 255, 255, 0.92);
    filter: drop-shadow(0 2px 4px rgba(0,0,0,0.7));
  }
}

.export-scale-bar {
  position: absolute;
  bottom: 18px;
  left: 50%;
  transform: translateX(-50%);
  padding: 8px 10px;
  background: rgba(0, 0, 0, 0.35);
  border: 1px solid rgba(255, 255, 255, 0.25);
  backdrop-filter: blur(2px);
  color: rgba(255,255,255,0.95);
  font-family: $f-mono;

  &__ticks {
    display: flex;
    justify-content: space-between;
    font-size: 12px;
    margin-bottom: 6px;
  }

  &__bar {
    display: flex;
    height: 10px;
    border: 1px solid rgba(255, 255, 255, 0.7);
  }

  .bar-seg {
    height: 100%;

    &--left {
      background: rgba(255, 255, 255, 0.9);
    }

    &--right {
      background: rgba(0, 0, 0, 0.9);
    }
  }

  .tick-label {
    display: inline-block;
    min-width: 40px;
    text-align: center;
  }
}

/* ------------------------------------------------------------------
   Top Navigation
   ------------------------------------------------------------------ */
.top-nav {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  z-index: 50;
  height: 50px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 20px;
  
  background: rgba(5, 5, 5, 0.8);
  backdrop-filter: blur($s-blur);
  border-bottom: 1px solid $c-border;
  
  pointer-events: none; 
  
  > * {
    pointer-events: auto;
  }

  .brand-group {
    display: flex;
    align-items: center;
    gap: 12px;
    
    .logo-icon {
      color: $c-primary;
      filter: drop-shadow(0 0 5px $c-primary);
      
      svg {
        width: 24px;
        height: 24px;
      }
    }
    
    .brand-text {
      display: flex;
      flex-direction: row;
      align-items: baseline;
      gap: 8px;
      
      &__main {
        font-weight: 700;
        font-size: 18px;
        letter-spacing: 1px;
        text-transform: uppercase;
        font-family: $f-sans;
      }
      &__sub {
        font-size: 10px;
        color: $c-primary;
        letter-spacing: 2px;
        font-weight: 600;
        opacity: 0.8;
      }
    }
  }

  .action-group {
    display: flex;
    gap: 12px;
  }
}

/* ------------------------------------------------------------------
   Sidebar & Panels
   ------------------------------------------------------------------ */
.sidebar-trigger {
  position: absolute;
  left: 0;
  top: 50px;
  bottom: 0;
  width: 24px;
  z-index: 40;
  background: $c-bg-panel;
  border-right: 1px solid $c-border;
  color: $c-primary;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: all 0.2s ease;

  &:hover {
    background: $c-primary-dim;
    box-shadow: 0 0 10px $c-primary-dim;
  }
  
  svg {
    transition: transform 0.2s;
  }
  &:hover svg {
    transform: translateX(2px);
  }
}

.control-panel {
  position: absolute;
  left: 0;
  top: 50px;
  bottom: 0;
  width: 360px;
  z-index: 40;
  display: flex;
  flex-direction: column;
  
  background: $c-bg-panel;
  backdrop-filter: blur($s-blur);
  border-right: 1px solid $c-border;
  box-shadow: $s-shadow-panel;
  
  // 装饰性边框线
  &::after {
    content: '';
    position: absolute;
    top: 0; right: 0; bottom: 0;
    width: 1px;
    background: linear-gradient(to bottom, $c-primary 0%, transparent 20%, transparent 80%, $c-primary 100%);
    opacity: 0.5;
  }

  .panel-header {
    height: 40px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0 16px;
    border-bottom: 1px solid $c-border;
    background: rgba(255,255,255,0.02);
    flex-shrink: 0;

    .panel-title {
      font-size: 12px;
      font-weight: 700;
      color: $c-primary;
      text-transform: uppercase;
      letter-spacing: 1px;
    }
  }

  .panel-body {
    flex: 1;
    overflow-y: auto;
    padding: 16px;
    display: flex;
    flex-direction: column;
    gap: 16px;
  }

  .panel-footer {
    padding: 8px;
    border-top: 1px solid $c-border;
    text-align: center;
    background: #000;
    
    .copyright {
      font-size: 9px;
      color: $c-text-dim;
      font-family: $f-mono;
      letter-spacing: 1px;
    }
  }
}

/* ------------------------------------------------------------------
   UI Cards & Sections
   ------------------------------------------------------------------ */
.ui-card {
  position: relative;
  background: $c-bg-card;
  border: 1px solid $c-border;
  border-radius: 0; // Sharp edges
  overflow: hidden;
  transition: all 0.2s;
  flex-shrink: 0;

  // Tech corners
  &::before {
    content: '';
    position: absolute;
    top: -1px; left: -1px;
    width: 8px; height: 8px;
    border-top: 2px solid $c-primary;
    border-left: 2px solid $c-primary;
    opacity: 0.5;
    transition: opacity 0.2s;
  }
  
  &::after {
    content: '';
    position: absolute;
    bottom: -1px; right: -1px;
    width: 8px; height: 8px;
    border-bottom: 2px solid $c-primary;
    border-right: 2px solid $c-primary;
    opacity: 0.5;
    transition: opacity 0.2s;
  }

  &:hover {
    border-color: $c-border-hover;
    &::before, &::after { opacity: 1; }
  }

  &__header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 8px 12px;
    background: rgba(0,0,0,0.3);
    border-bottom: 1px solid $c-border;
  }

  &__title {
    font-size: 11px;
    font-weight: 700;
    text-transform: uppercase;
    display: flex;
    align-items: center;
    gap: 8px;
    color: $c-text-main;
    letter-spacing: 0.5px;
  }

  &__actions {
    display: flex;
    gap: 12px;
  }

  &__content {
    padding: 0;
  }
}

// 状态指示灯 - LED 风格
.status-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%; // Keep dots round for contrast or make square? Let's keep round for LED look
  position: relative;
  box-shadow: 0 0 5px currentColor;
  
  &::after {
    content: '';
    position: absolute;
    inset: -2px;
    border-radius: 50%;
    opacity: 0.2;
    background: currentColor;
    animation: pulse 2s infinite;
  }

  &--blue { background: #3b82f6; color: #3b82f6; }
  &--purple { background: #a855f7; color: #a855f7; }
  &--green { background: $c-success; color: $c-success; }
  &--orange { background: $c-warning; color: $c-warning; }
  &--cyan { background: $c-primary; color: $c-primary; }
}

@keyframes pulse {
  0% { transform: scale(1); opacity: 0.2; }
  50% { transform: scale(1.5); opacity: 0; }
  100% { transform: scale(1); opacity: 0; }
}

/* ------------------------------------------------------------------
   Inputs, Buttons & Controls
   ------------------------------------------------------------------ */
.ui-btn {
  height: 28px;
  padding: 0 16px;
  border-radius: 0; 
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 1px;
  display: flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
  transition: all 0.1s;
  border: 1px solid transparent;
  font-family: $f-mono; 
  position: relative;
  overflow: hidden;
  
  &--primary {
    background: rgba(0, 240, 255, 0.1);
    color: $c-primary;
    border: 1px solid rgba(0, 240, 255, 0.3);
    
    &:hover {
      background: $c-primary;
      color: #000;
      box-shadow: $s-glow;
      border-color: $c-primary;
    }
    
    &:active {
      transform: translateY(1px);
    }
  }

  &--glass {
    background: transparent;
    color: $c-text-muted;
    border: 1px solid rgba(255, 255, 255, 0.1);

    &:hover {
      background: rgba(255, 255, 255, 0.05);
      color: $c-text-main;
      border-color: rgba(255, 255, 255, 0.3);
    }
  }

  &--xs {
    height: 22px;
    padding: 0 8px;
    font-size: 10px;
  }
  
  &--full {
    width: 100%;
    justify-content: center;
    margin-top: 12px;
  }
  
  &:disabled {
    opacity: 0.3;
    cursor: not-allowed;
    filter: grayscale(1);
    box-shadow: none;
    background: rgba(255,255,255,0.05);
    border-color: transparent;
    color: $c-text-dim;
  }
}

.link-btn {
  background: none;
  border: none;
  color: $c-primary;
  font-size: 10px;
  cursor: pointer;
  padding: 2px 6px;
  font-weight: 600;
  text-transform: uppercase;
  opacity: 0.7;
  font-family: $f-mono;
  border: 1px solid transparent;
  transition: all 0.2s;
  
  &:hover {
    opacity: 1;
    background: rgba(0, 240, 255, 0.1);
    border-color: rgba(0, 240, 255, 0.3);
    text-shadow: 0 0 5px $c-primary-dim;
    text-decoration: none;
  }
}

.icon-btn {
  background: transparent;
  border: 1px solid transparent;
  color: $c-text-muted;
  cursor: pointer;
  padding: 4px;
  border-radius: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.1s;

  &:hover {
    background: rgba(0, 240, 255, 0.1);
    border-color: rgba(0, 240, 255, 0.3);
    color: $c-primary;
    box-shadow: 0 0 8px rgba(0, 240, 255, 0.1);
  }

  &--xs { padding: 2px; }
}

.editor-wrapper {
  background: #000;
  border: 1px solid rgba(255,255,255,0.1);
  position: relative;
  
  // Line number area hint
  &::before {
    content: '';
    position: absolute;
    left: 0; top: 0; bottom: 0;
    width: 20px;
    background: rgba(255,255,255,0.02);
    border-right: 1px solid rgba(255,255,255,0.05);
    pointer-events: none;
  }
}

.code-editor {
  width: 100%;
  min-height: 120px;
  background: transparent;
  border: none;
  outline: none;
  color: $c-primary; // Terminal green/cyan look
  padding: 8px;
  padding-left: 28px; // Make space for fake line numbers
  font-family: $f-mono;
  font-size: 11px;
  line-height: 1.5;
  resize: vertical;

  &--sm { min-height: 80px; }
  &--formula { 
    min-height: 60px; 
    background: rgba(0,0,0,0.3); 
    border-radius: 0; 
    border: 1px solid $c-border; 
    margin-bottom: 8px;
    color: $c-primary;
    font-weight: bold;
    
    &:focus {
        border-color: $c-primary;
        box-shadow: inset 0 0 10px rgba(0, 240, 255, 0.1);
        background: rgba(0, 240, 255, 0.05);
    }
  }
  
  &::placeholder { color: $c-text-dim; font-style: normal; opacity: 0.5; }
}

.helper-text {
  font-size: 10px;
  color: $c-text-dim;
  padding: 6px 12px;
  background: rgba(255,255,255,0.02);
  border-top: 1px solid rgba(255,255,255,0.05);
  font-family: $f-mono;
}

.ui-checkbox {
  display: flex;
  align-items: center;
  gap: 10px;
  cursor: pointer;
  padding: 10px 12px;
  user-select: none;
  transition: background 0.2s;
  
  &:hover {
    background: rgba(255,255,255,0.02);
  }
  
  input { display: none; }
  
  .checkmark {
    width: 16px;
    height: 16px;
    border: 1px solid $c-text-muted;
    border-radius: 0; // Square checkbox
    position: relative;
    transition: all 0.2s;
    background: rgba(0,0,0,0.3);
  }
  
  input:checked + .checkmark {
    background: rgba(0, 240, 255, 0.2);
    border-color: $c-primary;
    box-shadow: 0 0 5px $c-primary-dim;
    
    &::after {
      content: '';
      position: absolute;
      left: 5px;
      top: 1px;
      width: 4px;
      height: 9px;
      border: solid $c-primary;
      border-width: 0 2px 2px 0;
      transform: rotate(45deg);
    }
  }
  
  .label-text { font-size: 12px; color: $c-text-main; }
  
  &--sm {
    padding: 4px 0;
    .checkmark { width: 14px; height: 14px; }
    input:checked + .checkmark::after { left: 4px; top: 1px; width: 3px; height: 7px; border-width: 0 2px 2px 0; }
    .label-text { font-size: 11px; }
  }
}

/* ------------------------------------------------------------------
   Formula & Interactive Sections
   ------------------------------------------------------------------ */
.mode-switch {
  display: flex;
  padding: 2px;
  gap: 2px;
  background: rgba(0,0,0,0.5);
  border-bottom: 1px solid $c-border;
  
  .switch-item {
    flex: 1;
    background: transparent;
    border: none;
    color: $c-text-muted;
    padding: 8px;
    font-size: 11px;
    font-weight: 500;
    border-radius: 0;
    cursor: pointer;
    transition: all 0.2s;
    font-family: $f-mono;
    text-transform: uppercase;
    position: relative;
    
    &.active {
      background: rgba(255,255,255,0.05);
      color: $c-primary;
      font-weight: 600;
      
      &::after {
        content: '';
        position: absolute;
        bottom: 0; left: 0; right: 0;
        height: 2px;
        background: $c-primary;
        box-shadow: 0 0 5px $c-primary;
      }
    }
    
    &:hover:not(.active) { color: $c-text-main; background: rgba(255,255,255,0.02); }
  }
}

.formula-builder {
  padding: 16px;
  background: rgba(0,0,0,0.2);
  border-bottom: 1px solid $c-border;

  .form-row {
    display: flex;
    align-items: center;
    gap: 12px;
    margin-bottom: 12px;
    
    label {
      width: 70px;
      font-size: 11px;
      color: $c-text-muted;
      font-family: $f-mono;
    }
    
    .select-wrapper {
      flex: 1;
      position: relative;
      
      &::after {
        content: '';
        position: absolute;
        right: 10px;
        top: 50%;
        transform: translateY(-50%);
        width: 0; 
        height: 0; 
        border-left: 4px solid transparent;
        border-right: 4px solid transparent;
        border-top: 4px solid $c-primary;
        pointer-events: none;
      }
    }
    
    .ui-select {
      width: 100%;
      background: rgba(0,0,0,0.5);
      border: 1px solid $c-border;
      color: $c-text-main;
      padding: 6px 10px;
      border-radius: 0;
      font-size: 11px;
      appearance: none;
      outline: none;
      font-family: $f-mono;
      
      &:focus { border-color: $c-primary; }
    }
  }
  
  .builder-header {
    display: flex;
    justify-content: space-between;
    font-size: 11px;
    color: $c-text-muted;
    margin-bottom: 10px;
    text-transform: uppercase;
    font-weight: 600;
  }
  
  .checkbox-grid {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 4px;
    max-height: 140px;
    overflow-y: auto;
    background: rgba(0,0,0,0.3);
    padding: 8px;
    border: 1px solid rgba(255,255,255,0.05);
    
    .sub-info { color: $c-text-dim; font-size: 9px; margin-left: 4px; font-family: $f-mono; }
  }
  
  .tr-viewer {
    margin: 8px 0;
    
    .tr-label {
      font-size: 10px;
      color: $c-text-muted;
      margin-bottom: 4px;
      font-family: $f-mono;
    }
    
    .code-editor--xs {
      min-height: 40px;
      height: 60px;
      background: rgba(0,0,0,0.4);
      border: 1px solid rgba(255,255,255,0.05);
      padding: 6px;
      font-size: 10px;
      color: $c-text-dim;
    }
  }

  .empty-state {
    text-align: center;
    padding: 20px;
    font-size: 11px;
    color: $c-text-dim;
    font-style: italic;
    border: 1px dashed rgba(255,255,255,0.1);
  }
}

.formula-editor-box {
  padding: 16px;
  
  .formula-preview {
    min-height: 60px;
    display: flex;
    align-items: center;
    justify-content: center;
    background: rgba(0,0,0,0.4);
    border-radius: 0;
    margin-bottom: 12px;
    padding: 12px;
    color: $c-text-main;
    border: 1px solid rgba(255,255,255,0.05);
    position: relative;
    
    // Tech corners for preview
    &::before {
        content: ''; position: absolute; top: 0; left: 0; width: 6px; height: 6px; border-top: 1px solid $c-text-muted; border-left: 1px solid $c-text-muted;
    }
    &::after {
        content: ''; position: absolute; bottom: 0; right: 0; width: 6px; height: 6px; border-bottom: 1px solid $c-text-muted; border-right: 1px solid $c-text-muted;
    }
  }
  
  .meta-info {
    margin-top: 8px;
    font-size: 10px;
    display: flex;
    gap: 8px;
    font-family: $f-mono;
    
    .meta-label { color: $c-primary; white-space: nowrap; opacity: 0.7; }
    .meta-value { color: $c-text-dim; word-break: break-all; }
  }
}

/* ------------------------------------------------------------------
   Stats Matrix & Logs
   ------------------------------------------------------------------ */
.stats-matrix {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 1px;
  background: rgba(255,255,255,0.1); // Grid lines color
  border-bottom: 1px solid $c-border;
  
  .matrix-item {
    background: rgba(10, 10, 15, 0.6);
    padding: 12px;
    display: flex;
    flex-direction: column;
    align-items: center;
    position: relative;
    overflow: hidden;
    
    // Hover effect
    &:hover {
        background: rgba(20, 20, 30, 0.8);
        .matrix-value { color: $c-primary; text-shadow: 0 0 8px $c-primary-dim; }
    }
    
    .matrix-label {
      font-size: 10px;
      color: $c-text-muted;
      text-transform: uppercase;
      letter-spacing: 1px;
      margin-bottom: 4px;
    }
    
    .matrix-value {
      font-size: 16px;
      font-weight: 500;
      color: $c-text-main;
      font-family: $f-mono;
      transition: color 0.2s;
    }
  }
}

.log-panel {
  padding: 12px;
  background: rgba(0,0,0,0.2);
  
  &__header {
    font-size: 10px;
    font-weight: 700;
    color: $c-accent;
    margin-bottom: 8px;
    text-transform: uppercase;
    letter-spacing: 1px;
    display: flex;
    align-items: center;
    gap: 6px;
    
    &::before {
        content: '⚠';
        font-size: 12px;
    }
  }
  
  &__body {
    max-height: 120px;
    overflow-y: auto;
    border: 1px solid rgba(239, 68, 68, 0.2);
    background: rgba(239, 68, 68, 0.05);
    padding: 4px;
  }
  
  .log-item {
    display: flex;
    gap: 8px;
    font-size: 10px;
    padding: 4px 6px;
    border-bottom: 1px solid rgba(239, 68, 68, 0.1);
    font-family: $f-mono;
    
    .log-id { color: $c-accent; min-width: 20px; font-weight: bold; }
    .log-msg { color: rgba(255,255,255,0.7); line-height: 1.3; }
    
    &:last-child { border-bottom: none; }
  }
}

.ui-alert {
  margin: 0 16px 16px;
  padding: 10px 14px;
  border-left: 2px solid $c-accent;
  background: linear-gradient(90deg, rgba(255, 0, 60, 0.1) 0%, transparent 100%);
  color: #ff8fa3;
  font-size: 11px;
  font-family: $f-mono;
}

/* ------------------------------------------------------------------
   History List
   ------------------------------------------------------------------ */
.history-list {
  max-height: 240px;
  overflow-y: auto;
  padding: 12px;
  
  .empty-hint {
    text-align: center;
    padding: 20px;
    color: $c-text-dim;
    font-size: 11px;
    font-family: $f-mono;
    border: 1px dashed rgba(255,255,255,0.1);
  }
  
  .history-item {
    padding: 10px;
    border-radius: 0;
    background: rgba(0,0,0,0.3);
    margin-bottom: 6px;
    cursor: pointer;
    border: 1px solid transparent;
    border-left: 2px solid rgba(255,255,255,0.1);
    transition: all 0.2s;
    position: relative;
    
    &:hover {
      background: rgba(255,255,255,0.05);
      border-color: rgba(255,255,255,0.1);
      border-left-color: $c-primary;
      
      .history-item__formula { color: $c-primary; }
    }
    
    &__top {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 4px;
      
      .mode-tag {
        font-size: 9px;
        padding: 1px 4px;
        border: 1px solid currentColor;
        font-weight: 700;
        text-transform: uppercase;
        font-family: $f-mono;
        
        &--green { color: $c-success; border-color: rgba(16, 185, 129, 0.3); background: rgba(16, 185, 129, 0.05); }
        &--blue { color: #60a5fa; border-color: rgba(59, 130, 246, 0.3); background: rgba(59, 130, 246, 0.05); }
      }
      
      .timestamp { font-size: 9px; color: $c-text-dim; font-family: $f-mono; }
    }
    
    &__formula {
      font-size: 10px;
      font-family: $f-mono;
      color: $c-text-main;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      opacity: 0.8;
      transition: color 0.2s;
    }
    
    &__bottom {
      font-size: 9px;
      color: $c-text-dim;
      text-align: right;
      margin-top: 4px;
      font-family: $f-mono;
    }
  }
}

/* ------------------------------------------------------------------
   Floating Panels (Legend & Table)
   ------------------------------------------------------------------ */
.floating-panel {
  position: absolute;
  z-index: 45;
  background: $c-bg-panel;
  backdrop-filter: blur($s-blur);
  border: 1px solid $c-border;
  border-radius: 0;
  box-shadow: $s-shadow-panel;
  overflow: hidden;
  transition: all 0.3s cubic-bezier(0.16, 1, 0.3, 1);
  animation: slide-in 0.5s ease-out backwards;
  
  // Top-right corner cut
  clip-path: polygon(
    0 0, 
    100% 0, 
    100% calc(100% - 10px), 
    calc(100% - 10px) 100%, 
    0 100%
  );
  
  &__header {
    padding: 8px 12px;
    background: rgba(0,0,0,0.5);
    border-bottom: 1px solid $c-border;
    display: flex;
    justify-content: space-between;
    align-items: center;
    cursor: pointer;
    
    .panel-title { 
        font-size: 11px; 
        font-weight: 700; 
        text-transform: uppercase; 
        color: $c-primary;
        letter-spacing: 1px;
        text-shadow: 0 0 5px $c-primary-dim;
    }
    &:hover { background: rgba(255,255,255,0.05); }
  }
  
  &__content {
    padding: 12px;
  }
}

.legend-panel {
  top: 80px;
  right: 20px;
  width: 220px;
  border-left: 2px solid $c-primary; // Accent on left
  animation-delay: 0.2s;
  
  .legend-subtitle {
    font-size: 10px;
    color: $c-text-muted;
    margin-bottom: 10px;
    text-align: center;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 1px;
    border-bottom: 1px dashed rgba(255,255,255,0.1);
    padding-bottom: 4px;
  }
  
  .legend-list {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  
  .legend-row {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 4px;
    transition: background 0.2s;
    border: 1px solid transparent;
    
    &:hover { 
      background: rgba(0, 240, 255, 0.05); 
      border-color: rgba(0, 240, 255, 0.2);
    }
    
    .color-swatch {
      width: 12px;
      height: 12px;
      border-radius: 0;
      border: 1px solid rgba(255,255,255,0.2);
      box-shadow: 0 0 4px currentColor;
    }
    
    .legend-info {
      display: flex;
      flex-direction: column;
      
      .range-text { font-size: 10px; font-weight: 600; color: $c-text-main; }
      .value-text { font-size: 9px; color: $c-text-dim; font-family: $f-mono; }
    }
  }
}

.table-panel {
  bottom: 20px;
  right: 20px;
  width: 320px;
  max-height: 40vh;
  display: flex;
  flex-direction: column;
  border-top: 2px solid $c-primary;
  animation-delay: 0.3s;
  
  .floating-panel__content { padding: 0; flex: 1; overflow: hidden; display: flex; }
  
  .data-table-wrapper {
    flex: 1;
    overflow-y: auto;
    background: rgba(0,0,0,0.3);
    
    .data-table {
      width: 100%;
      border-collapse: collapse;
      
      th {
        position: sticky;
        top: 0;
        background: #050505;
        padding: 6px 12px;
        font-size: 10px;
        color: $c-primary;
        text-align: left;
        border-bottom: 1px solid $c-border;
        z-index: 1;
        text-transform: uppercase;
        letter-spacing: 1px;
        &.text-right { text-align: right; }
      }
      
      td {
        padding: 4px 12px;
        font-size: 10px;
        border-bottom: 1px solid rgba(255,255,255,0.02);
        font-family: $f-mono;
        transition: all 0.1s;
        
        &.col-id { color: $c-text-muted; }
        &.col-val { text-align: right; color: $c-text-main; }
      }
      
      tr {
        transition: background 0.1s;
        &:hover {
          background: rgba(0, 240, 255, 0.1);
          td { color: $c-primary; text-shadow: 0 0 5px $c-primary-dim; }
          .col-id { color: $c-primary; }
        }
      }
      
      tr:last-child td { border-bottom: none; }
    }
  }
}

/* ------------------------------------------------------------------
   Animations
   ------------------------------------------------------------------ */
@keyframes slide-in {
  from { opacity: 0; transform: translateX(20px); }
  to { opacity: 1; transform: translateX(0); }
}

@keyframes boot-up {
  0% { opacity: 0; }
  20% { opacity: 0; }
  100% { opacity: 1; }
}

// Global boot sequence
.control-panel, .top-nav, .sidebar-trigger {
  animation: boot-up 0.8s ease-out backwards;
}

/* ------------------------------------------------------------------
   Print Legend
   ------------------------------------------------------------------ */
.export-legend-print {
  position: absolute;
  top: 20px;
  left: 20px;
  z-index: 100;
  background: white;
  padding: 12px 16px;
  border: 1px solid #ccc;
  color: #000;
  box-shadow: 0 4px 12px rgba(0,0,0,0.1);
  font-family: "Times New Roman", serif;
  display: flex;
  flex-direction: column;
  align-items: center;
  min-width: 180px;
  
  .legend-title {
    font-size: 16px;
    font-weight: bold;
    margin-bottom: 10px;
    text-align: center;
  }
  
  .vertical-legend {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    
    .legend-val {
      font-size: 12px;
      font-weight: bold;
      font-family: Arial, sans-serif;
    }
    
    .legend-bar {
      border: 1px solid #000;
      width: 24px;
      display: flex;
      flex-direction: column;
      
      .legend-block {
        width: 100%;
        height: 24px;
        display: flex;
        align-items: center;
        justify-content: center;
        position: relative;
        
        .block-label {
          position: absolute;
          left: 100%;
          margin-left: 6px;
          font-size: 10px;
          font-weight: bold;
          font-family: Arial, sans-serif;
          color: #333;
          white-space: nowrap;
        }
      }
    }
  }
}

/* ------------------------------------------------------------------
   Transitions & Scrollbar
   ------------------------------------------------------------------ */
.fade-enter-active, .fade-leave-active { transition: opacity 0.2s; }
.fade-enter-from, .fade-leave-to { opacity: 0; }

.slide-left-enter-active, .slide-left-leave-active { transition: transform 0.3s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.3s; }
.slide-left-enter-from, .slide-left-leave-to { transform: translateX(-20px); opacity: 0; }

.fade-scale-enter-active, .fade-scale-leave-active { transition: all 0.2s; }
.fade-scale-enter-from, .fade-scale-leave-to { transform: scale(0.9); opacity: 0; }

.expand-enter-active, .expand-leave-active { transition: all 0.3s ease; max-height: 500px; opacity: 1; overflow: hidden; }
.expand-enter-from, .expand-leave-to { max-height: 0; opacity: 0; padding-top: 0; padding-bottom: 0; margin: 0; }

.custom-scrollbar {
  &::-webkit-scrollbar { width: 4px; height: 4px; }
  &::-webkit-scrollbar-track { background: transparent; }
  &::-webkit-scrollbar-thumb { 
    background: rgba(0, 240, 255, 0.2); 
    border-radius: 0;
    transition: background 0.2s;
  }
  &:hover::-webkit-scrollbar-thumb { background: rgba(0, 240, 255, 0.4); }
}

.rotate-180 { transform: rotate(180deg); }

.crop-layer {
  position: absolute;
  inset: 0;
  z-index: 200;
  pointer-events: auto;
}

.crop-box {
  position: absolute;
  border: 2px solid $c-primary;
  box-shadow: 0 0 0 9999px rgba(0, 0, 0, 0.7);
  cursor: move;
  pointer-events: auto;
  
  .handle {
    position: absolute;
    width: 10px;
    height: 10px;
    background: $c-primary;
    border: 1px solid #000;
    z-index: 202;
    
    &.handle-nw { top: -5px; left: -5px; cursor: nw-resize; }
    &.handle-ne { top: -5px; right: -5px; cursor: ne-resize; }
    &.handle-sw { bottom: -5px; left: -5px; cursor: sw-resize; }
    &.handle-se { bottom: -5px; right: -5px; cursor: se-resize; }
  }

  .size-label {
    position: absolute;
    top: -24px;
    left: 0;
    background: $c-primary;
    color: #000;
    font-size: 10px;
    padding: 2px 6px;
    font-weight: bold;
    font-family: $f-mono;
  }
  
  .corner-marker {
    position: absolute;
    width: 20px;
    height: 20px;
    border-color: $c-primary;
    border-style: solid;
    pointer-events: none;
    
    &.top-left { top: -2px; left: -2px; border-width: 4px 0 0 4px; }
    &.top-right { top: -2px; right: -2px; border-width: 4px 4px 0 0; }
    &.bottom-left { bottom: -2px; left: -2px; border-width: 0 0 4px 4px; }
    &.bottom-right { bottom: -2px; right: -2px; border-width: 0 4px 4px 0; }
  }
}

.export-controls {
  position: absolute;
  bottom: 40px;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  z-index: 201;
  
  .control-tip {
    background: rgba(0,0,0,0.6);
    padding: 4px 12px;
    border-radius: 4px;
    font-size: 12px;
    color: #fff;
    backdrop-filter: blur(4px);
  }

  .btn-group {
    display: flex;
    gap: 12px;
    background: $c-bg-panel;
    padding: 10px;
    border: 1px solid $c-border;
    box-shadow: 0 4px 12px rgba(0,0,0,0.3);
  }
}
</style>
