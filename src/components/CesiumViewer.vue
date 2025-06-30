<script lang="ts">
export default { name: "CesiumViewer" }
</script>

<script setup lang="ts">
import * as Cesium from 'cesium';
import { onMounted } from 'vue';
import WebSocketService from '@/services/Socket';

class Train {
  name():void{
    console.log("hhhhhhhhhhhh");
  }
};




onMounted(() => {
  const viewer = new Cesium.Viewer('cesiumContainer', {
    infoBox: false,
    animation: false,
    baseLayerPicker: false,
    geocoder: false,
    homeButton: false,
    scene3DOnly: false,
    sceneModePicker: false,
    selectionIndicator: false,
    timeline: false,
    navigationHelpButton: false,
    navigationInstructionsInitiallyVisible: false,
    fullscreenButton: false,
    
    useDefaultRenderLoop: false,
    targetFrameRate: 3,
    
  });

  var myTrain = new Train();
  myTrain.name();

  viewer.scene.debugShowFramesPerSecond = true;

  setInterval(() => {
    viewer.render();
  }, 333);

})

</script>

<template>
  <div id="cesiumContainer"></div>
</template>

<style scoped>
#cesiumContainer {
  width: 100vw;
  height: 100vh;
  overflow: hidden;
}

:deep(.cesium-viewer-bottom) {
  display: none;
}
</style>