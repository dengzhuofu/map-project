<template>
  <div class="cesium-container" ref="viewerContainer">
    <slot v-if="isLoaded"></slot>
  </div>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted, ref, provide } from 'vue'
import { Viewer, Cartesian3, UrlTemplateImageryProvider } from 'cesium'

const emit = defineEmits(['viewerLoaded'])

const viewerContainer = ref(null)
let viewer: Viewer | null = null
let isLoaded = ref(false)
onMounted(() => {
  if (!viewerContainer.value) {
    return
  }

  // 使用高德地图矢量瓦片服务
  // const gaodeImageryProvider = new UrlTemplateImageryProvider({
  //   url: "http://webrd02.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=1&style=8&x={x}&y={y}&z={z}",
  //   credit: "© 高德地图",
  //   maximumLevel: 18,
  // });

  // 备选方案2：高德地图卫星影像服务
  const gaodeSatelliteProvider = new UrlTemplateImageryProvider({
    url: 'http://webst02.is.autonavi.com/appmaptile?style=6&x={x}&y={y}&z={z}',
    credit: '© 高德地图',
    maximumLevel: 18
  })

  // 备选方案3：高德地图道路路名注记服务
  const amapRoadProvider = new UrlTemplateImageryProvider({
    url: 'http://wprd01.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=1&style=8&x={x}&y={y}&z={z}',
    credit: '© 高德地图',
    maximumLevel: 18
  })

  viewer = new Viewer(viewerContainer.value, {
    infoBox: false, // 禁用信息框
    selectionIndicator: false, // 禁用选择指示器
    navigationHelpButton: false, // 禁用导航帮助按钮
    animation: false, // 禁用动画控件
    timeline: false, // 禁用时间线
    fullscreenButton: false, // 禁用全屏按钮
    geocoder: false, // 禁用地理编码器
    homeButton: false, // 禁用主页按钮
    sceneModePicker: false, // 禁用场景模式选择器
    baseLayerPicker: false // 禁用底图选择器
  })

  viewer.scene.camera.setView({
    destination: new Cartesian3(-1384678.2653042376, 5433923.184656174, 3290290.8888171134),
    orientation: {
      heading: 6.283185307154273,
      pitch: -1.5706655307661426,
      roll: 0
    }
  })

  // 如果需要切换到高德卫星影像，可以取消注释以下代码：
  viewer.imageryLayers.removeAll()
  viewer.imageryLayers.addImageryProvider(gaodeSatelliteProvider)
  viewer.imageryLayers.addImageryProvider(amapRoadProvider)
  // 提供响应式的viewer引用
  provide('cesiumViewer', viewer)
  emit('viewerLoaded', viewer)
  isLoaded.value = true
})

onUnmounted(() => {
  if (viewer) {
    viewer.destroy()
    viewer = null
  }
})
</script>

<style scoped>
.cesium-container {
  width: 100%;
  height: 100vh;
  margin: 0;
  padding: 0;
}

:deep(.cesium-viewer-bottom) {
  display: none;
}
</style>
